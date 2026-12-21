# Test plan, written before seeing any result

- **Rule tested:** the `hold` strategy with its default settings. The settings come from a published bot
  whose last change was 2026-11-22.
- **Test period:** windows closing 2026-11-23 to 2026-12-20 (UTC). 2026-10-30 to 2026-11-22 is shown for
  context only, because the published settings may have been fitted to it.
- **Already seen:** one day, 2026-12-20, was run to check the download worked. Its rule table was only partly
  printed: the "model + momentum" lines were cut off. No setting was changed because of it.
- **Pass:** net profit per contract is above zero across its whole 95% range in the test period, and the
  average is still above zero when paying 1c more per contract.
- **Fail:** the average is at or below zero.
- **Unclear:** anything else. Then the answer is more paper trading, not live trading.
- **No tuning** on the test period. If a setting changes, it needs new data from after 2026-12-21.

## Change on 2026-12-21, still before any test-period result

Checking windows before 2026-11-23 turned up two faults, now fixed:

- The feed was read one second late. Shifted by one second it matches all 1,805 settlement prices checked.
- One-second blips in the recovered price made predictions worse. The price is now the median of the last
  three seconds, chosen on the older days only (log loss 0.3125 before, 0.3080 after).

The entry rules are unchanged. The fixed version is the one judged. The run already downloading data uses
the old code, so its result is reported as well.

## Added on 2026-12-21, before running the fixed code or the learning strategy on the test period

The old code's test-period result had been seen at this point: +1.21c per contract, range -1.61 to +4.04.

The `learn` strategy (the live paper bot's default) is also replayed once over the test period, starting from
the older days' experience and learning as it goes. Each window gets one slot (early, mid or late), always the
one with the fewest bets so far. Its settings are those in the code at this commit. It is a second look at the
same weeks, so it can support or weaken the main result but not replace it.
