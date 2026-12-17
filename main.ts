// Dec 17 pump.fun 6H paper sprint — entry point.
//
// The grader runs `node /bot/main.ts`. The harness sends one hello
// line, then one batch per slot (chain events, marks, fills); every
// batch gets exactly one reply line of orders, and fills land two
// slots later. vendor/makefun-bot.ts is the kit SDK copied verbatim:
// it keeps BotState current, calls onBatch per batch, validates the
// orders, and writes the reply. All trading judgement lives in
// strategy.ts; this file only wires it up and refuses to start on a
// tuning that would break the competition's hard edges.
//
// The bot is executed twice and the two action logs must match byte
// for byte, so nothing here reads a clock, the environment, or a
// random source: slots and block_time arrive inside the batches.

import { runBot } from './vendor/makefun-bot.ts';
import { createStrategy, TUNING } from './strategy.ts';

// Startup self-check against the competition's fixed limits: at
// most five open positions (one slot always stays free for coverage
// round trips), a 50% drawdown guardrail the brake must trip far
// inside, a 0.01 SOL minimum round-trip size, at least 20 coins of
// coverage, and a flatten that begins before the six-hour window
// closes. Failing loudly at hello beats silently forfeiting the
// paid places.
const t = { ...TUNING };
const checks: [boolean, string][] = [
  [t.maxMomentumSlots <= 4, 'momentum positions would starve the coverage trips'],
  [t.maxExposureSol <= 2.5, 'exposure leaves too little drawdown headroom'],
  [t.coverageSol >= 0.011, 'coverage size sits under the 0.01 SOL round-trip floor'],
  [t.coverageTarget >= 21, 'coverage target must clear 20 coins with margin'],
  [t.flattenSecs < t.windowSecs, 'flatten must start inside the window'],
  [t.lastEntrySecs < t.flattenSecs, 'entries must stop before the flatten'],
  [t.stopAt > 0.8 && t.stopAt < 1, 'stop sits outside the sane net-of-fees band'],
  [t.maxStretch <= 0.4, 'stretch cap too loose for a forward window'],
  [t.maxConcentration <= 0.3, 'buyer concentration cap too loose'],
  [t.bankedGiveBack <= t.trailGiveBack, 'the trail must not loosen after banking'],
  [t.confirmSlots >= 5, 'confirmation wait too short to filter spikes'],
  [t.brakeStopAt < 0.5, 'the brake must stop entries far inside the 50% guardrail'],
];
for (const [holds, complaint] of checks) {
  if (!holds) throw new Error(`startup check: ${complaint}`);
}

await runBot(createStrategy(t));
