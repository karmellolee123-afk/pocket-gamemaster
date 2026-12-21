"""Small Kalshi REST client (trade API v2, V2 order endpoints)."""
import base64
import re
import time
from datetime import datetime
from email.utils import parsedate_to_datetime
from urllib.parse import urlparse

import requests

from strategy import ONE, Book, to_int

HOSTS = {
    "prod": "https://api.elections.kalshi.com/trade-api/v2",
    "demo": "https://external-api.demo.kalshi.co/trade-api/v2",
}


class Rejected(Exception):
    """4xx: Kalshi definitely did not carry out the request."""

    def __init__(self, status, body):
        super().__init__(f"HTTP {status}: {body[:300]}")
        self.status = status


class Uncertain(Exception):
    """Timeout, network error or 5xx: the request may have been carried out."""


class Signer:
    def __init__(self, key_id, pem):
        from cryptography.hazmat.primitives.serialization import load_pem_private_key
        self.key_id = key_id
        self.key = load_pem_private_key(pem, password=None)

    def headers(self, method, path):
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.primitives.asymmetric import padding, rsa
        ts = str(int(time.time() * 1000))
        msg = (ts + method + path).encode()
        if isinstance(self.key, rsa.RSAPrivateKey):
            sig = self.key.sign(
                msg,
                padding.PSS(padding.MGF1(hashes.SHA256()), padding.PSS.DIGEST_LENGTH),
                hashes.SHA256())
        else:
            sig = self.key.sign(msg)
        return {
            "KALSHI-ACCESS-KEY": self.key_id,
            "KALSHI-ACCESS-SIGNATURE": base64.b64encode(sig).decode(),
            "KALSHI-ACCESS-TIMESTAMP": ts,
        }


def ts(iso):
    return datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp()


class Market:
    def __init__(self, m):
        self.ticker = m["ticker"]
        self.event = m.get("event_ticker")
        self.open = ts(m["open_time"])
        self.close = ts(m["close_time"])
        # Very small prices carry their full precision only in custom_strike.
        self.strike = (m.get("custom_strike") or {}).get("floor_strike") or m.get("floor_strike")
        self.strike = float(self.strike) if self.strike is not None else None
        self.strike_type = m.get("strike_type")
        self.result = m.get("result") or ""
        self.shard = m.get("exchange_index")
        rules = m.get("rules_primary") or ""
        index = re.findall(r"simple average of the sixty seconds of CF Benchmarks' (\w+) before", rules)
        coin = re.match(r"KX(\w+?)15M-", self.ticker)
        expected = {"BTC": "BRTI"}.get(coin[1], f"{coin[1]}USDRTI") if coin else None
        # Only trade the contract this bot was written for.
        self.known_rules = (
            self.strike_type == "greater_or_equal" and self.close - self.open == 900
            and len(index) == 2 and index[0] == index[1] == expected
            and "is at least" in rules and "resolves to Yes" in rules)
        self.raw = m
        self.ranges = [
            (to_int(r["start"]), to_int(r["end"]), to_int(r["step"]))
            for r in m.get("price_ranges") or []
        ] or [(0, ONE, 100)]


class Kalshi:
    def __init__(self, env, signer=None, base=None):
        self.base = base or HOSTS[env]
        self.signer = signer
        self.http = requests.Session()

    def call(self, method, path, params=None, body=None):
        url = self.base + path
        headers = self.signer.headers(method, urlparse(url).path) if self.signer else {}
        try:
            r = self.http.request(method, url, params=params, json=body,
                                  headers=headers, timeout=5)
        except requests.RequestException as e:
            raise Uncertain(f"{method} {path}: {type(e).__name__}") from e
        if r.status_code >= 500:
            raise Uncertain(f"{method} {path}: HTTP {r.status_code}")
        if r.status_code >= 400:
            raise Rejected(r.status_code, r.text)
        try:
            return r.json()
        except ValueError as e:
            raise Uncertain(f"{method} {path}: response was not JSON") from e

    def clock_skew(self):
        r = self.http.get(self.base + "/exchange/status", timeout=5)
        r.raise_for_status()
        return time.time() - parsedate_to_datetime(r.headers["Date"]).timestamp()

    # market data
    def series(self, ticker):
        return self.call("GET", f"/series/{ticker}")["series"]

    def current_market(self, series, now):
        ms = [Market(m) for m in self.call(
            "GET", "/markets", {"series_ticker": series, "status": "open"})["markets"]]
        live = [m for m in ms if m.open <= now < m.close]
        return min(live, key=lambda m: m.close) if live else None

    def market(self, ticker):
        return Market(self.call("GET", f"/markets/{ticker}")["market"])

    def books(self, tickers):
        """Several order books in one request."""
        d = self.call("GET", "/markets/orderbooks", {"tickers": tickers})
        return {b["ticker"]: self._book(b["orderbook_fp"]) for b in d["orderbooks"]}

    def book(self, ticker):
        return self._book(self.call("GET", f"/markets/{ticker}/orderbook")["orderbook_fp"])

    @staticmethod
    def _book(b):
        bids = [(to_int(p), float(n)) for p, n in b.get("yes_dollars") or []]
        asks = [(ONE - to_int(p), float(n)) for p, n in b.get("no_dollars") or []]
        return Book(sorted(bids, reverse=True), sorted(asks))

    # account
    def balance(self, shard=None):
        """Cash in dollars. Kalshi keeps a separate balance per exchange shard."""
        d = self.call("GET", "/portfolio/balance")
        for row in d.get("balance_breakdown") or []:
            if shard is not None and row["exchange_index"] == shard:
                return float(row["balance"])
        return float(d["balance_dollars"])

    def position(self, ticker):
        """Signed contracts: positive is YES, negative is NO."""
        d = self.call("GET", "/portfolio/positions", {"ticker": ticker})
        for p in d.get("market_positions") or []:
            if p["ticker"] == ticker:
                return float(p["position_fp"])
        return 0.0

    def create(self, body):
        return self.call("POST", "/portfolio/events/orders", body=body)

    def cancel(self, order_id):
        return self.call("DELETE", f"/portfolio/events/orders/{order_id}")

    def order(self, order_id):
        return self.call("GET", f"/portfolio/orders/{order_id}")["order"]

    def resting(self, ticker):
        return self.call("GET", "/portfolio/orders",
                         {"ticker": ticker, "status": "resting"})["orders"]
