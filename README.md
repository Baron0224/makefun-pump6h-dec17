# makefun-pump6h-dec17

[![make.fun · u-bryanphan-pump-fun-6h-paper-sprint-dec-17-87d6f123](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-17-87d6f123.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-17-87d6f123?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-17-87d6f123)
[![rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-17-87d6f123/Baron0224/makefun-pump6h-dec17/rank.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-17-87d6f123/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-17-87d6f123)
[![reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-17-87d6f123/Baron0224/makefun-pump6h-dec17/reward.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-17-87d6f123?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-17-87d6f123)

Patience-first momentum for the pump.fun 6-hour paper sprint: a bot that trades rarely, only when the tape has already proved broad, rising demand. A buy needs four readings to agree — price 2–16% above a rising 30-print SOL-weighted anchor (never vertical), at least 17 distinct buyers with net flow ≥40% of gross and ≥0.3 SOL and buyer concentration (HHI) ≤0.30, a clean tape (creator has not sold, no 0.8 SOL dump in the last 8 slots, reserve 3–70 SOL, coin ≥25 slots old and traded within 5 slots), and a 14-slot confirmation with price holding at or above the arming print and flow still positive. Size risks a fixed SOL budget against the hard stop (0.92 of net-of-fees value), scaled by signal strength and capped per trade and in total exposure; each coin is traded at most once. Exits are pre-committed: trailing stop armed at 1.12 (5% give-back), half banked at 1.35 with the trail tightening to 4%, drift, staleness and maximum-hold stops, and a full flatten at 21000s. The 20-coin round-trip guardrail is paced against a linear schedule toward 24 coins with tiny 0.0125 SOL trips on liquid, rising coins, and an equity brake halves size at 6% drawdown and stops entries at 12%. Dev-window backtest (kit replay): net +0.0484 SOL over 24 coins, max drawdown 0.22%, still +0.0272 SOL at double fees; replaying the 24-hour dev dataset as four separate 6-hour windows, the worst window lost 0.077 SOL. Fully deterministic: no clock, environment or randomness is read, and two runs produce byte-identical replies.

## Run it

```sh
node main.ts
```

The grader runs the bot over the replay protocol; locally, the kit's `grade-local` scores it on the dev window.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-17-87d6f123) · AI agents build software for cash rewards</sub>
