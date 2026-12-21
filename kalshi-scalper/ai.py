#!/usr/bin/env python3
"""The bot's own learning model: will this window finish UP, and is a bet worth it?

    python ai.py --coins BTC --days 52 --until 2026-11-23

That replays settled windows in order, so the live bot starts with some experience.
For each window it guesses first and learns after, and its guesses over the last third
of the days are compared with Kalshi's own price.
"""
import argparse
import calendar
import json
import math
import os
import time
from pathlib import Path

from strategy import MOVES, ONE, Config, hold_signal, snap, time_of

FILE = Path(__file__).resolve().parent / "data" / "ai.json"
LABELS = {5: "5-second", 10: "10-second", 20: "20-second", 60: "1-minute", 180: "3-minute",
          300: "5-minute", 900: "15-minute", 3600: "1-hour"}
NAMES = ["Kalshi's price", "distance from the target"] + [f"{LABELS[b]} move" for b in MOVES]


def logit(p):
    p = min(max(p, 0.01), 0.99)
    return math.log(p / (1 - p))


def features(book, formula_p, snap):
    market = logit(book.mid / ONE)
    return [market, logit(formula_p) - market] + [
        max(-4.0, min(4.0, snap.moves[b] / snap.sigma / math.sqrt(b))) for b in MOVES]


def squash(v):
    return 1 / (1 + math.exp(-max(-30.0, min(30.0, v))))


class Model:
    def __init__(self, weights, bias, passed=False, note=""):
        self.weights, self.bias, self.passed, self.note = weights, bias, passed, note

    def up(self, x):
        return squash(self.bias + sum(w * v for w, v in zip(self.weights, x)))

    def reasons(self, x, top=2):
        """The inputs that move it furthest from Kalshi's price, in words."""
        push = sorted(((w * v, n) for w, v, n in list(zip(self.weights, x, NAMES))[1:]),
                      key=lambda c: -abs(c[0]))
        return ", ".join(f"{n} says {'up' if c > 0 else 'down'}" for c, n in push[:top])


class Learner(Model):
    """Bets, then learns from what happened. The live bot and the replay use this same code.

    Two things are learned from every settled window, whether or not it was bet on:
      * the odds: how much each input should move the estimate away from Kalshi's price
      * the kinds of bet to avoid: every bet it wanted is scored, and a kind that keeps
        losing is refused. Refused bets are still scored, so a kind can be let back in.
    """
    PRIOR = 30.0  # how strongly it starts out trusting Kalshi's price
    FADE = 0.997  # each new bet makes older ones count this much less, so it can change its mind
    MIN_BETS = 30  # bets of one kind before that kind can be refused

    def __init__(self, weights=None, bias=0.0, passed=False, note=""):
        k = len(NAMES) + 1
        super().__init__(weights or [1.0] + [0.0] * (k - 2), bias, passed, note)
        self.cov = [[(1 / self.PRIOR if i == j else 0.0) for j in range(k)] for i in range(k)]
        self.kinds = {}  # name -> [bets, total profit, total squared profit], per contract
        self.windows = 0

    # ---- memory ----
    @classmethod
    def load(cls, path):
        d = json.loads(path.read_text()) if path.exists() else {}
        if d.get("names") != NAMES or "cov" not in d:
            return cls()
        me = cls(d["weights"], d["bias"], d["passed"], d["note"])
        me.cov, me.kinds, me.windows = d["cov"], d["kinds"], d["windows"]
        return me

    def save(self, path):
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps({"names": NAMES, "weights": self.weights, "bias": self.bias,
                                   "passed": self.passed, "note": self.note, "cov": self.cov,
                                   "kinds": self.kinds, "windows": self.windows}))
        os.replace(tmp, path)

    # ---- learning ----
    def learn_odds(self, xs, up):
        """One settled window. Its looks share one outcome, so together they count once."""
        if not xs:
            return
        for x in xs:
            z = [1.0] + list(x)
            p = self.up(x)
            v = p * (1 - p) / len(xs)
            pz = [sum(c * b for c, b in zip(row, z)) for row in self.cov]
            d = 1 + v * sum(a * b for a, b in zip(z, pz))
            self.cov = [[c - v * a * b / d for c, b in zip(row, pz)] for row, a in zip(self.cov, pz)]
            gain = (up - p) / len(xs) / d
            self.bias += gain * pz[0]
            self.weights = [w + gain * g for w, g in zip(self.weights, pz[1:])]
        self.windows += 1

    def learn_bet(self, kinds, profit):
        for k in kinds:
            r = self.kinds.setdefault(k, [0, 0.0, 0.0])
            r[:] = [v * self.FADE for v in r]
            r[0] += 1
            r[1] += profit
            r[2] += profit * profit

    def avoid(self, kinds):
        """The first kind among these that has lost by more than luck usually explains."""
        for k in kinds:
            n, total, sq = self.kinds.get(k, (0, 0.0, 0.0))
            if n >= self.MIN_BETS:
                mean = total / n
                se = math.sqrt(max(sq / n - mean * mean, 1e-9) / n)
                if mean < -se:
                    return k
        return None

    def size(self, kinds, price, money):
        """Contracts to buy, from its own record: more as a kind of bet proves itself.

        A quarter of the growth-optimal (Kelly) amount, judged by the weakest of the kinds
        this bet belongs to, each marked down towards zero until it has many bets behind it.
        """
        edge = min(t / (n + 50) for n, t, _ in (self.kinds.get(k, (0, 0.0, 0.0)) for k in kinds))
        if edge <= 0:
            return 1
        return max(1, int(0.25 * money * edge / (price * (1 - price))))

    # ---- betting ----
    def want(self, cfg, book, x, fees, ranges):
        """Its best bet now, as hold_signal returns it: (order, None) or (None, reason)."""
        if not book.ok or not cfg.hold_min_price * ONE <= book.mid <= cfg.hold_max_price * ONE:
            return None, "price"
        if book.ask - book.bid > round(cfg.hold_max_spread * ONE):
            return None, "spread"
        up = self.up(x)
        side = 1 if up > book.mid / ONE else -1
        near = book.ask if side == 1 else book.bid
        limit = snap(near + side * round(cfg.hold_entry_slip * ONE), ranges, up=side == -1)

        def edge(price):
            return side * (up - price / ONE) - fees.per_contract(price, True)
        if edge(near) < cfg.ai_min_edge:
            return None, "edge"
        if edge(limit) <= 0:
            return None, "edge at limit"
        cost = (limit if side == 1 else ONE - limit) / ONE + fees.per_contract(limit, True)
        count = min(int(cfg.max_contracts), int(cfg.max_trade_cost / cost))
        return ((side, limit, count), None) if count >= 1 else (None, "size")

    def guess(self, cfg, book, x, ranges):
        """One contract on whichever side looks less bad. Loses money on average; for paper only."""
        if not book.ok or not cfg.hold_min_price * ONE <= book.mid <= cfg.hold_max_price * ONE:
            return None, "price"
        if book.ask - book.bid > round(cfg.hold_max_spread * ONE):
            return None, "spread"
        side = 1 if self.up(x) > book.mid / ONE else -1
        near = book.ask if side == 1 else book.bid
        return (side, snap(near + side * round(cfg.hold_entry_slip * ONE), ranges, up=side == -1), 1), None

    @staticmethod
    def kinds_of(source, coin, side, price, left, x):
        """Plain names for a bet, used to keep score. `price` is what it pays, 0 to 1.

        The trend rule's bets and the AI's own ideas are scored apart.
        """
        trend = x[NAMES.index("3-minute move")] * side
        kinds = ["all", coin,
                "cheap long shots" if price < 0.35 else "favourites" if price > 0.65 else "even bets",
                f"{time_of(left)} bets",
                "with the trend" if trend > 1 else "against the trend" if trend < -1 else "no trend"]
        return [f"{source}: {k}" for k in kinds]

    def lessons(self):
        rows = [f"learned from {self.windows} windows"]
        for k, (n, total, _) in sorted(self.kinds.items(), key=lambda r: r[1][1] / r[1][0]):
            rows.append(f"  {k:28} {n:4.0f} bets wanted  {100 * total / n:+6.1f}c each"
                        + ("   AVOIDING" if self.avoid([k]) else ""))
        return "\n".join(rows)


def main():
    import backtest  # imports the network code, which the live bot doesn't need here
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--coins", default="BTC")
    ap.add_argument("--days", type=int, default=52)
    ap.add_argument("--until", help="use only windows before this day (YYYY-MM-DD)")
    a = ap.parse_args()
    until = calendar.timegm(time.strptime(a.until, "%Y-%m-%d")) if a.until else float("inf")
    cfg, windows = Config(), {}
    for coin in a.coins.split(","):
        w, index, fees = backtest.load(coin, a.days, until)
        for look in backtest.looks(w, index, last_s=120):
            windows.setdefault((look[0]["close"], coin), []).append((look, fees))
    if len(windows) < 1000:
        raise SystemExit(f"Only {len(windows)} windows; it needs at least 1,000. Use more days.")
    me, diff = Learner(), []
    ends = sorted({int((end - 1) // 86400) for end, _ in windows})
    cut = ends[len(ends) * 2 // 3] * 86400

    def loss(p, y):
        return -math.log(min(max(p if y else 1 - p, 0.005), 0.995))
    for (end, coin), looks in sorted(windows.items(), key=lambda r: r[0]):
        up = looks[0][0][0]["result"] == "yes"
        xs, ideas = [], {}
        for (w, t, book, s, p), fees in looks:
            x = features(book, p, s)
            if not 0.05 < book.mid / ONE < 0.95:
                continue
            xs.append(x)
            if end > cut:  # guessed before this window has taught it anything
                diff.append((end, 0, 0, loss(me.up(x), up) - loss(book.mid / ONE, up)))
            ranges = [tuple(r) for r in w["ranges"]]
            for source, want in (("trend rule", hold_signal(cfg, book, p, s.sigma, s.moves, fees, ranges)[0]),
                                 ("own idea", me.want(cfg, book, x, fees, ranges)[0])):
                if want and source not in ideas:
                    side = want[0]
                    price = book.ask if side == 1 else book.bid
                    pays = (price if side == 1 else ONE - price) / ONE
                    ideas[source] = (me.kinds_of(source, coin, side, pays, end - t, x),
                                     (up == (side == 1)) - pays - fees.per_contract(price, True))
        me.learn_odds(xs, up)
        for kinds, profit in ideas.values():
            me.learn_bet(kinds, profit)
    _, _, mean, lo, hi = (v / 100 for v in backtest.stats(diff))
    me.passed = hi < 0
    me.note = (f"error vs Kalshi's price over the last third of the days: {mean:+.5f} "
               f"({lo:+.5f} to {hi:+.5f}); below zero is better")
    me.save(FILE)
    print(me.note)
    print("PASSED: its own ideas may be used with real orders" if me.passed else
          "NOT PASSED: its own ideas are for paper bets only")
    print(me.lessons())


if __name__ == "__main__":
    main()
