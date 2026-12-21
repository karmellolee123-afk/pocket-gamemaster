#!/usr/bin/env python3
"""Replay the hold strategy over settled KXBTC15M windows. Public data, no key.

    python backtest.py --days 30

Uses the same hold_signal() as the live bot, once a minute, on Kalshi's
1-minute quote candles and Coinbase 1-minute prices. The Kalshi loader follows
coloshword/kalshi-15m-backtest (MIT, see THIRD_PARTY.md).

A candle's close is not a fill, so results are flattering. That is why every
rule is also shown paying one cent more per contract.
"""
import argparse
import json
import math
import random
import time
from pathlib import Path

import requests

from kalshi import Kalshi, Market, Rejected, Uncertain
from strategy import MOVES, ONE, SIGMA_WIDEN, Book, Config, Fees, fair_yes, hold_signal, to_int

SERIES = "KXBTC15M"
DAY = 86400
CACHE = Path(__file__).resolve().parent / "data" / "history"


def get(api, path, **params):
    for attempt in range(5):
        time.sleep(0.15)
        try:
            return api.call("GET", path, params)
        except Rejected as e:
            if e.status != 429 or attempt == 4:
                raise
        except Uncertain:
            if attempt == 4:
                raise
        time.sleep(2 ** attempt)


def load_windows(api, day):
    """Settled markets closing on a UTC day, each with [end time, bid, ask] quotes."""
    ms, cursor = [], None
    while True:
        d = get(api, "/markets", series_ticker=SERIES, min_close_ts=day,
                max_close_ts=day + DAY - 1, limit=1000, cursor=cursor)
        ms += [m for m in d["markets"] if m.get("result") in ("yes", "no") and m.get("floor_strike")]
        cursor = d.get("cursor")
        if not cursor:
            break
    out = {}
    for m in ms:
        k = Market(m)
        out[k.ticker] = {"open": k.open, "close": k.close, "strike": k.strike, "result": k.result,
                         "ranges": k.ranges, "quotes": []}
    names = sorted(out, key=lambda t: out[t]["close"])
    for i in range(0, len(names), 20):
        group = names[i:i + 20]
        d = get(api, "/markets/candlesticks", market_tickers=",".join(group), period_interval=1,
                start_ts=int(out[group[0]]["open"]), end_ts=int(out[group[-1]]["close"]))
        for row in d["markets"]:
            if row["market_ticker"] in out:
                out[row["market_ticker"]]["quotes"] = [
                    [c["end_period_ts"], to_int(c["yes_bid"]["close_dollars"]),
                     to_int(c["yes_ask"]["close_dollars"])] for c in row["candlesticks"]]
    return list(out.values())


def load_spot(day):
    """[minute end, close, average of open/high/low/close] for a UTC day."""
    rows = {}
    for start in range(day, day + DAY, 300 * 60):
        time.sleep(0.15)
        r = requests.get("https://api.exchange.coinbase.com/products/BTC-USD/candles", timeout=10,
                         params={"granularity": 60, "start": start,
                                 "end": min(start + 299 * 60, day + DAY - 60)})
        r.raise_for_status()
        for t, lo, hi, op, cl, _ in r.json():
            rows[t + 60] = [t + 60, cl, (lo + hi + op + cl) / 4]
    return [rows[t] for t in sorted(rows)]


def cached(name, day, load):
    path = CACHE / f"{name}-{time.strftime('%Y%m%d', time.gmtime(day))}.json"
    if path.exists():
        return json.loads(path.read_text())
    data = load()
    if data:
        CACHE.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data))
    return data


def run(windows, spot, cfg, fees, seed=1):
    """Return {rule: [(close time, side, entry, pnl per contract in dollars)]}."""
    close = {int(t): c for t, c, _ in spot}
    avg = {int(t): a for t, _, a in spot}
    rng = random.Random(seed)
    no_trend = Config(**{**vars(cfg), "momentum_z": 0.0})
    rules = {"model + momentum": [], "model, no momentum": [], "coin flip": []}
    gaps = []

    def bet(name, w, side, price):
        n = cfg.max_contracts
        won = (w["result"] == "yes") == (side == 1)
        cost = (price if side == 1 else ONE - price) / ONE
        rules[name].append((w["close"], side, price, won - cost - fees.total(price, n, True) / n))

    for w in sorted(windows, key=lambda w: w["close"]):
        op, end = int(w["open"]), int(w["close"])
        if op in avg:
            g = w["strike"] - avg[op]
            if abs(g) < 0.001 * w["strike"]:
                gaps.append((op, g))
        recent = [g for t, g in gaps[-8:] if op - t < 9000]
        if not recent:
            continue
        basis = sum(recent) / len(recent)
        quotes = {int(t): (b, a) for t, b, a in w["quotes"]}
        done = set()
        for t in range(op + 60, end - int(cfg.hold_last_s) + 1, 60):
            path = [close.get(t - 60 * i) for i in range(61)]
            if t not in quotes or None in path:
                continue
            bid, ask = quotes[t]
            if not 0 < bid < ask < ONE:
                continue
            book = Book([(bid, 1e9)], [(ask, 1e9)])
            if end - t == 480:
                side = rng.choice((1, -1))
                bet("coin flip", w, side, ask if side == 1 else bid)
            rets = [math.log(path[i] / path[i + 1]) for i in range(60)]
            sigma = SIGMA_WIDEN * math.sqrt(sum(r * r for r in rets) / 3600)
            if not sigma:
                continue
            p = fair_yes(path[0] + basis, w["strike"], end - t, sigma)
            moves = {b: math.log(path[0] / path[b // 60]) for b in MOVES}
            ranges = [tuple(r) for r in w["ranges"]]
            for name, c, mv in (
                    ("model + momentum", cfg, (moves,)),
                    ("model, no momentum", no_trend, ({b: s * 1e-9 for b in MOVES} for s in (1, -1)))):
                if name in done:
                    continue
                for m in mv:
                    want, _ = hold_signal(c, book, p, sigma, m, fees, ranges)
                    if want:
                        bet(name, w, want[0], ask if want[0] == 1 else bid)
                        done.add(name)
                        break
    return rules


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


def show(rules, split):
    print(f"\n{'rule':20}{'period':>10}{'bets':>7}{'wins':>7}{'net c/contract':>16}"
          f"{'95% range':>18}{'paying 1c more':>16}")
    for name, bets in rules.items():
        for label, part in (("all", bets), ("older", [b for b in bets if b[0] < split]),
                            ("newest", [b for b in bets if b[0] >= split])):
            n, wins, mean, lo, hi = stats(part)
            print(f"{name:20}{label:>10}{n:7}{wins:7.0%}{mean:+16.2f}"
                  f"{f'{lo:+.2f} to {hi:+.2f}':>18}{stats(part, .01)[2]:+16.2f}")
    print("\nA rule has shown something only if its whole range is above zero in the newest "
          "third,\nand it still makes money paying 1c more.")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--days", type=int, default=30)
    ap.add_argument("--config", type=Path, default=Path(__file__).resolve().parent / "config.json")
    a = ap.parse_args()
    cfg = Config.load(a.config) if a.config.exists() else Config()
    api = Kalshi("prod")
    s = api.series(SERIES)
    fees = Fees(s["fee_type"], float(s["fee_multiplier"]))
    today = int(time.time() // DAY) * DAY
    windows, spot = [], []
    for i in range(a.days, 0, -1):
        day = today - i * DAY
        w = cached("windows", day, lambda: load_windows(api, day))
        windows += w
        spot += cached("spot", day, lambda: load_spot(day))
        print(f"\r{time.strftime('%Y-%m-%d', time.gmtime(day))}: {len(windows)} windows", end="", flush=True)
    if not windows:
        raise SystemExit("\nKalshi returned no settled windows for those days.")
    first = min(w["close"] for w in windows)
    print(f"\ncovering {time.strftime('%Y-%m-%d', time.gmtime(first))} to yesterday"
          "  (Kalshi moves older markets to a separate archive this script doesn't read)")
    show(run(windows, spot, cfg, fees), first + (today - first) * 2 / 3)


if __name__ == "__main__":
    main()
