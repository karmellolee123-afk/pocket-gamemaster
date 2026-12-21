"""Live BTC price: the median of several exchanges that feed CF Benchmarks' BRTI.

This approximates the settlement index. It is not the index itself.
"""
import math
import statistics
import threading
import time
from collections import deque

import requests


def _coinbase(j):
    return float(j["bid"]), float(j["ask"])


def _kraken(j):
    t = next(iter(j["result"].values()))
    return float(t["b"][0]), float(t["a"][0])


SOURCES = {
    "coinbase": ("https://api.exchange.coinbase.com/products/BTC-USD/ticker", _coinbase),
    "kraken": ("https://api.kraken.com/0/public/Ticker?pair=XBTUSD", _kraken),
    "bitstamp": ("https://www.bitstamp.net/api/v2/ticker/btcusd/", _coinbase),
}
FRESH_S = 4
MAX_DISAGREE = 0.002


class Feed:
    def __init__(self):
        self.latest = {}  # source -> (time, mid)
        self.history = deque(maxlen=6000)  # (time, price), about 1 per second
        self.lock = threading.Lock()

    def seed(self):
        """Load the last hour of 1-minute closes so trading need not wait for it."""
        r = requests.get("https://api.exchange.coinbase.com/products/BTC-USD/candles",
                         params={"granularity": 60}, timeout=5)
        r.raise_for_status()
        now = time.time()
        rows = sorted((c[0] + 60, float(c[4])) for c in r.json())
        with self.lock:
            self.history.extend((t, p) for t, p in rows if now - 4200 <= t <= now)

    def start(self):
        for name in SOURCES:
            threading.Thread(target=self._poll, args=(name,), daemon=True).start()
        threading.Thread(target=self._sample, daemon=True).start()

    def _poll(self, name):
        url, parse = SOURCES[name]
        http = requests.Session()
        while True:
            t0 = time.time()
            try:
                r = http.get(url, timeout=3)
                r.raise_for_status()
                bid, ask = parse(r.json())
                if 0 < bid <= ask:
                    self.latest[name] = (t0, (bid + ask) / 2)
            except Exception:
                pass  # the reading goes stale and is ignored
            time.sleep(max(0.1, 1 - (time.time() - t0)))

    def _sample(self):
        while True:
            now = time.time()
            p = self.price(now)
            if p:
                with self.lock:
                    self.history.append((now, p))
            time.sleep(1)

    def price(self, now):
        px = [p for t, p in list(self.latest.values()) if now - t <= FRESH_S]
        if len(px) < 2 or max(px) / min(px) - 1 > MAX_DISAGREE:
            return None
        return statistics.median(px)

    def _window(self, start, end):
        with self.lock:
            return [(t, p) for t, p in self.history if start <= t <= end]

    def average(self, start, end):
        """Mean price over the window, or None if too few samples were seen."""
        w = self._window(start, end)
        return sum(p for _, p in w) / len(w) if len(w) >= 0.6 * (end - start) else None

    def sigma(self, now, lookback=3600, step=60):
        """Realised volatility per sqrt(second), or None while warming up."""
        rets, last = [], None
        for t, p in self._window(now - lookback, now):
            if last is None or t - last[0] > 2 * step:
                last = (t, p)
            elif t - last[0] >= step:
                rets.append((math.log(p / last[1]), t - last[0]))
                last = (t, p)
        if len(rets) < 30:
            return None
        return math.sqrt(sum(r * r for r, _ in rets) / sum(dt for _, dt in rets))

    def moves(self, now, spot, lookbacks):
        """Log return over each look-back, or None if any past price is missing."""
        with self.lock:
            hist = list(self.history)
        out = {}
        for back in lookbacks:
            past = next(((t, p) for t, p in reversed(hist) if t <= now - back), None)
            if past is None or now - back - past[0] > 90:
                return None
            out[back] = math.log(spot / past[1])
        return out
