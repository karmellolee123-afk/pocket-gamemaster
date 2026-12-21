"""Run with: python -m unittest -v"""
import base64
import json
import math
import random
import tempfile
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from unittest import mock

import backtest
import bot as botmod
import broker as brokermod
from bot import Bot, Journal
from broker import LiveBroker, PaperBroker
from kalshi import Kalshi, Market, Rejected, Signer, Uncertain
from strategy import Book, Config, Fees, entry_order, exit_reason, fair_yes, snap

R = [(0, 10000, 100)]
FEES = Fees("quadratic", 1)


def book(bid, ask, n=100.0):
    return Book([(bid, n)], [(ask, n)])


class Pricing(unittest.TestCase):
    def test_fair_value(self):
        self.assertAlmostEqual(fair_yes(90000, 90000, 600, 5e-5), 0.5)
        self.assertGreater(fair_yes(90100, 90000, 600, 5e-5), 0.7)
        self.assertGreater(fair_yes(90100, 90000, 120, 5e-5), fair_yes(90100, 90000, 600, 5e-5))

    def test_fees(self):
        self.assertEqual(FEES.total(5000, 100, True), 1.75)
        self.assertEqual(FEES.total(5000, 1, True), 0.02)
        self.assertEqual(FEES.total(5000, 100, False), 0)
        self.assertGreater(Fees("something_new", 1).maker, 0)

    def test_snap_uses_fine_ticks_near_the_edges(self):
        r = [(0, 1000, 10), (1000, 9000, 100), (9000, 10000, 10)]
        self.assertEqual(snap(5550, r, False), 5500)
        self.assertEqual(snap(5550, r, True), 5600)
        self.assertEqual(snap(9555, r, False), 9550)
        self.assertEqual(snap(20000, r, True), 9990)

    def test_entry_sides_and_size(self):
        c = Config(max_contracts=100, max_trade_cost=5)
        self.assertEqual(entry_order(c, book(5000, 5100), 5400, R), (1, 5000, 10))
        self.assertEqual(entry_order(c, book(5000, 5100), 4700, R), (-1, 5100, 10))
        self.assertIsNone(entry_order(c, book(5000, 5100), 5100, R))
        self.assertIsNone(entry_order(c, book(5000, 5900), 7000, R))
        self.assertIsNone(entry_order(c, Book([], []), 7000, R))

    def test_exit_reasons_mirror(self):
        c = Config()
        for side, down in ((1, book(4300, 4400)), (-1, book(5600, 5700))):
            self.assertEqual(exit_reason(c, down, None, side, 5000, 1, 500, .0175), "stop")
        self.assertEqual(exit_reason(c, book(4900, 5000), None, 1, 5000, 1, 89, .0175), "time")
        self.assertIsNone(exit_reason(c, book(4900, 5000), 5000, 1, 5000, 1, 500, .0175))

    def test_bad_config(self):
        for bad in ({"max_daily_loss": 0}, {"stop_loss": -1}, {"model_weight": 2},
                    {"no_entry_last_s": 10}, {"min_edge": float("nan")}):
            with self.assertRaises(ValueError):
                Config(**bad)


class FakeFeed:
    spot, strike_seen = 90000.0, 90000.0

    def price(self, now): return self.spot
    def sigma(self, now): return 5e-5
    def average(self, a, b): return self.strike_seen
    trend = 0.001
    def moves(self, now, spot, backs): return {b: self.trend for b in backs}


def market(t0, strike=90000.0):
    iso = lambda t: time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t))
    return Market({"ticker": "M1", "open_time": iso(t0), "close_time": iso(t0 + 900),
                   "floor_strike": strike, "strike_type": "greater_or_equal",
                   "price_ranges": [{"start": "0", "end": "1", "step": "0.01"}]})


class FakeApi:
    """Market data plus a scriptable order endpoint."""

    def __init__(self, t0):
        self.m, self.b, self.pos = market(t0), book(5000, 5100), 0.0
        self.orders, self.script, self.bodies = {}, [], []

    def current_market(self, s, now): return self.m if self.m.open <= now < self.m.close else None
    def market(self, t): return self.m
    def book(self, t): return self.b
    def position(self, t): return self.pos

    def create(self, body):
        self.bodies.append(body)
        act = self.script.pop(0) if self.script else "rest"
        sign = 1 if body["side"] == "bid" else -1
        n = float(body["count"])
        if act == "reject":
            raise Rejected(400, "post only cross")
        if act == "ioc":
            self.pos += sign * n
            return {"order_id": "x", "fill_count": body["count"], "average_fill_price": body["price"]}
        oid = f"o{len(self.orders)}"
        self.orders[oid] = {"order_id": oid, "client_order_id": body["client_order_id"], "n": n,
                            "sign": sign, "fill_count_fp": "0", "status": "resting",
                            "maker_fees_dollars": "0", "taker_fees_dollars": "0"}
        if act == "lost_filled":
            self.fill(oid, n)
        if act.startswith("lost"):
            raise Uncertain("timeout")
        return {"order_id": oid, "fill_count": "0.00"}

    def fill(self, oid, n):
        o = self.orders[oid]
        o["fill_count_fp"] = str(float(o["fill_count_fp"]) + n)
        self.pos += o["sign"] * n
        if float(o["fill_count_fp"]) >= o["n"]:
            o["status"] = "executed"

    def order(self, oid): return self.orders[oid]
    def resting(self, t): return [o for o in self.orders.values() if o["status"] == "resting"]

    def cancel(self, oid):
        o = self.orders[oid]
        if o["status"] != "resting":
            raise Rejected(404, "not found")
        o["status"] = "canceled"
        return {"reduced_by": str(o["n"] - float(o["fill_count_fp"]))}


class BotCase(unittest.TestCase):
    def setUp(self):
        self.t0 = float(int(time.time()))
        self.api, self.feed = FakeApi(self.t0), FakeFeed()
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.journal = Journal(Path(tmp.name), "test")
        for target in (mock.patch.object(brokermod.time, "sleep"), mock.patch.object(botmod, "say")):
            target.start()
            self.addCleanup(target.stop)

    def make(self, cls, **cfg):
        cfg.setdefault("strategy", "scalp")
        self.bot = Bot(self.api, cls(self.api, FEES), self.feed, Config(**cfg), self.journal)
        return self.bot

    def step(self, t): self.bot.step(self.t0 + t)


class Paper(BotCase):
    def enter(self):
        self.make(PaperBroker)
        self.feed.spot = 90100.0  # model well above the 50c market
        self.step(60)
        self.assertEqual(self.bot.entry.side, 1)
        self.api.b = book(4900, 5000)
        self.step(61)
        self.assertEqual(self.bot.pos.count, 5)

    def test_winner(self):
        self.enter()
        self.step(62)
        self.assertEqual(self.bot.exit.price, 5400)
        self.api.b = book(5400, 5500)
        self.step(63)
        self.assertIsNone(self.bot.pos)
        self.assertAlmostEqual(self.bot.day_pnl, 0.20)

    def test_stop_costs_slippage_and_fee(self):
        self.enter()
        self.step(62)
        self.api.b = book(4400, 4500)
        self.step(63)
        t = self.journal.read()[0]
        self.assertEqual(t["why"], "stop")
        self.assertAlmostEqual(t["pnl"], -0.30 - 0.09)

    def test_time_exit(self):
        self.enter()
        self.bot.pos.opened = self.t0 + 800
        self.step(815)
        self.assertEqual(self.journal.read()[0]["why"], "time")

    def test_settles_if_nobody_buys(self):
        self.enter()
        self.api.b = Book([], [])
        self.step(850)
        self.step(901)
        self.assertIsNotNone(self.bot.pos)  # waits for the result
        self.api.m.result = "no"
        self.step(905)
        self.assertAlmostEqual(self.bot.day_pnl, -2.5)

    def test_no_entry_when_inputs_missing_or_late(self):
        self.make(PaperBroker)
        self.feed.spot = 90100.0
        self.step(10)
        self.step(700)
        self.feed.strike_seen = None
        self.bot.gaps.clear()
        self.step(60)
        self.assertIsNone(self.bot.entry)

    def test_daily_loss_limit_survives_restart(self):
        day = time.strftime("%Y-%m-%d")
        self.journal.add({"day": day, "pnl": -10.0})
        self.make(PaperBroker)
        self.feed.spot = 90100.0
        self.step(60)
        self.assertIsNone(self.bot.entry)
        self.assertIn("daily loss", self.bot.halted())


class Live(BotCase):
    def start(self, *script):
        self.make(LiveBroker)
        self.feed.spot = 90100.0
        self.api.script = list(script)

    def test_partial_fill_cancels_rest_then_sells_exactly_that(self):
        self.start()
        self.step(60)
        e = self.api.bodies[0]
        self.assertTrue(e["post_only"])
        self.assertEqual((e["side"], e["price"], e["count"]), ("bid", "0.5000", "5.00"))
        self.api.fill("o0", 2)
        self.step(61)
        self.assertEqual(self.api.orders["o0"]["status"], "canceled")
        self.step(62)
        x = self.api.bodies[1]
        self.assertEqual((x["side"], x["price"], x["count"]), ("ask", "0.5400", "2.00"))
        self.api.fill("o1", 2)
        self.step(63)
        self.assertEqual(self.api.pos, 0)
        self.assertAlmostEqual(self.bot.day_pnl, 0.08)

    def test_stop_after_partial_target_never_oversells(self):
        self.start()
        self.step(60); self.api.fill("o0", 5); self.step(61); self.step(62)
        self.api.fill("o1", 3)
        self.api.b, self.api.script = book(4300, 4400), ["ioc"]
        self.step(63)
        x = self.api.bodies[-1]
        self.assertTrue(x["reduce_only"])
        self.assertEqual((x["count"], x["time_in_force"]), ("2.00", "immediate_or_cancel"))
        self.assertEqual(self.api.pos, 0)
        self.assertIsNone(self.bot.pos)

    def test_lost_reply_is_reconciled(self):
        self.start("lost_filled")
        with self.assertRaises(Uncertain):
            self.step(60)
        self.step(61)
        self.assertEqual((self.bot.pos.side, self.bot.pos.count), (1, 5))
        self.assertEqual(len(self.api.bodies), 2)  # the only new order is the exit

    def test_lost_reply_resting_order_is_cancelled(self):
        self.start("lost")
        with self.assertRaises(Uncertain):
            self.step(60)
        self.feed.spot = 90000.0
        self.step(61)
        self.assertEqual(self.api.resting("M1"), [])
        self.assertIsNone(self.bot.pos)

    def test_existing_position_is_left_alone(self):
        self.api.pos = 7.0
        self.start()
        self.step(60)
        self.assertEqual(self.api.bodies, [])

    def test_startup_error_does_not_skip_position_check(self):
        self.api.pos = 7.0
        self.start()
        with mock.patch.object(self.api, "position", side_effect=Uncertain("x")):
            with self.assertRaises(Uncertain):
                self.step(60)
        self.step(61)
        self.assertEqual(self.api.bodies, [])

    def test_shutdown_sells(self):
        self.start()
        self.step(60); self.api.fill("o0", 5); self.step(61); self.step(62)
        self.api.script = ["ioc"]
        self.bot.shutdown()
        self.assertEqual(self.api.pos, 0)
        self.assertEqual(self.api.resting("M1"), [])


class Hold(BotCase):
    def start(self, cls=LiveBroker, **cfg):
        self.make(cls, strategy="hold", **cfg)
        self.feed.spot = 90100.0
        self.api.script = ["ioc"]

    def test_waits_for_confirmation_then_buys_and_settles(self):
        self.start()
        for t in (60, 61, 63):
            self.step(t)
        self.assertEqual(self.api.bodies, [])
        self.step(64)
        o = self.api.bodies[0]
        self.assertEqual((o["side"], o["price"], o["time_in_force"], o["reduce_only"]),
                         ("bid", "0.5200", "immediate_or_cancel", False))
        for t in range(65, 890, 5):
            self.step(t)
        self.assertEqual(len(self.api.bodies), 1)  # one trade per window, never sold
        self.api.m.result = "yes"
        self.step(901)
        self.assertAlmostEqual(self.bot.day_pnl, 5 * 0.48 - 0.09)

    def test_flicker_resets_confirmation(self):
        self.start()
        self.step(60)
        self.feed.trend = 0.0
        self.step(62)
        self.feed.trend = 0.001
        self.step(64)
        self.assertEqual(self.api.bodies, [])

    def test_buys_no_on_a_downtrend(self):
        self.start()
        self.feed.spot, self.feed.trend = 89900.0, -0.001
        self.step(60); self.step(64)
        self.assertEqual((self.api.bodies[0]["side"], self.api.bodies[0]["price"]), ("ask", "0.4900"))

    def test_momentum_against_model_means_no_trade(self):
        self.start()
        self.feed.trend = -0.001
        self.step(60); self.step(64)
        self.assertEqual(self.api.bodies, [])

    def test_restart_settles_saved_position(self):
        self.start()
        self.step(60); self.step(64)
        self.bot.shutdown()
        self.make(LiveBroker, strategy="hold")
        self.assertEqual(self.bot.pos.count, 5)
        self.api.m.result = "no"
        self.step(901)
        self.assertAlmostEqual(self.journal.read()[0]["pnl"], -5 * 0.52 - 0.09)
        self.assertIsNone(self.journal.load_open())

    def test_lost_reply_never_double_buys(self):
        self.start()
        self.api.script = ["lost_filled"]
        self.step(60)
        with self.assertRaises(Uncertain):
            self.step(64)
        for t in range(65, 120):
            self.step(t)
        self.assertEqual(len(self.api.bodies), 1)
        self.assertEqual((self.bot.pos.count, self.bot.pos.entry), (5, 5200))

    def test_stake_must_fit_daily_limit(self):
        self.start(max_daily_loss=2.0)
        self.step(60); self.step(64)
        self.assertEqual(self.api.bodies, [])


class Backtest(unittest.TestCase):
    """Invented prices: a fair market must show no edge, a lagging one must show some."""

    def simulate(self, lag):
        rng, sig, start = random.Random(7), 5e-5, 86400 * 20000
        steps = 86400 * 6 // 60
        p, spot = 90000.0, []
        for i in range(steps + 61):
            spot.append([start - 3600 + 60 * i, p, p])
            p *= math.exp(rng.gauss(0, sig * math.sqrt(60)))
        px = {t: c for t, c, _ in spot}
        windows = []
        for op in range(start, start + 86400 * 6 - 900, 900):
            k, end = px[op], op + 900
            quotes = []
            for t in range(op + 60, end, 60):
                fair = 0.5 * (1 + math.erf(math.log(px[t - lag] / k) / sig / math.sqrt(2 * (end - t))))
                mid = min(max(round(fair * 100), 2), 98) * 100
                quotes.append([t, mid - 100, mid + 100 if mid < 9800 else 9850])
            windows.append({"open": op, "close": end, "strike": k, "ranges": R, "quotes": quotes,
                            "result": "yes" if px[end] >= k else "no"})
        return backtest.run(windows, spot, Config(), FEES)

    def test_fair_market_has_no_edge(self):
        for name, bets in self.simulate(0).items():
            n, _, mean, lo, hi = backtest.stats(bets)
            if n > 100:
                self.assertLess(lo, 0, name)

    def test_lagging_market_is_found(self):
        n, _, mean, lo, _ = backtest.stats(self.simulate(120)["model + momentum"])
        self.assertGreater(n, 100)
        self.assertGreater(lo, 0)


class FeedMath(unittest.TestCase):
    def test_sigma_and_moves(self):
        from feed import Feed
        f, rng, p = Feed(), random.Random(3), 90000.0
        for i in range(4000):
            p *= math.exp(rng.gauss(0, 5e-5))
            f.history.append((1000.0 + i, p))
        self.assertAlmostEqual(f.sigma(4999), 5e-5, delta=1.2e-5)
        self.assertAlmostEqual(f.moves(4999, p, (60,))[60], math.log(p / f.history[-61][1]), places=4)
        self.assertIsNone(f.moves(4999, p, (7200,)))


class Http(unittest.TestCase):
    def test_signature_book_and_errors(self):
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import padding, rsa
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        pem = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                serialization.NoEncryption())
        seen = {}

        class H(BaseHTTPRequestHandler):
            def do_GET(self):
                seen["headers"], seen["path"] = self.headers, self.path
                code = 503 if "balance" in self.path else 200
                out = json.dumps({"orderbook_fp": {
                    "yes_dollars": [["0.4000", "5.00"], ["0.5000", "9.00"]],
                    "no_dollars": [["0.3000", "1.00"], ["0.4800", "2.00"]]},
                    "market_positions": [{"ticker": "M", "position_fp": "-3.00"}]}).encode()
                self.send_response(code); self.end_headers(); self.wfile.write(out)
            def log_message(self, *a): pass

        srv = HTTPServer(("127.0.0.1", 0), H)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        self.addCleanup(srv.server_close)
        self.addCleanup(srv.shutdown)
        api = Kalshi("demo", Signer("id", pem), f"http://127.0.0.1:{srv.server_port}/trade-api/v2")
        api.http.trust_env = False
        b = api.book("M")
        self.assertEqual((b.bid, b.ask), (5000, 5200))
        self.assertEqual(api.position("M"), -3)
        h = seen["headers"]
        msg = h["KALSHI-ACCESS-TIMESTAMP"] + "GET" + seen["path"].split("?")[0]
        key.public_key().verify(
            base64.b64decode(h["KALSHI-ACCESS-SIGNATURE"]), msg.encode(),
            padding.PSS(padding.MGF1(hashes.SHA256()), padding.PSS.DIGEST_LENGTH), hashes.SHA256())
        with self.assertRaises(Uncertain):
            api.balance()


if __name__ == "__main__":
    unittest.main()
