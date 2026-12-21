"""The settlement index itself, from Kalshi's public event data.

GET /live_data/events/{event} returns, for each of the last 3,600 seconds, the
trailing 60-second average of CF Benchmarks' BRTI. The value one second before a
window opens is its target price, and the value one second before it closes is
what it settles on.

Because the feed is an average it trails the current price by about 30 seconds,
so unsmooth() works out the underlying one-second prices.
"""
import math
import statistics
import threading
import time
from dataclasses import dataclass

from strategy import MOVES, SIGMA_WIDEN

SPAN = 60
SETTLE_OFFSET = 1  # the settling value is stamped this many seconds before close
MAX_AGE_S = 6
NEED = 3500  # seconds of history


@dataclass
class Snapshot:
    time: float
    spot: float
    sigma: float  # per sqrt(second)
    moves: dict


def unsmooth(avg):
    """Recover one-second prices from consecutive trailing 60-second averages.

    Each step of the average gives x[t] - x[t-60] exactly. That leaves the first
    60 prices unknown; they are chosen so the recovered path has no pattern
    repeating every 60 seconds. Returns prices for avg[1:].
    """
    n = len(avg)
    y = [0.0] * n
    total, count = [0.0] * SPAN, [1] * SPAN  # one known zero step per phase
    count[1] = 0
    for t in range(1, n):
        y[t] = (y[t - SPAN] if t >= SPAN else 0.0) + SPAN * (avg[t] - avg[t - 1])
        j = t % SPAN
        total[j] += y[t] - y[t - 1]
        count[j] += 1
    step = [-total[j] / count[j] for j in range(SPAN)]
    drift = sum(step) / SPAN
    base, level = [0.0] * SPAN, 0.0
    for j in range(1, SPAN):
        level += step[j] - drift
        base[j] = level
    shift = avg[0] - sum(base) / SPAN
    return [y[t] + base[t % SPAN] + shift for t in range(1, n)]


def snapshot(end, avg):
    """Current price, volatility and recent moves from averages ending at `end`."""
    if len(avg) < NEED or min(avg) <= 0:
        return None
    x = unsmooth(avg)
    if min(x) <= 0:
        return None
    last = len(x) - 1
    marks = [x[i] for i in range(last, -1, -60)]
    rets = [math.log(a / b) for a, b in zip(marks, marks[1:])]
    sigma = SIGMA_WIDEN * math.sqrt(sum(r * r for r in rets) / (60 * len(rets)))
    if not sigma:
        return None
    moves = {b: math.log(statistics.median(x[-3:]) / x[max(last - b, 0)]) for b in MOVES}
    # Single seconds can jump and snap straight back, so take the middle of three.
    return Snapshot(end, statistics.median(x[-3:]), sigma, moves)


def parse(payload):
    """Return (end time, averages), or None if the feed isn't what we expect."""
    series = payload["live_data"]["details"].get("timeseries") or []
    if len(series) < NEED:
        return None
    times = [p["t"] for p in series]
    if any(b - a != 1000 for a, b in zip(times, times[1:])):
        return None
    return times[-1] / 1000, [float(p["v"]) for p in series]


class IndexFeed:
    def __init__(self, api):
        self.api = api
        self.event = None
        self.latest = None
        self.error = None

    def start(self):
        threading.Thread(target=self._poll, daemon=True).start()

    def follow(self, event):
        self.event = event

    def _poll(self):
        while True:
            t0 = time.time()
            if self.event:
                try:
                    got = parse(self.api.call("GET", f"/live_data/events/{self.event}"))
                    snap = got and snapshot(*got)
                    if snap:
                        self.latest, self.error = snap, None
                    else:
                        self.error = "index data incomplete"
                except Exception as e:  # keep polling; old readings expire by themselves
                    self.error = str(e)[:120]
                    time.sleep(1)
            time.sleep(max(0.2, 1 - (time.time() - t0)))

    def get(self, now):
        s = self.latest
        return s if s and -2 <= now - s.time <= MAX_AGE_S else None
