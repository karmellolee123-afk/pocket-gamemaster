#!/usr/bin/env python3
"""Replay the hold strategy over settled 15-minute windows. Public data, no key.

    python backtest.py --days 30 --coin BTC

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
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from index_feed import SETTLE_OFFSET, parse, snapshot
from kalshi import Kalshi, Market, Rejected, Uncertain
from strategy import COINS, MOVES, ONE, Book, Config, Fees, fair_yes, hold_signal, to_int

DAY = 86400
CACHE = Path(__file__).resolve().parent / "data" / "history"


PACE_S = 0.17  # Kalshi throttles keyless reads, so requests are spaced out across all threads
_turn, _next = threading.Lock(), [0.0]


def get(api, path, **params):
    for attempt in range(60):
        with _turn:
            time.sleep(max(0, _next[0] - time.monotonic()))
            _next[0] = time.monotonic() + PACE_S
        try:
            return api.call("GET", path, params)
        except Rejected as e:
            if e.status != 429 or attempt == 59:
                raise
        except Uncertain:
            if attempt == 59:
                raise
        time.sleep(min(2 ** attempt, 3) * random.uniform(0.7, 1.3))  # the budget refills in 3s


KEEP = ("ticker", "event_ticker", "open_time", "close_time", "floor_strike", "custom_strike", "strike_type",
        "result", "price_ranges", "expiration_value", "rules_primary", "exchange_index")


def pages(api, path, **params):
    cursor = None
    while True:
        d = get(api, path, cursor=cursor, **params)
        yield d["markets"]
        cursor = d.get("cursor")
        if not cursor:
            return


def archive(api, coin, first_day):
    """{day: markets} from Kalshi's archive, which can only be read from newest to oldest."""
    path = CACHE / f"archive-{coin}.json"
    if path.exists():
        saved = json.loads(path.read_text())
        if saved["from"] <= first_day:
            return {int(k): v for k, v in saved["days"].items()}
    days = {}
    for page in pages(api, "/historical/markets", series_ticker=f"KX{coin}15M", limit=1000):
        for m in page:
            days.setdefault(int(Market(m).close // DAY) * DAY, []).append({k: m[k] for k in KEEP if k in m})
        if not page or min(days) < first_day:
            break
    CACHE.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"from": first_day, "days": days}))
    return days


def minute(c):
    """[end time, bid, ask, lowest trade, highest trade, volume]; no trades gives None for both."""
    def price(kind, name):
        v = c[kind].get(name + "_dollars", c[kind].get(name))  # the archive leaves out the suffix
        return None if v is None else to_int(v)
    return [c["end_period_ts"], price("yes_bid", "close"), price("yes_ask", "close"), price("price", "low"),
            price("price", "high"), float(c.get("volume_fp") or c.get("volume") or 0)]


def load_windows(api, coin, day, old=None):
    """Settled markets closing on a UTC day, each with [end time, bid, ask, low, high, volume] per minute."""
    ms = old if old is not None else [m for page in pages(
        api, "/markets", series_ticker=f"KX{coin}15M", min_close_ts=day, max_close_ts=day + DAY - 1,
        limit=100) for m in page]
    ms = [m for m in ms if m.get("result") in ("yes", "no") and m.get("floor_strike")]
    out = {}
    for m in ms:
        k = Market(m)
        out[k.ticker] = {"open": k.open, "close": k.close, "strike": k.strike, "result": k.result,
                         "ranges": k.ranges, "quotes": [], "event": k.event,
                         "settle": float(m["expiration_value"]) if m.get("expiration_value") else None}
    names = sorted(out, key=lambda t: out[t]["close"])
    if old is not None:  # archived windows can only be read one at a time
        for t in names:
            d = get(api, f"/historical/markets/{t}/candlesticks", period_interval=1,
                    start_ts=int(out[t]["open"]), end_ts=int(out[t]["close"]))
            out[t]["quotes"] = [minute(c) for c in d["candlesticks"]]
        return list(out.values())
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
                out[row["market_ticker"]]["quotes"] = [minute(c) for c in row["candlesticks"]]
    return list(out.values())


def load_index(api, windows, scale):
    """{second: settlement-index average} for one day, from each hour's last window."""
    out = {}
    for w in windows:
        if w["close"] % 3600 == 0:
            got = parse(get(api, f"/live_data/events/{w['event']}"))
            if got:
                end, avg = int(got[0]), got[1]
                out.update((end - len(avg) + 1 + i, round(v * scale)) for i, v in enumerate(avg))
    return sorted(out.items())


def cache_file(name, day):
    return CACHE / f"{name}-{time.strftime('%Y%m%d', time.gmtime(day))}.json"


def cached(name, day, load):
    path = cache_file(name, day)
    if path.exists():
        return json.loads(path.read_text())
    data = load()
    if data:
        CACHE.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data))
    return data


def load(coin, days, until=float("inf"), every=1):
    """Windows, {second: index average} and fees for the last `days` full days before `until`."""
    api = Kalshi("prod")
    s = get(api, f"/series/KX{coin}15M")["series"]
    prefix = "" if coin == "BTC" else coin + "-"
    # Averages of 60 prices are whole multiples of this, so they can be stored exactly.
    scale = 6000 if coin == "BTC" else 60 * 10 ** (COINS[coin] + 3)
    today = int(time.time() // DAY) * DAY
    wanted = [d for d in range(today - days * DAY, today, DAY) if d < until and d // DAY % every == 0]
    names = (prefix + "windows", prefix + "index")
    missing = [d for d in wanted if not all(cache_file(n, d).exists() for n in names)]
    cutoff = calendar.timegm(time.strptime(get(api, "/historical/cutoff")["market_settled_ts"], "%Y-%m-%dT%H:%M:%SZ"))
    old = archive(api, coin, missing[0]) if missing and missing[0] < cutoff else {}

    def fetch(day):
        mine = Kalshi("prod")
        w = cached(names[0], day, lambda: load_windows(mine, coin, day, old.get(day, []) if day < cutoff else None))
        cached(names[1], day, lambda: load_index(mine, w, scale))
        print(f"\r{coin}: downloaded {time.strftime('%Y-%m-%d', time.gmtime(day))} ", end="", flush=True)
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(fetch, random.Random(1).sample(missing, len(missing))))
    windows, index = [], {}
    for day in wanted:
        if all(cache_file(n, day).exists() for n in names):
            windows += json.loads(cache_file(names[0], day).read_text())
            index.update((t, v / scale) for t, v in json.loads(cache_file(names[1], day).read_text()))
    print(f"{coin}: {len(windows)} windows", end="")
    print()
    return windows, index, Fees(s["fee_type"], float(s["fee_multiplier"]))


def looks(windows, index, last_s, lag=2):
    """Every usable minute: (window, time, book, index snapshot, formula price).

    `lag` is how many seconds old the index reading is when the quote is seen.
    """
    for w in sorted(windows, key=lambda w: w["close"]):
        op, end = int(w["open"]), int(w["close"])
        quotes = {int(t): (b, a) for t, b, a, *_ in w["quotes"]}
        for t in range(op + 60, end - int(last_s) + 1, 60):
            avg = [index.get(s) for s in range(t - lag - 3600, t - lag + 1)]
            if t not in quotes or None in avg:
                continue
            bid, ask = quotes[t]
            snap = snapshot(t - lag, avg)
            if snap and 0 < bid < ask < ONE:
                yield (w, t, Book([(bid, 1e9)], [(ask, 1e9)]), snap,
                       fair_yes(snap.spot, w["strike"], end - SETTLE_OFFSET - snap.time, snap.sigma))


def run(windows, index, cfg, fees, seed=1):
    """Replay every rule. Returns ({rule: bets}, probability records).

    A bet is (close time, side, entry, profit per contract in dollars).
    """
    rng = random.Random(seed)
    no_trend = Config(**{**vars(cfg), "momentum_z": 0.0})
    rules = {"model + momentum": [], "model, no momentum": [], "coin flip": []}
    probs, done = [], set()

    def bet(name, w, side, book):
        n = cfg.max_contracts
        price = book.ask if side == 1 else book.bid
        won = (w["result"] == "yes") == (side == 1)
        cost = (price if side == 1 else ONE - price) / ONE
        rules[name].append((w["close"], side, price, won - cost - fees.total(price, n, True) / n))

    for w, t, book, snap, p in looks(windows, index, cfg.hold_last_s):
        left = int(w["close"]) - t
        if left in (720, 480, 240, 120):
            probs.append((w["close"], left, p, book.mid / ONE, w["result"] == "yes"))
        if left == 480:
            bet("coin flip", w, rng.choice((1, -1)), book)
        ranges = [tuple(r) for r in w["ranges"]]
        for name, c, mv in (
                ("model + momentum", cfg, (snap.moves,)),
                ("model, no momentum", no_trend, ({b: s * 1e-9 for b in MOVES} for s in (1, -1)))):
            for m in mv:
                if (name, w["close"]) in done:
                    break
                want, _ = hold_signal(c, book, p, snap.sigma, m, fees, ranges)
                if want:
                    bet(name, w, want[0], book)
                    done.add((name, w["close"]))
    return rules, probs


def check_settlement(windows, index, coin="BTC"):
    """Does the index feed reproduce Kalshi's own targets, settlements and results?"""
    n = strike = settle = result = 0
    digits = COINS[coin]
    near = 1.1 * 10 ** -digits
    for w in windows:
        a, b = (index.get(int(w[k]) - SETTLE_OFFSET) for k in ("open", "close"))
        if a is None or b is None or w["settle"] is None:
            continue
        n += 1
        strike += abs(a - w["strike"]) < near
        settle += abs(b - w["settle"]) < near
        result += (round(b, digits) >= w["strike"]) == (w["result"] == "yes")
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
    ap.add_argument("--every", type=int, default=1, help="use only every Nth day, to download less")
    ap.add_argument("--coin", choices=list(COINS), default="BTC")
    ap.add_argument("--split", help="first day (YYYY-MM-DD) of the test period; default: newest third")
    ap.add_argument("--config", type=Path, default=Path(__file__).resolve().parent / "config.json")
    a = ap.parse_args()
    cfg = Config.load(a.config) if a.config.exists() else Config()
    today = int(time.time() // DAY) * DAY
    windows, index, fees = load(a.coin, a.days, every=a.every)
    if not windows:
        raise SystemExit("\nKalshi returned no settled windows for those days.")
    first = min(w["close"] for w in windows)
    print(f"\ncovering {time.strftime('%Y-%m-%d', time.gmtime(first))} to yesterday"
          "  (Kalshi moves older markets to a separate archive this script doesn't read)")
    check_settlement(windows, index, a.coin)
    split = first + (today - first) * 2 / 3
    if a.split:
        split = calendar.timegm(time.strptime(a.split, "%Y-%m-%d"))
    rules, probs = run(windows, index, cfg, fees)
    show(rules, split)
    show_calibration([p for p in probs if p[0] >= split])


if __name__ == "__main__":
    main()
