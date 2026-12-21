#!/usr/bin/env python3
"""Replay the hold strategy over settled KXBTC15M windows. Public data, no key.

    python backtest.py --days 30

Uses the same hold_signal() as the live bot, once a minute, on Kalshi's
1-minute quote candles and the one-second settlement index. The Kalshi loader follows
coloshword/kalshi-15m-backtest (MIT, see THIRD_PARTY.md).

A candle's close is not a fill, so results are flattering. That is why every
rule is also shown paying one cent more per contract.
"""
import argparse
import calendar
import json
import math
import random
import time
from pathlib import Path

from index_feed import SETTLE_OFFSET, parse, snapshot
from kalshi import Kalshi, Market, Rejected, Uncertain
from strategy import MOVES, ONE, Book, Config, Fees, fair_yes, hold_signal, to_int

SERIES = "KXBTC15M"
DAY = 86400
CACHE = Path(__file__).resolve().parent / "data" / "history"


def get(api, path, **params):
    for attempt in range(60):
        time.sleep(0.4)  # Kalshi throttles keyless reads
        try:
            return api.call("GET", path, params)
        except Rejected as e:
            if e.status != 429 or attempt == 59:
                raise
        except Uncertain:
            if attempt == 59:
                raise
        time.sleep(min(2 ** attempt, 3) * random.uniform(0.7, 1.3))  # the budget refills in 3s


def load_windows(api, day):
    """Settled markets closing on a UTC day, each with [end time, bid, ask] quotes."""
    ms, cursor = [], None
    while True:
        d = get(api, "/markets", series_ticker=SERIES, min_close_ts=day,
                max_close_ts=day + DAY - 1, limit=100, cursor=cursor)
        ms += [m for m in d["markets"] if m.get("result") in ("yes", "no") and m.get("floor_strike")]
        cursor = d.get("cursor")
        if not cursor:
            break
    out = {}
    for m in ms:
        k = Market(m)
        out[k.ticker] = {"open": k.open, "close": k.close, "strike": k.strike, "result": k.result,
                         "ranges": k.ranges, "quotes": [], "event": k.event,
                         "settle": float(m["expiration_value"]) if m.get("expiration_value") else None}
    names = sorted(out, key=lambda t: out[t]["close"])
    while names:
        # One request may cover at most 10,000 market-minutes.
        n = 1
        while n < len(names) and (n + 1) * (out[names[n]]["close"] - out[names[0]]["open"]) / 60 <= 9000:
            n += 1
        group, names = names[:n], names[n:]
        d = get(api, "/markets/candlesticks", market_tickers=",".join(group), period_interval=1,
                start_ts=int(out[group[0]]["open"]), end_ts=int(out[group[-1]]["close"]))
        for row in d["markets"]:
            if row["market_ticker"] in out:
                out[row["market_ticker"]]["quotes"] = [
                    [c["end_period_ts"], to_int(c["yes_bid"]["close_dollars"]),
                     to_int(c["yes_ask"]["close_dollars"])] for c in row["candlesticks"]]
    return list(out.values())


def load_index(api, day, windows):
    """{second: settlement-index average} for a UTC day, from each hour's last window."""
    out = {}
    for w in windows:
        if w["close"] % 3600 == 0:
            got = parse(get(api, f"/live_data/events/{w['event']}"))
            if got:
                end, avg = int(got[0]), got[1]
                # Exact values are multiples of 1/6000.
                out.update((end - len(avg) + 1 + i, round(v * 6000)) for i, v in enumerate(avg))
    return sorted(out.items())


def cached(name, day, load):
    path = CACHE / f"{name}-{time.strftime('%Y%m%d', time.gmtime(day))}.json"
    if path.exists():
        return json.loads(path.read_text())
    data = load()
    if data:
        CACHE.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data))
    return data


def run(windows, index, cfg, fees, seed=1, lag=2):
    """Replay every rule. Returns ({rule: bets}, probability records).

    A bet is (close time, side, entry, profit per contract in dollars). `lag` is
    how many seconds old the index reading is when the quote is seen.
    """
    rng = random.Random(seed)
    no_trend = Config(**{**vars(cfg), "momentum_z": 0.0})
    rules = {"model + momentum": [], "model, no momentum": [], "coin flip": []}
    probs = []

    def bet(name, w, side, price):
        n = cfg.max_contracts
        won = (w["result"] == "yes") == (side == 1)
        cost = (price if side == 1 else ONE - price) / ONE
        rules[name].append((w["close"], side, price, won - cost - fees.total(price, n, True) / n))

    for w in sorted(windows, key=lambda w: w["close"]):
        op, end = int(w["open"]), int(w["close"])
        quotes = {int(t): (b, a) for t, b, a in w["quotes"]}
        done = set()
        for t in range(op + 60, end - int(cfg.hold_last_s) + 1, 60):
            avg = [index.get(s) for s in range(t - lag - 3600, t - lag + 1)]
            if t not in quotes or None in avg:
                continue
            bid, ask = quotes[t]
            snap = snapshot(t - lag, avg)
            if not snap or not 0 < bid < ask < ONE:
                continue
            book = Book([(bid, 1e9)], [(ask, 1e9)])
            p = fair_yes(snap.spot, w["strike"], end - SETTLE_OFFSET - snap.time, snap.sigma)
            if end - t in (720, 480, 240, 120):
                probs.append((end, end - t, p, (bid + ask) / 2 / ONE, w["result"] == "yes"))
            if end - t == 480:
                side = rng.choice((1, -1))
                bet("coin flip", w, side, ask if side == 1 else bid)
            ranges = [tuple(r) for r in w["ranges"]]
            for name, c, mv in (
                    ("model + momentum", cfg, (snap.moves,)),
                    ("model, no momentum", no_trend, ({b: s * 1e-9 for b in MOVES} for s in (1, -1)))):
                if name in done:
                    continue
                for m in mv:
                    want, _ = hold_signal(c, book, p, snap.sigma, m, fees, ranges)
                    if want:
                        bet(name, w, want[0], ask if want[0] == 1 else bid)
                        done.add(name)
                        break
    return rules, probs


def check_settlement(windows, index):
    """Does the index feed reproduce Kalshi's own targets, settlements and results?"""
    n = strike = settle = result = 0
    for w in windows:
        a, b = (index.get(int(w[k]) - SETTLE_OFFSET) for k in ("open", "close"))
        if a is None or b is None or w["settle"] is None:
            continue
        n += 1
        strike += abs(a - w["strike"]) < 0.011
        settle += abs(b - w["settle"]) < 0.011
        result += (round(b, 2) >= w["strike"]) == (w["result"] == "yes")
    print(f"index feed vs Kalshi over {n} windows: target matches {strike}, "
          f"settlement matches {settle}, YES/NO result matches {result}")


def stats(bets, extra=0.0):
    """Count, win rate, mean and 95% interval in cents, with same-day bets grouped."""
    x = [(int(t // DAY), 100 * (p - extra)) for t, _, _, p in bets]
    n = len(x)
    if n < 2:
        return n, 0, 0, 0, 0
    mean = sum(p for _, p in x) / n
    days = {}
    for d, p in x:
        days[d] = days.get(d, 0) + p - mean
    k = len(days)
    se = math.sqrt(sum(v * v for v in days.values()) * k / max(k - 1, 1)) / n if k > 1 else float("nan")
    wins = sum(p > 0 for *_, p in bets) / n
    return n, wins, mean, mean - 1.96 * se, mean + 1.96 * se


def show_calibration(probs):
    """Is the model better than Kalshi's own price at predicting the outcome?"""
    def loss(p, y):
        p = min(max(p, 0.005), 0.995)
        return -math.log(p if y else 1 - p)
    print(f"\n{'secs left':>10}{'windows':>9}{'model loss':>12}{'market loss':>13}{'model minus market (95%)':>32}")
    for left in (720, 480, 240, 120):
        g = [x for x in probs if x[1] == left]
        if len(g) < 2:
            continue
        diff = [(end, 0, 0, loss(p, y) - loss(q, y)) for end, _, p, q, y in g]
        _, _, mean, lo, hi = stats(diff)
        print(f"{left:10}{len(g):9}{sum(loss(p, y) for _, _, p, _, y in g) / len(g):12.4f}"
              f"{sum(loss(q, y) for _, _, _, q, y in g) / len(g):13.4f}"
              f"{f'{mean / 100:+.4f} ({lo / 100:+.4f} to {hi / 100:+.4f})':>32}")
    print("Lower loss is better. Below zero in the last column means the model beats the market.")
    print(f"\n{'model says':>12}{'n':>7}{'actually YES':>14}{'market said':>13}")
    for b in range(10):
        g = [x for x in probs if b / 10 <= x[2] < (b + 1) / 10 or (b == 9 and x[2] == 1)]
        if g:
            print(f"{b * 10:>8}-{b * 10 + 10}%{len(g):7}{sum(x[4] for x in g) / len(g):14.1%}"
                  f"{sum(x[3] for x in g) / len(g):13.1%}")


def show(rules, split):
    print(f"\n{'rule':20}{'period':>10}{'bets':>7}{'wins':>7}{'net c/contract':>16}"
          f"{'95% range':>18}{'paying 1c more':>16}")
    for name, bets in rules.items():
        for label, part in (("all", bets), ("older", [b for b in bets if b[0] < split]),
                            ("test", [b for b in bets if b[0] >= split])):
            n, wins, mean, lo, hi = stats(part)
            print(f"{name:20}{label:>10}{n:7}{wins:7.0%}{mean:+16.2f}"
                  f"{f'{lo:+.2f} to {hi:+.2f}':>18}{stats(part, .01)[2]:+16.2f}")
    print("\nA rule has shown something only if its whole range is above zero in the test "
          "period,\nand it still makes money paying 1c more.")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--days", type=int, default=30)
    ap.add_argument("--split", help="first day (YYYY-MM-DD) of the test period; default: newest third")
    ap.add_argument("--config", type=Path, default=Path(__file__).resolve().parent / "config.json")
    a = ap.parse_args()
    cfg = Config.load(a.config) if a.config.exists() else Config()
    api = Kalshi("prod")
    s = api.series(SERIES)
    fees = Fees(s["fee_type"], float(s["fee_multiplier"]))
    today = int(time.time() // DAY) * DAY
    windows, index = [], {}
    for i in range(a.days, 0, -1):
        day = today - i * DAY
        w = cached("windows", day, lambda: load_windows(api, day))
        windows += w
        index.update((t, v / 6000) for t, v in cached("index", day, lambda: load_index(api, day, w)))
        print(f"\r{time.strftime('%Y-%m-%d', time.gmtime(day))}: {len(windows)} windows", end="", flush=True)
    if not windows:
        raise SystemExit("\nKalshi returned no settled windows for those days.")
    first = min(w["close"] for w in windows)
    print(f"\ncovering {time.strftime('%Y-%m-%d', time.gmtime(first))} to yesterday"
          "  (Kalshi moves older markets to a separate archive this script doesn't read)")
    check_settlement(windows, index)
    split = first + (today - first) * 2 / 3
    if a.split:
        split = calendar.timegm(time.strptime(a.split, "%Y-%m-%d"))
    rules, probs = run(windows, index, cfg, fees)
    show(rules, split)
    show_calibration([p for p in probs if p[0] >= split])


if __name__ == "__main__":
    main()
