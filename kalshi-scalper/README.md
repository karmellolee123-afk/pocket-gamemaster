# Kalshi BTC 15-minute bot

Trades Kalshi's `KXBTC15M` markets ("BTC price up in the next 15 minutes?"). It runs on paper unless
you turn on live trading. It is separate from the Pocket Gamemaster app in this repo.

**Nothing here is proven to make money.** Run the backtest and a long paper test before risking cash.

## Setup

Needs Python 3.11 or newer.

```
cd kalshi-scalper
pip install -r requirements.txt
python backtest.py --days 30     # check the strategy on real past windows
python bot.py                    # paper trade on live prices, no account needed
python bot.py report             # results so far
```

Stop it with Ctrl-C. To change settings, copy `config.example.json` to `config.json`.

## Strategies

**`hold` (default).** Works out a fair price from live BTC, the target price, recent volatility and the
time left. It buys when all of these are true for 4 seconds, then holds to settlement:

- BTC is trending the same way over 1, 3 and 5 minutes
- the contract is at least 2c cheaper than the fair price, after fees
- BTC hasn't already moved more than 0.30% that way in the last hour

It makes at most one trade per window. There is no stop loss, so a losing trade loses its whole stake.

**`scalp`** (`python bot.py --strategy scalp`). Rests a bid and tries to sell about 4c higher, with a 5c
stop. Published tests of resting bids in these markets lost money even before fees, so treat this one as
an experiment. With the default settings it needs to win roughly two trades in three to break even.

Paper results are saved separately for each strategy, so you can run both and compare.

## Going live

1. Create an API key on Kalshi and save the private key file somewhere outside this folder.
2. Put cash in the part of your Kalshi account that trades crypto. Kalshi keeps separate balances per
   exchange "shard". The bot checks this and won't start if that balance is under $1.
3. Run it:

```
export KALSHI_KEY_ID=your-key-id
export KALSHI_KEY_FILE=/path/to/private-key.pem
python bot.py --mode demo                    # Kalshi's practice exchange (needs its own demo key)
python bot.py --mode live --confirm-live     # real money
```

Don't trade `KXBTC15M` by hand on the same account while the bot is running.

## Limits (defaults)

| Setting | Default |
|---|---|
| `max_contracts` per trade | 5 |
| `max_trade_cost` | $5 |
| `max_daily_loss` | $10, then no new trades until tomorrow |
| `max_consecutive_losses` | 6, then no new trades until tomorrow |

In `scalp`, a bad fill can take the day slightly past the loss limit.

## Known gaps

- The bot averages Coinbase, Kraken and Bitstamp. Kalshi settles on CF Benchmarks' index, which can differ
  by a few dollars. The bot measures that gap at each window open and corrects for it.
- The fair price assumes normally distributed moves. Real BTC has more big jumps than that.
- Paper fills are estimates.

Run the tests with `python -m unittest`. Credits are in [THIRD_PARTY.md](THIRD_PARTY.md).
