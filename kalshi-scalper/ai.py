#!/usr/bin/env python3
"""The bot's own learning model: will this window finish UP?

    python ai.py --coins BTC --days 52 --until 2026-11-23

It learns from settled windows how much to trust Kalshi's price, the fair-price
formula and recent moves. It is then judged on the most recent third of those
days, which it never trained on, against Kalshi's own price. Only a model that
beats that price is marked as passed, and only a passed model may affect trades.
"""
import argparse
import calendar
import json
import math
import time
from pathlib import Path

from strategy import MOVES, ONE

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

    @classmethod
    def load(cls, path=FILE):
        if not path.exists():
            return None
        d = json.loads(path.read_text())
        if d.get("names") != NAMES:
            return None  # made by a different version
        return cls(d["weights"], d["bias"], d["passed"], d["note"])

    def save(self, path=FILE):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"names": NAMES, "weights": self.weights, "bias": self.bias,
                                    "passed": self.passed, "note": self.note}, indent=1))

    def up(self, x):
        return squash(self.bias + sum(w * v for w, v in zip(self.weights, x)))

    def reasons(self, x, top=2):
        """The inputs that move it furthest from Kalshi's price, in words."""
        push = sorted(((w * v, n) for w, v, n in list(zip(self.weights, x, NAMES))[1:]),
                      key=lambda c: -abs(c[0]))
        return ", ".join(f"{n} says {'up' if c > 0 else 'down'}" for c, n in push[:top])


def fit(rows, ridge=30.0):
    """Ridge logistic regression by Newton's method. Starts at, and is pulled to, Kalshi's price."""
    k = len(NAMES) + 1
    w = [0.0, 1.0] + [0.0] * (k - 2)
    prior = list(w)
    for _ in range(12):
        g = [-ridge * (a - b) for a, b in zip(w, prior)]
        h = [[ridge if i == j else 0.0 for j in range(k)] for i in range(k)]
        for x, y in rows:
            x = [1.0] + x
            p = squash(sum(a * b for a, b in zip(w, x)))
            v = p * (1 - p)
            for i in range(k):
                g[i] += (y - p) * x[i]
                t = v * x[i]
                row = h[i]
                for j in range(i, k):
                    row[j] += t * x[j]
        a = [[h[min(i, j)][max(i, j)] for j in range(k)] + [g[i]] for i in range(k)]
        for i in range(k):
            for r in range(k):
                if r != i:
                    f = a[r][i] / a[i][i]
                    a[r] = [u - f * v for u, v in zip(a[r], a[i])]
        step = [a[i][k] / a[i][i] for i in range(k)]
        w = [u + v for u, v in zip(w, step)]
        if max(map(abs, step)) < 1e-6:
            break
    return Model(w[1:], w[0])


def main():
    import backtest  # imports the network code, which the live bot doesn't need here
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--coins", default="BTC")
    ap.add_argument("--days", type=int, default=52)
    ap.add_argument("--until", help="use only windows before this day (YYYY-MM-DD)")
    a = ap.parse_args()
    until = calendar.timegm(time.strptime(a.until, "%Y-%m-%d")) if a.until else float("inf")
    looks = []
    for coin in a.coins.split(","):
        windows, index, _ = backtest.load(coin, a.days, until)
        for w, t, book, snap, p in backtest.looks(windows, index, last_s=120):
            if 0.05 < book.mid / ONE < 0.95:
                looks.append((w["close"], features(book, p, snap), w["result"] == "yes", book.mid / ONE))
    if len(looks) < 5000:
        raise SystemExit(f"Only {len(looks)} examples; it needs at least 5,000. Use more days.")
    looks.sort(key=lambda r: r[0])
    days = sorted({int((r[0] - 1) // 86400) for r in looks})
    cut = days[len(days) * 2 // 3] * 86400
    old = [(x, y) for end, x, y, _ in looks if end <= cut]
    new = [r for r in looks if r[0] > cut]
    model = fit(old)

    def loss(p, y):
        return -math.log(min(max(p if y else 1 - p, 0.005), 0.995))
    diff = [(end, 0, 0, loss(model.up(x), y) - loss(m, y)) for end, x, y, m in new]
    _, _, mean, lo, hi = (v / 100 for v in backtest.stats(diff))
    passed = hi < 0
    note = (f"trained on {len(old)} looks, judged on {len(new)} later ones: error vs Kalshi's price "
            f"{mean:+.5f} ({lo:+.5f} to {hi:+.5f}); below zero is better")
    final = fit([(x, y) for _, x, y, _ in looks])
    final.passed, final.note = passed, note
    final.save()
    print(note)
    print("PASSED: may be used for trading" if passed else
          "NOT PASSED: it will watch and explain, but not affect trades")
    print("weights:", ", ".join(f"{n} {w:+.3f}" for n, w in zip(NAMES, final.weights)))


if __name__ == "__main__":
    main()
