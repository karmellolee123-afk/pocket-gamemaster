# Other people's code: what was checked and what was used

Read on 2026-12-21. None of it was run and none was given an account key. "Read" means the files listed, not every line.
A public repo without a licence may be read, but its code can't be copied.

## Kalshi bots

| Repo and version | Licence | Files read | What it does | Tested on our data (older BTC days) | Decision |
|---|---|---|---|---|---|
| SiddhaBasu/kalshi-bot `00f6c52` | none | model.py, findings notes, feature list | Same fair-price formula as ours, plus a trained model | Formula with a 2% gap: 2,258 bets, -1.21c | Nothing used. Its trained model was not reproduced |
| Tushqe/Kalshi-trade-bot `5dee0d1` | none | ensemble.py, signals.py, part of short_term_engine.py | Fixed-weight mix of signals | Not tested: weights are hand-picked | Nothing used |
| natew100/kalshi-btc-15m-bot `914dd6a` | none | modeling.py, features.py | Logistic model retrained daily | Not tested directly; our AI is also a logistic model | Nothing used |
| Astyrix/kalshi `a86d806` | none | README results | Large study of these exact markets | It searched about 400 million BTC 15-minute rules and none survived its final test | Findings only: a strong warning |
| bzplick/Kalshi-BTC-Grokbot `c9679ac` | none | edge_model.py, filters.py, reports | Small logistic model | Published numbers, YES side: 785 bets, -0.83c | Rejected. Its own paper bets on NO lost 11.9% |
| DeweyMarco/simple-kalshi-bot `f01baea` | Apache-2.0 | part of momentum_15.py | Follows the last 15 minutes | Our approximation: 2,263 bets, -2.43c | Rejected |
| legaldusty/krypt-trader-universal `7547e77` | MIT | crypto15m.py | Buys favourites at 95c or more | 1,182 bets, 97% won, -0.16c | Rejected. List of seven coins matches Kalshi's |
| Viprasol-Tech/kalshi-trading-bot `e766747` | MIT | fair_value.py, risk manager | Framework; its fair value is a fixed number you type in | Nothing to test | Rejected: no pricing model |

Bots checked earlier are credited in [THIRD_PARTY.md](../THIRD_PARTY.md).

**Not found:** "Kalshi BTC Momentum Bot" and "Kalshi 15-Minute Trading System" had no owner name or working link.

**Safety scan:** a text search for hidden code, outside uploads and disabled security found only alert webhooks
the owner sets up, and saved-data files that should not be opened from strangers. This is not a full security review.

## Libraries

Only the licence was checked for these, not the code.

| Library | Licence | Decision |
|---|---|---|
| River (learning as it goes) | BSD-3 | Not needed yet: the same kind of learner is about 20 lines in `ai.py` |
| scikit-learn | BSD-3 | Used for one comparison. Trees and a neural net did worse than Kalshi's price, so it isn't installed with the bot |
| LightGBM | not checked | Not tried: scikit-learn's boosted trees, a similar method, did worse |
| HftBacktest | MIT | Worth trying for resting orders. It needs second-by-second order books, which would have to be recorded first |
| Optuna | MIT | Not used: more tuning on the same weeks would make the results less trustworthy |
| ARCH | unclear on GitHub | Not tried yet: volatility forecasting is a fair next experiment |
| MLflow, Hummingbot | Apache-2.0 | Not needed at this size |
| NautilusTrader / Freqtrade | LGPL-3 / GPL-3 | Not used: would mean rebuilding the bot around them |

The remaining libraries and websites on the list have not been looked at.

`other_bots_check.py` holds the exact rules tested, and `heldout_check.py` the unseen-weeks test.
