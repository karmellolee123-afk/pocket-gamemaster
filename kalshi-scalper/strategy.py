"""Pure pricing and decision logic. No network, no clock.

Prices are integers in 1/10000 of a dollar (5600 = $0.56) and always refer to
the YES contract. `side` is +1 for long YES and -1 for long NO (short YES).
"""
import json
import math
from dataclasses import dataclass, fields

ONE = 10_000
# coin: decimals Kalshi rounds its settlement price to
COINS = {"BTC": 2, "ETH": 2, "SOL": 4, "XRP": 4, "DOGE": 7, "BNB": 2, "HYPE": 4}
# Thirds of a window, by seconds left. The learning bot spreads its bets evenly over them.
TIMES = {"early": (600, 900), "mid": (300, 600), "late": (0, 300)}
MIN_SIGMA = 3.6e-5  # per sqrt(second), about 20% annualised


@dataclass
class Config:
    strategy: str = "learn"  # "learn", "hold" (the trend rule alone) or "scalp"
    coins: tuple = ("BTC", "ETH", "SOL", "XRP", "DOGE")
    max_open_trades: int = 3  # across all coins, which tend to move together

    paper_money: float = 1000.0  # what the paper account starts with
    ai_min_edge: float = 0.02  # the learning strategy bets when it sees this much after fees

    # hold: buy when model and momentum agree, keep to settlement
    hold_min_edge: float = 0.02
    hold_max_spread: float = 0.02
    hold_entry_slip: float = 0.01
    hold_confirm_s: float = 4
    hold_last_s: float = 90
    momentum_z: float = 1.0
    max_hour_move: float = 0.003
    hold_min_price: float = 0.10
    hold_max_price: float = 0.90

    # scalp: rest a bid, sell a few cents higher
    model_weight: float = 0.5
    min_edge: float = 0.03
    take_profit: float = 0.04
    stop_loss: float = 0.05
    max_hold_s: float = 180
    min_price: float = 0.15
    max_price: float = 0.85
    max_spread: float = 0.03
    no_entry_first_s: float = 30
    no_entry_last_s: float = 240
    force_exit_last_s: float = 90
    entry_ttl_s: float = 15
    stop_slippage: float = 0.02
    cooldown_s: float = 30

    # both
    max_contracts: int = 5
    max_trade_cost: float = 5.0
    max_trades_per_window: int = 3
    max_daily_loss: float = 10.0
    max_consecutive_losses: int = 6

    def __post_init__(self):
        if self.strategy not in ("learn", "hold", "scalp"):
            raise ValueError('config: strategy must be "learn", "hold" or "scalp"')
        self.coins = tuple(self.coins)
        if not self.coins or len(set(self.coins)) != len(self.coins) or not set(self.coins) <= set(COINS):
            raise ValueError(f"config: coins must be a list from {', '.join(COINS)}")
        for f in fields(self):
            if f.name in ("strategy", "coins"):
                continue
            v = getattr(self, f.name)
            if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or v < 0:
                raise ValueError(f"config: {f.name} must be a non-negative number, got {v!r}")
        if not 0 <= self.model_weight <= 1:
            raise ValueError("config: model_weight must be between 0 and 1")
        if not 0 < self.min_price < self.max_price < 1:
            raise ValueError("config: need 0 < min_price < max_price < 1")
        if self.no_entry_last_s <= self.force_exit_last_s:
            raise ValueError("config: no_entry_last_s must be larger than force_exit_last_s")
        if min(self.take_profit, self.stop_loss, self.max_daily_loss) <= 0:
            raise ValueError("config: take_profit, stop_loss and max_daily_loss must be above 0")

    @classmethod
    def load(cls, path):
        with open(path) as f:
            return cls(**json.load(f))


@dataclass
class Book:
    bids: list  # [(price, size)] best first
    asks: list

    @property
    def bid(self):
        return self.bids[0][0] if self.bids else None

    @property
    def ask(self):
        return self.asks[0][0] if self.asks else None

    @property
    def ok(self):
        return bool(self.bids and self.asks and self.bid < self.ask)

    @property
    def mid(self):
        return (self.bid + self.ask) / 2


def to_int(dollars):
    return round(float(dollars) * ONE)


def to_str(price):
    return f"{price / ONE:.4f}"


def snap(price, ranges, up):
    """Round to a valid tick. `ranges` is [(start, end, step)]."""
    for start, end, step in ranges:
        if start <= price <= end:
            n = (price - start) / step
            p = start + (math.ceil(n) if up else math.floor(n)) * step
            break
    else:
        p = price
    lo = ranges[0][2]
    hi = ONE - ranges[-1][2]
    return int(min(max(p, lo), hi))


def tick_at(price, ranges):
    for start, end, step in ranges:
        if start <= price <= end:
            return step
    return ranges[0][2]


def fair_yes(spot, strike, secs_left, sigma):
    """P(final 60s average >= strike) under a driftless random walk.

    Averaging the last 60s shrinks that minute's variance to a third,
    so the effective horizon is secs_left - 40.
    """
    horizon = secs_left - 40 if secs_left >= 60 else secs_left / 3
    sd = max(sigma, MIN_SIGMA) * math.sqrt(max(horizon, 1))
    return 0.5 * (1 + math.erf(math.log(spot / strike) / sd / math.sqrt(2)))


def blend(model_p, book, weight):
    """Shrink the model towards the market, in price units."""
    return weight * model_p * ONE + (1 - weight) * book.mid


def entry_order(cfg, book, fair, ranges, maker_fee_pc=0.0):
    """Return (side, price, count) for a post-only entry, or None.

    maker_fee_pc: maker fee per contract in dollars, charged on the way in and out.
    """
    if not book.ok or book.ask - book.bid > round(cfg.max_spread * ONE):
        return None
    if not cfg.min_price * ONE <= book.mid <= cfg.max_price * ONE:
        return None
    best = None
    for side in (1, -1):
        near, far = (book.bid, book.ask) if side == 1 else (book.ask, book.bid)
        step = tick_at(near, ranges)
        price = near + side * step if abs(far - near) > step else near
        price = snap(price, ranges, up=side == -1)
        edge = side * (fair - price) - 2 * maker_fee_pc * ONE
        if edge >= cfg.min_edge * ONE and (best is None or edge > best[0]):
            best = (edge, side, price)
    if not best:
        return None
    _, side, price = best
    cost = (price if side == 1 else ONE - price) / ONE
    count = min(int(cfg.max_contracts), int(cfg.max_trade_cost / cost))
    return (side, price, count) if count >= 1 else None


MOVES = (5, 10, 20, 60, 180, 300, 900, 3600)  # look-backs in seconds
SIGMA_WIDEN = 1.05


def hold_signal(cfg, book, model_p, sigma, moves, fees, ranges):
    """Return ((side, limit, count), None) to buy now, or (None, reason).

    moves maps each look-back in MOVES to BTC's log return over it.
    """
    if not book.ok:
        return None, "book"
    if not cfg.hold_min_price * ONE <= book.mid <= cfg.hold_max_price * ONE:
        return None, "price"
    if book.ask - book.bid > round(cfg.hold_max_spread * ONE):
        return None, "spread"
    z = moves[180] / (sigma * math.sqrt(180))
    side = 1 if z > 0 else -1
    if abs(z) < cfg.momentum_z or side * moves[60] <= 0 or side * moves[300] <= 0:
        return None, "no trend"
    if side * moves[3600] > cfg.max_hour_move:
        return None, "extended"
    price = book.ask if side == 1 else book.bid
    edge = side * (model_p - price / ONE) - fees.per_contract(price, True)
    if edge < cfg.hold_min_edge:
        return None, "edge"
    limit = snap(price + side * round(cfg.hold_entry_slip * ONE), ranges, up=side == -1)
    if side * (model_p - limit / ONE) - fees.per_contract(limit, True) <= 0:
        return None, "edge at limit"
    cost = (limit if side == 1 else ONE - limit) / ONE + fees.per_contract(limit, True)
    count = min(int(cfg.max_contracts), int(cfg.max_trade_cost / cost))
    return ((side, limit, count), None) if count >= 1 else (None, "size")


def time_of(left):
    return next(k for k, (lo, hi) in TIMES.items() if lo < left <= hi or k == "late" or left > 900)


def exit_reason(cfg, book, fair, side, entry, held_s, secs_left, taker_fee_pc):
    """Reason to cross the spread and get out now, or None."""
    if secs_left <= cfg.force_exit_last_s:
        return "time"
    if held_s >= cfg.max_hold_s:
        return "max_hold"
    if not book.ok:
        return None
    if side * (book.mid - entry) <= -cfg.stop_loss * ONE:
        return "stop"
    out = book.bid if side == 1 else book.ask
    if fair is not None and side * (out - fair) >= taker_fee_pc * ONE:
        return "edge_gone"
    return None


class Fees:
    """Fee = rate * n * P * (1-P), rounded up to $0.0001 per order.

    That is Kalshi's rounding for accounts opened directly with Kalshi.
    """

    def __init__(self, fee_type, multiplier):
        self.taker = 0.07 * multiplier
        # Unknown types are charged as taker, so the bot errs on expensive.
        self.maker = {"quadratic": 0.0, "quadratic_with_maker_fees": self.taker / 4,
                      "quadratic_with_combo_maker_fees": self.taker / 2}.get(fee_type, self.taker)

    def per_contract(self, price, taker):
        p = price / ONE
        return (self.taker if taker else self.maker) * p * (1 - p)

    def total(self, price, count, taker):
        return math.ceil(self.per_contract(price, taker) * count * ONE - 1e-6) / ONE
