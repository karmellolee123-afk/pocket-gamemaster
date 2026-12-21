#!/usr/bin/env python3
"""Kalshi 15-minute crypto bot. Paper trading unless --mode says otherwise."""
import argparse
import csv
import json
import os
import signal
import sys
import time
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

import ai
from broker import LiveBroker, PaperBroker
from index_feed import SETTLE_OFFSET, IndexFeed
from kalshi import Kalshi, Market, Rejected, Signer, Uncertain
from strategy import (ONE, TIMES, Config, Fees, blend, entry_order, exit_reason,
                      fair_yes, hold_signal, snap, time_of)

HERE = Path(__file__).resolve().parent
EPS = 0.005


def say(msg):
    print(f"{datetime.now():%H:%M:%S} {msg}", flush=True)


class Journal:
    """Closed trades and per-second readings, kept separately for each mode."""

    def __init__(self, folder, mode):
        folder.mkdir(parents=True, exist_ok=True)
        self.trades = folder / f"trades-{mode}.jsonl"
        self.folder, self.mode = folder, mode

    def open_path(self, coin):
        return self.folder / f"open-{self.mode}-{coin}.json"

    def save_open(self, coin, pos):
        """Remember a position held to settlement so a restart can still settle it."""
        if pos is None:
            self.open_path(coin).unlink(missing_ok=True)
            return
        tmp = self.open_path(coin).with_suffix(".tmp")
        tmp.write_text(json.dumps({
            "market": pos.market.raw, "side": pos.side, "entry": pos.entry, "count": pos.count,
            "opened": pos.opened, "fees": pos.fees, "size": pos.size, "why_in": pos.why_in}))
        os.replace(tmp, self.open_path(coin))  # a crash leaves the old file or the new one, never half

    def load_open(self, coin):
        if not self.open_path(coin).exists():
            return None
        d = json.loads(self.open_path(coin).read_text())
        d["market"] = Market(d["market"])
        return Position(**d)

    def add(self, trade):
        with open(self.trades, "a") as f:
            f.write(json.dumps(trade) + "\n")

    def read(self):
        if not self.trades.exists():
            return []
        return [json.loads(x) for x in self.trades.read_text().splitlines() if x.strip()]

    def tick(self, row):
        path = self.folder / f"ticks-{self.mode}-{datetime.now():%Y%m%d}.csv"
        new = not path.exists()
        with open(path, "a", newline="") as f:
            w = csv.writer(f)
            if new:
                w.writerow(["time", "ticker", "secs_left", "index_time", "spot", "strike",
                            "sigma", "model_yes", "yes_bid", "yes_ask", "last_reason", "ai_yes"])
            w.writerow(row)


@dataclass
class Position:
    market: object
    side: int
    entry: int
    count: float  # still open
    opened: float
    fees: float
    gross: float = 0.0  # dollars, from the part already closed
    size: float = 0.0
    why_in: dict = None  # model, price and signal at entry


GUESS_S = 20  # a paper best guess is made this long before its slot ends


class Ledger:
    """Money, losses and open trades across every coin, checked before each new trade.

    With real orders the limits in the config apply. On paper there are none: the learning
    strategy sizes its own bets and drops the kinds that lose, and only needs the money.
    """

    def __init__(self, cfg, journal, paper=False):
        self.cfg, self.journal, self.paper = cfg, journal, paper
        self.times = dict.fromkeys(TIMES, 0)  # bets made in each third of a window
        self.slots = {}  # coin -> the third it is waiting to bet in
        self.stakes = {}  # coin -> dollars that could still be lost
        self.day = f"{datetime.now():%Y-%m-%d}"
        self.money = cfg.paper_money
        self.day_pnl, self.losses = 0.0, 0
        for t in journal.read():
            if t.get("timing") in self.times:
                self.times[t["timing"]] += 1
            if t["day"] == self.day:
                self.book(t["pnl"])
            else:
                self.money += t["pnl"]

    def book(self, pnl):
        self.money += pnl
        self.day_pnl += pnl
        self.losses = self.losses + 1 if pnl < 0 else 0

    def pick_time(self, coin, left):
        """Give this window the third with the fewest bets so far, so the split evens out."""
        self.slots.pop(coin, None)
        waiting = list(self.slots.values())
        options = [k for k, (lo, _) in TIMES.items() if left > max(lo, self.cfg.hold_last_s) + GUESS_S]
        if options:
            self.slots[coin] = min(options, key=lambda k: self.times[k] + waiting.count(k))
        return self.slots.get(coin)

    def halted(self):
        if (self.journal.folder / "STOP").exists():
            return "STOP file present"
        today = f"{datetime.now():%Y-%m-%d}"
        if today != self.day:
            self.day, self.day_pnl, self.losses = today, 0.0, 0
        if self.paper:
            return None
        if self.day_pnl <= -self.cfg.max_daily_loss:
            return f"daily loss limit reached (${self.day_pnl:.2f})"
        if self.losses >= self.cfg.max_consecutive_losses:
            return f"{self.losses} losses in a row"
        return None

    def free(self):
        return self.money - sum(self.stakes.values())

    def refuse(self, stake):
        """Why a new trade costing `stake` is not allowed, or None. Assumes every open trade loses."""
        if self.halted():
            return self.halted()
        if self.paper:
            return "not enough paper money" if stake > self.free() else None
        if len(self.stakes) >= self.cfg.max_open_trades:
            return "too many open trades"
        if self.day_pnl - sum(self.stakes.values()) - stake < -self.cfg.max_daily_loss:
            return "could pass the daily loss limit"
        return None


class Bot:
    """Trades one coin."""

    def __init__(self, coin, api, broker, feed, cfg, journal, ledger, brain=None,
                 brain_file=None):
        self.coin, self.series = coin, f"KX{coin}15M"
        self.ledger, self.brain = ledger, brain
        self.brain_file = brain_file or journal.folder / f"brain-{journal.mode}.json"
        self.ai_yes = self.ai_said = self.x = None
        self.slot = None
        self.looks, self.ideas = [], {}  # what this window will teach
        self.to_score = []  # closed windows waiting for their result
        self.api, self.broker, self.feed = api, broker, feed
        self.cfg, self.journal = cfg, journal
        self.market = None
        self.entry = self.pos = self.exit = None
        self.snap = self.model = None
        self.signal_since = None  # (side, time)
        self.last_look = 0.0
        self.reason = None  # why the last look did not trade
        self.limit = None
        self.window_trades = 0
        self.not_before = 0.0
        self.dirty = False
        self.skip = None
        self.pos = journal.load_open(coin)
        if self.pos and any(t.get("opened") == self.pos.opened for t in journal.read()):
            self.pos = None  # already recorded; the last run stopped before clearing the file
            journal.save_open(coin, None)
        if self.pos:
            self.market, self.window_trades = self.pos.market, 1
            self.feed.follow(self.market.event)
            self.stake_open()
            say(f"picked up an open position in {self.market.ticker} from the last run")

    # ---- main step ------------------------------------------------------
    def stake_open(self):
        p = self.pos
        self.ledger.stakes[self.coin] = leg(p.side, p.entry) * p.count + p.fees

    def step(self, now, books=None):
        if self.brain:
            self.learn(now)
        if self.dirty:
            self.resync(now)
        if self.market and now >= self.market.close:
            if not self.finish_window(now):
                return
        if not self.market:
            m = self.api.current_market(self.series, now)
            if not m:
                return
            held = self.broker.recover(m.ticker)
            s = self.api.series(self.series)
            self.broker.fees = Fees(s["fee_type"], float(s["fee_multiplier"]))
            skew = self.api.clock_skew()
            self.start_window(m, held, now)
            if abs(skew) > 3:
                self.skip = f"clock off by {skew:+.0f}s"
            elif not m.known_rules:
                self.skip = "contract rules differ from the ones this bot knows"
            if self.skip:
                say(f"  sitting this window out: {self.skip}")
        m = self.market
        if m.strike is None:
            fresh = self.api.market(m.ticker)
            m.strike, m.strike_type = fresh.strike, fresh.strike_type

        book = (books or {}).get(m.ticker) or self.api.book(m.ticker)
        left = m.close - now
        fair = self.fair(now, left, book)

        if self.cfg.strategy == "learn":
            self.watch(left, book)
        if self.cfg.strategy != "scalp":
            if not self.pos:
                self.look_hold(now, left, book)
        elif self.pos:
            self.manage(now, left, book, fair)
        elif self.entry:
            self.work_entry(now, left, book, fair)
        else:
            self.look(now, left, book, fair)

    def start_window(self, market, held, now):
        self.market = market
        self.feed.follow(market.event)
        self.window_trades, self.skip, self.signal_since = 0, None, None
        self.slot = self.ledger.pick_time(self.coin, market.close - now)
        if held:
            self.skip = "account already holds a position here"
            say(f"!! {held:+g} contracts already open in {self.market.ticker}; leaving them alone.")
        say(f"window {self.market.ticker}  day P&L ${self.ledger.day_pnl:+.2f}")

    def fair(self, now, left, book):
        """Blended fair YES price, or None when any input is missing."""
        m, s = self.market, self.feed.get(now)
        self.snap = s
        self.model = fair_yes(s.spot, m.strike, m.close - SETTLE_OFFSET - s.time, s.sigma) if s and m.strike else None
        self.ai_yes = self.x = None
        if self.brain and self.model is not None and book.ok:
            x = ai.features(book, self.model, s)
            self.x = x
            self.ai_yes = self.brain.up(x)
            if left < 600 and self.ai_said != m.ticker:
                self.ai_said = m.ticker
                say(f"  {self.coin} AI: {self.ai_yes:.0%} up, Kalshi's price says {book.mid / ONE:.0%}. "
                    f"{self.brain.reasons(x)}")
        self.journal.tick([round(now, 2), m.ticker, round(left, 1), s and round(s.time, 1),
                           s and float(f"{s.spot:.9g}"), m.strike, s and s.sigma, self.model,
                           book.bid and book.bid / ONE, book.ask and book.ask / ONE, self.reason,
                           self.ai_yes and round(self.ai_yes, 4)])
        self.reason = None
        if self.model is None or not book.ok:
            return None
        return blend(self.model, book, self.cfg.model_weight)

    # ---- hold strategy --------------------------------------------------
    def look_hold(self, now, left, book):
        c, m = self.cfg, self.market
        if c.strategy == "learn" and time_of(left) != self.slot:
            self.reason, self.signal_since = f"waiting for its {self.slot} slot", None
            return
        if self.skip or self.window_trades or left < c.hold_last_s or self.ledger.halted() or self.model is None:
            self.signal_since = None
            return
        want, self.reason, source = None, None, None
        for source, want, why in self.wants(book, left):
            if want and source != "best guess" and c.strategy == "learn":
                bad = self.brain.avoid(self.kinds(source, want, book, left))
                want, why = (None, f"learned to avoid: {bad}") if bad else (want, None)
            self.reason = self.reason or why
            if want:
                break
        if not want:
            self.signal_since = None
            return
        self.reason = "signal"
        side, limit, count = want
        # A gap between looks (API error, computer asleep) breaks the confirmation.
        side_now = (source, side)
        if not self.signal_since or self.signal_since[0] != side_now or now - self.last_look > 3:
            self.signal_since = (side_now, now)
        self.last_look = now
        if now - self.signal_since[1] < c.hold_confirm_s:
            return
        cost = leg(side, limit) + self.broker.fees.per_contract(limit, True)
        if c.strategy == "learn" and self.ledger.paper and source != "best guess":
            count = min(self.brain.size(self.kinds(source, want, book, left), leg(side, limit), self.ledger.free()),
                        max(1, int(self.ledger.free() / cost)))
        no = self.ledger.refuse(cost * count)
        if no:
            self.reason = no
            return
        self.signal_since = None
        self.limit, self.dirty = limit, True
        got, avg, fee = self.broker.take(m, side, limit, count, book, reduce=False)
        self.dirty = False
        if got > EPS:
            self.window_trades = 1
            self.pos = Position(m, side, round(avg), got, now, fee, size=got, why_in={
                "model_yes": round(self.model, 4), "bid": book.bid / ONE, "ask": book.ask / ONE,
                "secs_left": round(left), "z": round(self.snap.moves[180] / (self.snap.sigma * 180 ** 0.5), 2),
                "sigma": self.snap.sigma, "ai_yes": self.ai_yes, "idea": source, "timing": time_of(left)})
            self.ledger.times[time_of(left)] += 1
            self.ledger.slots.pop(self.coin, None)
            self.stake_open()
            self.journal.save_open(self.coin, self.pos)
            say(f"  {self.coin} BOUGHT {'YES' if side == 1 else 'NO'} x{got:g} at {leg(side, avg):.4g} ({source}), "
                f"model {self.model if side == 1 else 1 - self.model:.3f}; holding to settlement")

    def wants(self, book, left):
        """The bets on offer right now, best source first: (source, order or None, reason)."""
        yield ("trend rule", *hold_signal(self.cfg, book, self.model, self.snap.sigma, self.snap.moves,
                                          self.broker.fees, self.market.ranges))
        if self.cfg.strategy == "learn" and self.x:
            if self.ledger.paper or self.brain.passed:
                yield ("own idea", *self.brain.want(self.cfg, book, self.x, self.broker.fees, self.market.ranges))
            end = max(TIMES[self.slot][0], self.cfg.hold_last_s) if self.slot else 0
            if self.ledger.paper and self.slot == time_of(left) and left <= end + GUESS_S:
                yield ("best guess", *self.brain.guess(self.cfg, book, self.x, self.market.ranges))

    def kinds(self, source, want, book, left):
        side = want[0]
        return self.brain.kinds_of(source, self.coin, side, leg(side, book.ask if side == 1 else book.bid),
                                   left, self.x)

    # ---- learning -------------------------------------------------------
    def watch(self, left, book):
        """Once a minute, note what the AI saw, and any bet it wanted, taken or not."""
        if not self.x or left < 120 or self.skip:
            return
        minute = int(left // 60)
        if self.looks and self.looks[-1][0] == minute:
            return
        self.looks.append((minute, self.x))
        for source, want, _ in self.wants(book, left):
            if want and source not in self.ideas and source != "best guess":
                side = want[0]
                price = book.ask if side == 1 else book.bid
                self.ideas[source] = (self.kinds(source, want, book, left), side,
                                      leg(side, price) + self.broker.fees.per_contract(price, True))

    def learn(self, now):
        """Teach the AI from closed windows once Kalshi has published their results."""
        if not self.to_score or now < self.to_score[0][0]:
            return
        due, ticker, looks, ideas = self.to_score[0]
        result = self.api.market(ticker).result
        if result not in ("yes", "no"):
            self.to_score[0] = (now + 20, ticker, looks, ideas)
            return
        self.to_score.pop(0)
        up = result == "yes"
        self.brain.learn_odds([x for _, x in looks], up)
        for kinds, side, cost in ideas.values():
            before = {k for k in kinds if self.brain.avoid([k])}
            self.brain.learn_bet(kinds, (up == (side == 1)) - cost)
            for k in kinds:
                now_bad = bool(self.brain.avoid([k]))
                if now_bad != (k in before):
                    say(f"  LEARNED: {'stop making' if now_bad else 'go back to'} bets of the kind '{k}'")
        self.brain.save(self.brain_file)

    # ---- scalp entry ----------------------------------------------------
    def look(self, now, left, book, fair):
        c, m = self.cfg, self.market
        if (fair is None or self.skip or now < self.not_before or self.ledger.halted()
                or self.window_trades >= c.max_trades_per_window
                or now - m.open < c.no_entry_first_s or left < c.no_entry_last_s):
            return
        fee = self.broker.fees.per_contract(book.mid, taker=False)
        want = entry_order(c, book, fair, m.ranges, fee)
        if not want:
            return
        side, price, count = want
        if self.ledger.refuse(leg(side, price) * count):
            return
        self.dirty = True
        self.entry = self.broker.rest(m, side, price, count, now + c.entry_ttl_s + 15, book)
        self.dirty = False
        if self.entry:
            self.entry.placed = now
            say(f"  {self.coin} bid {'YES' if side == 1 else 'NO'} x{count} at "
                f"{leg(side, price):.4g}  (fair {leg(side, fair):.3f})")
        else:
            self.not_before = now + 5

    def work_entry(self, now, left, book, fair):
        o, c = self.entry, self.cfg
        self.broker.poll(o, book)
        edge = o.side * (fair - o.price) / ONE if fair is not None else -1
        stale = now - o.placed > c.entry_ttl_s or edge < c.min_edge / 2 or left < c.no_entry_last_s
        # A partial fill is enough: stop buying and manage what we hold.
        if o.open and (o.filled > EPS or stale):
            self.broker.cancel(o)
        if o.open:
            return
        self.entry = None
        if o.filled > EPS:
            self.window_trades += 1
            self.pos = Position(self.market, o.side, o.price, o.filled, now, o.fee, size=o.filled)
            self.stake_open()
            say(f"  {self.coin} FILLED {'YES' if o.side == 1 else 'NO'} x{o.filled:g} at {leg(o.side, o.price):.4g}")

    # ---- exit -----------------------------------------------------------
    def manage(self, now, left, book, fair):
        p, c = self.pos, self.cfg
        if self.exit:
            self.broker.poll(self.exit, book)
            if not self.exit.open:
                self.absorb_exit(now)
                if not self.pos:
                    return
        fee = self.broker.fees.per_contract(book.mid if book.ok else p.entry, taker=True)
        why = exit_reason(c, book, fair, p.side, p.entry, now - p.opened, left, fee)
        if why:
            self.get_out(now, book, why, left)
        elif not self.exit:
            target = snap(p.entry + p.side * round(c.take_profit * ONE), p.market.ranges, up=p.side == 1)
            self.dirty = True
            self.exit = self.broker.rest(p.market, -p.side, target, p.count, p.market.close, book)
            self.dirty = False
            if not self.exit:  # the market is already at or past the target
                self.get_out(now, book, "target", left)

    def absorb_exit(self, now):
        o, self.exit = self.exit, None
        if o.filled > EPS:
            self.reduce(now, o.filled, o.price, o.fee, "target")

    def get_out(self, now, book, why, left):
        p = self.pos
        if self.exit:
            self.broker.cancel(self.exit)
            self.absorb_exit(now)
            if not self.pos:
                return
        near = book.bid if p.side == 1 else book.ask
        if near is None:
            say(f"  !! no one to sell to ({why}); retrying")
            return
        # Late in the window getting out matters more than the price.
        slip = self.cfg.stop_slippage if left > 45 else 1
        limit = snap(near - p.side * round(slip * ONE), p.market.ranges, up=p.side == -1)
        self.dirty = True
        got, avg, fee = self.broker.take(p.market, -p.side, limit, p.count, book)
        self.dirty = False
        if got > EPS:
            self.reduce(now, got, avg, fee, why)

    def reduce(self, now, count, price, fee, why):
        p = self.pos
        count = min(count, p.count)
        p.gross += p.side * (price - p.entry) / ONE * count
        p.fees += fee
        p.count = round(p.count - count, 2)
        if p.count > EPS:
            return
        pnl = round(p.gross - p.fees, 4)
        self.ledger.book(pnl)
        self.journal.add({
            "day": self.ledger.day, "time": round(now, 1), "ticker": p.market.ticker,
            "side": "yes" if p.side == 1 else "no", "count": p.size,
            "entry": leg(p.side, p.entry), "last_exit": round(leg(p.side, price), 4),
            "fees": round(p.fees, 4), "pnl": pnl, "held_s": round(now - p.opened, 1), "why": why,
            "opened": p.opened, "at_entry": p.why_in,
            "timing": (p.why_in or {}).get("timing"), "idea": (p.why_in or {}).get("idea")})
        say(f"  {self.coin} CLOSED ({why}) P&L ${pnl:+.2f}  day ${self.ledger.day_pnl:+.2f}")
        self.pos = None
        self.journal.save_open(self.coin, None)
        self.ledger.stakes.pop(self.coin, None)
        self.not_before = now + self.cfg.cooldown_s
        if self.ledger.halted():
            say(f"!! no more entries today: {self.ledger.halted()}")

    # ---- window end and recovery ----------------------------------------
    def finish_window(self, now):
        """True once nothing from the old window is outstanding."""
        if self.entry:
            # The order has expired. Whatever it filled goes to settlement.
            self.broker.cancel(self.entry)
            o, self.entry = self.entry, None
            if o.filled > EPS:
                self.pos = Position(self.market, o.side, o.price, o.filled, now, o.fee, size=o.filled)
        if self.exit:
            self.broker.cancel(self.exit)
            self.absorb_exit(now)
        if self.pos:
            result = self.api.market(self.market.ticker).result
            if result not in ("yes", "no"):
                return False
            self.reduce(now, self.pos.count, ONE if result == "yes" else 0, 0.0, "settled")
        if self.looks:
            self.to_score.append((now + 5, self.market.ticker, self.looks, self.ideas))
        self.looks, self.ideas = [], {}
        self.market = None
        return True

    def resync(self, now):
        """After an unclear order result, rebuild state from the account."""
        held = self.broker.recover(self.market.ticker)
        if held is None:
            self.dirty = False
            return
        say(f"  resynced with Kalshi: {held:+g} contracts")
        old, entry, ex = self.pos, self.entry, self.exit
        self.entry = self.exit = None
        side = 1 if held > 0 else -1
        if old:
            # Part or all of it closed while we could not see. The exact price is
            # unknown, so book the resting target if there was one, else the mid.
            closed = old.count - (abs(held) if side == old.side else 0)
            if closed > EPS:
                self.reduce(now, closed, ex.price if ex else self.last_mid(old), 0.0, "resync")
        if abs(held) >= EPS and not self.pos:
            price = entry.price if entry else self.limit or self.last_mid(None)
            self.window_trades += 1
            self.pos = Position(self.market, side, price, abs(held), now,
                                self.broker.fees.total(price, abs(held), taker=not entry), size=abs(held))
            self.stake_open()
            if self.cfg.strategy != "scalp":
                self.journal.save_open(self.coin, self.pos)
        self.dirty = False

    def last_mid(self, pos):
        book = self.api.book(self.market.ticker)
        return round(book.mid) if book.ok else (pos.entry if pos else ONE // 2)

    def shutdown(self):
        """Cancel orders and sell what is open."""
        if not self.market or not (self.entry or self.pos or self.exit or self.dirty):
            return
        if self.cfg.strategy != "scalp" and not self.dirty:
            return say("Stopping with a position open. It will settle on its own; start the bot "
                       "again to record the result.")
        say("closing up...")
        for _ in range(10):
            try:
                now = time.time()
                if self.dirty:
                    self.resync(now)
                if self.entry:
                    self.broker.cancel(self.entry)
                    o, self.entry = self.entry, None
                    if o.filled > EPS:
                        self.pos = Position(self.market, o.side, o.price, o.filled, now, o.fee,
                                            size=o.filled)
                if not self.pos or self.cfg.strategy != "scalp":
                    return
                if now >= self.market.close:
                    break
                self.get_out(now, self.api.book(self.market.ticker), "shutdown", 0)
                if not self.pos:
                    return
            except (Uncertain, Rejected, RuntimeError) as e:
                say(f"  !! {e}")
            time.sleep(1)
        say(f"!! COULD NOT CONFIRM FLAT in {self.market.ticker}. Check your Kalshi account now.")


def leg(side, price):
    """Price of the contract actually held, in dollars."""
    return (price if side == 1 else ONE - price) / ONE


def report(journal):
    trades = journal.read()
    if not trades:
        print("No closed trades yet.")
        return
    pnl = [t["pnl"] for t in trades]
    wins, losses = [p for p in pnl if p > 0], [p for p in pnl if p <= 0]
    n, mean = len(pnl), sum(pnl) / len(pnl)
    print(f"{n} trades, net ${sum(pnl):+.2f} after ${sum(t['fees'] for t in trades):.2f} fees")
    print(f"win rate {len(wins) / n:.0%}, average trade ${mean:+.3f}")
    if wins and losses:
        w, l = sum(wins) / len(wins), -sum(losses) / len(losses)
        print(f"average win ${w:.3f}, average loss ${l:.3f}, break-even win rate {l / (w + l):.0%}")
    if n > 1:
        se = (sum((p - mean) ** 2 for p in pnl) / (n - 1) / n) ** 0.5
        print(f"95% range for the true average trade: ${mean - 1.96 * se:+.3f} to ${mean + 1.96 * se:+.3f}")
    for label, key in (("how it closed", lambda t: t["why"]),
                       ("time of bet", lambda t: t.get("timing", "?")),
                       ("whose idea", lambda t: t.get("idea", "?")),
                       ("coin", lambda t: t["ticker"][2:].split("15M")[0])):
        print(label)
        for k in sorted({key(t) for t in trades}):
            g = [t["pnl"] for t in trades if key(t) == k]
            print(f"  {k:10} {len(g):4}  ${sum(g):+.2f}")


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("command", nargs="?", choices=["run", "report", "lessons"], default="run")
    ap.add_argument("--mode", choices=["paper", "demo", "live"], default="paper")
    ap.add_argument("--strategy", choices=["learn", "hold", "scalp"], help="overrides the config file")
    ap.add_argument("--confirm-live", action="store_true", help="required with --mode live")
    ap.add_argument("--config", type=Path, default=HERE / "config.json")
    ap.add_argument("--data", type=Path, default=HERE / "data")
    a = ap.parse_args()
    cfg = Config.load(a.config) if a.config.exists() else Config()
    if a.strategy:
        cfg.strategy = a.strategy
    journal = Journal(a.data, f"{a.mode}-{cfg.strategy}")
    if a.command == "report":
        return report(journal)
    if a.command == "lessons":
        mine = a.data / f"brain-{journal.mode}.json"
        return print(ai.Learner.load(mine if mine.exists() else ai.FILE).lessons())
    if a.mode == "live" and not a.confirm_live:
        sys.exit("Live mode trades real money. Add --confirm-live if you mean it.")

    signer = None
    if a.mode != "paper":
        key_id, key_file = os.getenv("KALSHI_KEY_ID"), os.getenv("KALSHI_KEY_FILE")
        if not key_id or not key_file:
            sys.exit("Set KALSHI_KEY_ID and KALSHI_KEY_FILE (path to the private key) first.")
        path = Path(key_file).expanduser()
        if os.name == "posix" and path.stat().st_mode & 0o077:
            sys.exit(f"Other users can read {path}. Run: chmod 600 {path}")
        signer = Signer(key_id, path.read_bytes())
    api = Kalshi("demo" if a.mode == "demo" else "prod", signer)

    skew = api.clock_skew()
    if abs(skew) > 3:
        sys.exit(f"This computer's clock is off by about {skew:+.0f}s. Fix it before trading.")
    say(f"{a.mode.upper()} mode, {cfg.strategy} strategy, {', '.join(cfg.coins)}")
    if signer:
        m = api.current_market(f"KX{cfg.coins[0]}15M", time.time())
        cash = api.balance(m.shard if m else None)
        say(f"cash available to these markets: ${cash:.2f}")
        if cash < 1:
            sys.exit("No cash where crypto markets trade. Kalshi keeps separate balances per exchange "
                     "shard, so move some to the crypto one on the Kalshi site.")
    brain = None
    if cfg.strategy == "learn":
        mine = a.data / f"brain-{journal.mode}.json"
        brain = ai.Learner.load(mine if mine.exists() else ai.FILE)
        say(f"AI has learned from {brain.windows} windows; it keeps learning from every one it sees.")
    ledger = Ledger(cfg, journal, paper=a.mode == "paper")
    bots = []
    for coin in cfg.coins:
        feed = IndexFeed(api)
        feed.start()
        broker = (PaperBroker if a.mode == "paper" else LiveBroker)(api, Fees("unknown", 1))
        bots.append(Bot(coin, api, broker, feed, cfg, journal, ledger, brain))
    say("Watching. Most looks end in no trade, so long quiet stretches are normal.")

    def stop(*_):
        raise KeyboardInterrupt
    signal.signal(signal.SIGTERM, stop)
    try:
        while True:
            t0 = time.time()
            books = {}
            try:
                open_now = [b.market.ticker for b in bots if b.market and t0 < b.market.close]
                books = api.books(open_now) if open_now else {}
            except (Uncertain, Rejected) as e:
                say(f"  !! {e}")
                time.sleep(1)
            for bot in bots:
                if bot.market and time.time() < bot.market.close and bot.market.ticker not in books:
                    continue  # no fresh prices for this one; try again next time round
                try:
                    bot.step(time.time(), books)
                except (Uncertain, Rejected, RuntimeError) as e:
                    say(f"  !! {bot.coin}: {e}")
            time.sleep(max(0.05, 1 - (time.time() - t0)))
    except KeyboardInterrupt:
        pass
    finally:
        for bot in bots:
            bot.shutdown()


if __name__ == "__main__":
    main()
