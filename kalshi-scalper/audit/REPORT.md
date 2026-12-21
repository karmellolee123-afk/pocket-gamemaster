# Results and open problems (2026-12-21)

**Short version:** the trend rule made money on four weeks it had never seen, but not by enough to rule out
luck. By the rule written down beforehand the result is **unclear**, so the next step is paper trading, not real money.

## Test on unseen weeks: BTC, 2026-11-23 to 2026-12-20

Each figure is profit per contract after the taker fee, buying at the listed ask.

| Rule | Bets | Won | Per contract | 95% range | If each costs 1c more |
|---|---|---|---|---|---|
| Trend rule (`hold`) | 405 | 69% | **+2.47c** | -1.40 to +6.35 | +1.47c |
| Same, without the trend check | 2,445 | 46% | -1.02c | -3.19 to +1.15 | -2.02c |
| Coin flip | 2,637 | 51% | -1.37c | -2.67 to -0.08 | -2.37c |

An earlier run, with the feed read one second late, gave the trend rule +1.21c (-1.61 to +4.04).

### The learning strategy (`learn`) on the same weeks

This is a second look at the same data, so it is weaker evidence. It started with the older days' experience.

- $1,000 became $1,040.90, with a worst drop of 5%.
- 1,490 bets: 497 early, 497 mid, 496 late.

| Whose idea | Bets | Won | Per contract | 95% range |
|---|---|---|---|---|
| Trend rule | 114 | 66% | +6.61c | -0.45 to +13.66 |
| AI's own idea | 222 | 73% | +1.65c | -4.68 to +7.99 |
| Best guess (nothing better turned up) | 1,154 | 63% | +0.18c | -2.23 to +2.60 |

| Time of bet | Per contract | 95% range |
|---|---|---|
| Early | -0.63c | -4.12 to +2.85 |
| Mid | +1.55c | -2.56 to +5.67 |
| Late | +1.76c | -2.40 to +5.91 |

No part of the window is shown to be better than another. None of these ranges is clear of zero.

## Winning 80% of the time is not the same as making money

A contract's price is roughly its chance of winning, so a high win rate can be bought by paying more:

| On the older days | Won | Per contract |
|---|---|---|
| Favourites at 80 to 90c, 4 minutes left | 84% | -0.95c |
| Favourites at 95c or more (Krypt Trader's default rule) | 97% | -0.16c |
| Trend rule | 66% | +3.78c |

## Can it predict better than Kalshi's price?

Not shown. On unseen weeks the formula alone was worse than Kalshi's price at 8, 4 and 2 minutes left. The AI, which
starts from Kalshi's price and adjusts it, came out level: error difference +0.00014 (-0.00210 to +0.00239, below
zero is better). Boosted trees and a small neural network were clearly worse on the older days, so they were not used.

## Settlement check

The index feed matched Kalshi's target price, settlement price and YES/NO result in all 2,649 windows checked in
the test period. The settling value is the one stamped one second before close.

## Facts and guesses

- **Checked:** the settlement feed, fees, the figures above, live market data for five coins, live paper betting.
- **Not checked:** real orders (only tested against a fake exchange), and any coin except BTC in a backtest.
- **Guess:** that the trend rule's profit is real and will last. Its settings were published on 2026-11-22.
- **Optimistic:** the replay uses one quote a minute and assumes the listed ask could be bought.

## What to do next, in order

1. Run the paper bot for several weeks. Around 400 trend-rule bets are needed to narrow the range to about 4c either way.
2. Backtest ETH, SOL, XRP and DOGE (`python backtest.py --coin ETH --days 52`), then decide which to keep.
3. Try `--mode demo` to prove the order code on Kalshi's practice exchange.
4. Add a weekly loss limit and automatic restart before any real money.

## Going live, and going back

Go live only if all of these hold: at least 400 new trend-rule paper bets, a whole 95% range above zero, still
profitable paying 1c more, and a clean week on the practice exchange. Start with one contract.

To stop: create `data/STOP`, or press Ctrl-C. Go back to paper if the daily limit is hit twice in a week, any
recorded result disagrees with Kalshi's, or the bot reports a position it did not expect. To undo a version, check
out the commit before it; saved trades and lessons in `data/` stay readable.
