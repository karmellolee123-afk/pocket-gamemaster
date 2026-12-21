# Where the ideas and code came from

**Adapted code.** The Kalshi history loader in `backtest.py` follows `replay.js` from
[coloshword/kalshi-15m-backtest](https://github.com/coloshword/kalshi-15m-backtest), under this licence:

```
MIT License

Copyright (c) 2026 Windmill (windmill.markets)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**Ideas only, no code copied.**

- [prajwolp2/kalshi-bot](https://github.com/prajwolp2/kalshi-bot): the default strategy (fair value plus
  momentum, 4-second confirmation, hold to settlement) and its settings. The repo has no licence, so its
  code can't be reused. This version was written from the description in its README.
- [DerinTW/kxbtc15-ev-model](https://github.com/DerinTW/kxbtc15-ev-model) (MIT): the settlement-average maths and
  the idea of checking the index against published settlements.
- [Razzleberryss/AstroTick](https://github.com/Razzleberryss/AstroTick) (Apache-2.0): checking the balance on
  the exchange shard where crypto trades, and the existence of the `/live_data/events` index feed.
- [tarheelfanjr-ux/kalshi-bot](https://github.com/tarheelfanjr-ux/kalshi-bot): the test results that ruled
  out resting orders and plain momentum as the default.
