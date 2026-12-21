"""Order handling. PaperBroker and LiveBroker share one interface.

side +1 buys YES, -1 sells YES (which is the same as buying NO).
"""
import time
import uuid
from dataclasses import dataclass

from kalshi import Rejected
from strategy import ONE, snap, to_int, to_str

PREFIX = "scalp-"


@dataclass
class Order:
    id: str
    ticker: str
    side: int
    price: int
    count: float
    filled: float = 0.0
    fee: float = 0.0
    open: bool = True
    placed: float = 0.0


class PaperBroker:
    """Fills a resting order only once the market reaches its price.

    Queue fills at the best price are ignored, so paper sees fewer fills than
    live would, and the ones it sees are those where price moved against it.
    """

    def __init__(self, api, fees):
        self.api, self.fees = api, fees

    def rest(self, market, side, price, count, expires, book):
        far = book.ask if side == 1 else book.bid
        if far is not None and side * (price - far) >= 0:
            return None
        return Order(uuid.uuid4().hex, market.ticker, side, price, count)

    def poll(self, o, book):
        far = book.ask if o.side == 1 else book.bid
        if o.open and far is not None and side_reached(o, far):
            levels = book.asks if o.side == 1 else book.bids
            size = sum(n for p, n in levels if side_reached(o, p))
            o.filled = min(o.count, o.filled + size)
            o.fee = self.fees.total(o.price, o.filled, taker=False)
            o.open = o.filled < o.count

    def cancel(self, o):
        o.open = False

    def take(self, market, side, limit, count, book, reduce=True):
        """Immediate-or-cancel. Returns (filled, average price, fee)."""
        time.sleep(0.3)  # fill against the book as it is after a realistic delay
        book = self.api.book(market.ticker)
        got = value = fee = 0.0
        for p, n in book.asks if side == 1 else book.bids:
            if side * (p - limit) > 0 or got >= count:
                break
            q = min(n, count - got)
            got, value, fee = got + q, value + q * p, fee + self.fees.per_contract(p, True) * q
        if not got:
            return 0.0, 0.0, 0.0
        avg = value / got
        return got, avg, self.fees.total(avg, got, taker=True)

    def recover(self, ticker):
        return None  # nothing can be out of step


def side_reached(o, price):
    return o.side * (o.price - price) >= 0


class LiveBroker:
    def __init__(self, api, fees):
        self.api, self.fees = api, fees

    def _body(self, market, side, price, count, **extra):
        return {
            "ticker": market.ticker,
            "client_order_id": PREFIX + uuid.uuid4().hex,
            "side": "bid" if side == 1 else "ask",
            "count": f"{count:.2f}",
            "price": to_str(price),
            "self_trade_prevention_type": "taker_at_cross",
            **extra,
        }

    def rest(self, market, side, price, count, expires, book):
        try:
            r = self.api.create(self._body(
                market, side, price, count, time_in_force="good_till_canceled",
                post_only=True, expiration_time=int(expires), cancel_order_on_pause=True))
        except Rejected as e:
            print(f"  order rejected: {e}")
            return None
        return Order(r["order_id"], market.ticker, side, price, count,
                     filled=float(r["fill_count"]))

    def poll(self, o, book=None):
        if not o.open:
            return
        d = self.api.order(o.id)
        # Never go backwards: order reads can trail the matching engine.
        o.filled = max(o.filled, float(d["fill_count_fp"]))
        o.fee = max(o.fee, float(d["maker_fees_dollars"]) + float(d["taker_fees_dollars"]))
        o.open = d["status"] == "resting"

    def cancel(self, o):
        if not o.open:
            return
        try:
            r = self.api.cancel(o.id)
            o.filled = max(o.filled, round(o.count - float(r["reduced_by"]), 2))
            o.fee = max(o.fee, self.fees.total(o.price, o.filled, taker=False))
            o.open = False
        except Rejected as e:
            if e.status != 404:
                raise
            self.poll(o)  # already filled, expired or cancelled
            if o.open:
                raise RuntimeError(f"order {o.id} can't be cancelled but still shows as resting")

    def take(self, market, side, limit, count, book, reduce=True):
        r = self.api.create(self._body(
            market, side, limit, count,
            time_in_force="immediate_or_cancel", reduce_only=reduce))
        got = float(r["fill_count"])
        if not got:
            return 0.0, 0.0, 0.0
        avg = to_int(r["average_fill_price"]) if r.get("average_fill_price") else limit
        fee = (float(r["average_fee_paid"]) * got if r.get("average_fee_paid")
               else self.fees.total(avg, got, taker=True))
        return got, avg, fee

    def recover(self, ticker):
        """Cancel this bot's resting orders and return the true signed position."""
        for o in self.api.resting(ticker):
            if (o.get("client_order_id") or "").startswith(PREFIX):
                try:
                    self.api.cancel(o["order_id"])
                except Rejected as e:
                    if e.status != 404:
                        raise
        time.sleep(2)  # let position reads catch up
        return self.api.position(ticker)
