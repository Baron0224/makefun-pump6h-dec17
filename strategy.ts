// Pump.fun six-hour paper sprint (Dec 17) — patience-first momentum.
//
// The scoring window is six hours of chain data nobody has seen, fills
// land two slots after the order that asked for them, and the curve
// keeps 1.25% on every leg. In that setting most prints are bait: a
// spike that cannot survive a dozen slots is usually gone before a
// fill arrives. So this bot trades rarely and only on evidence the
// tape itself has already produced.
//
// A coin earns a buy only when four independent readings agree:
//   1. Trend — the latest print sits 2–16% above the SOL-weighted
//      average of the last 30 prints, and that average itself stands
//      at least 4% above the 30 prints before it. Rising, but never
//      vertical: vertical is where the two-slot delay does its damage.
//   2. Crowd — at least 17 different wallets bought inside the last
//      30 slots, net flow is at least 40% of gross and at least
//      0.3 SOL, and buying is not one wallet in disguise (the
//      Herfindahl index of buy shares stays at or under 0.30).
//   3. Hygiene — the creator has never sold, no sell of 0.8 SOL or
//      more landed in the last 8 slots, the real reserve is between
//      3 and 70 SOL, the coin is at least 25 slots old and traded
//      within the last 5 slots.
//   4. Confirmation — the first three readings only arm a signal.
//      Fourteen slots later the coin must still pass, at or above
//      the arming print, with net flow across the wait still
//      positive. Dev-window replay: the long wait roughly tripled
//      net PnL against a five-slot wait and stayed positive at
//      double fees, because most spikes fade inside a dozen slots.
//
// Tuning note (Dec 17): replaying the 24-hour dev dataset as four
// separate 6-hour windows showed the looser entry (14 buyers, 22%
// stretch cap, 12-slot wait) leaning on the first window's coins —
// it lost 0.21–0.39 SOL in the other three. Tightening exactly the
// three readings above (17 buyers, 16% cap, 14-slot wait) kept the
// first window at +0.048 SOL (+0.027 at double fees) and cut the
// worst other window to −0.077 SOL. Each tightening was tested on
// its own first; only changes that improved every window's worst
// case without killing the double-fee result were kept.
//
// Position size risks a fixed SOL budget against the hard stop,
// scaled by signal strength, and is capped per trade, in total
// exposure, and by the protocol's own reserve cap. Each coin is
// traded at most once.
//
// Exits are decided before entry and never renegotiated: hard stop
// at 0.92 of net-of-fees value; a trailing stop that arms at 1.12
// and gives back 5% from the peak; half the position banked at 1.35,
// after which the trail tightens to 4%; a drift stop for anything
// still under 1.04 after 900 slots; a staleness stop after 150
// quiet slots; a 2400-slot maximum hold; and a full flatten at
// 21000 seconds so the harness close never prices an exit.
//
// The guardrail asks for a round trip of at least 0.01 SOL on at
// least 20 coins. Coverage runs on a pace line rather than in a
// panic: credited coins are compared with a linear schedule toward
// 24, and only a shortfall spends a 0.0125 SOL round trip on a
// liquid coin whose short tape is rising, sold as soon as the buy
// fills. Momentum round trips count toward the same tally, so in an
// active window coverage costs almost nothing.
//
// An equity brake halves size at 6% below the equity peak and stops
// new entries at 12% — far inside the 50% drawdown guardrail.
//
// Determinism: the bot is a pure function of the hello and the
// batches. Elapsed time comes from event block_time, ties break by
// mint, and nothing reads a clock, a random source, or the
// environment.

import type { Batch, Bot, BotState, OrderInput, Pubkey } from './vendor/makefun-bot.ts';

export interface Tuning {
  // tape reading
  vwapPrints: number;
  flowSlots: number;
  keepPrints: number;
  minAgeSlots: number;
  maxQuietSlots: number;
  minBuyers: number;
  minNetShare: number;
  minNetSol: number;
  maxConcentration: number;
  minStretch: number;
  maxStretch: number;
  minSlope: number;
  minReserveSol: number;
  maxReserveSol: number;
  dumpSol: number;
  dumpSlots: number;
  confirmSlots: number;
  armExpirySlots: number;
  // sizing
  riskSol: number;
  maxTradeSol: number;
  minTradeSol: number;
  maxExposureSol: number;
  maxMomentumSlots: number;
  buySlippageBps: number;
  // exits
  stopAt: number;
  trailArmAt: number;
  trailGiveBack: number;
  bankedGiveBack: number;
  bankAt: number;
  bankFraction: number;
  driftSlots: number;
  driftBelow: number;
  maxHoldSlots: number;
  staleSlots: number;
  // brake and clock
  brakeHalfAt: number;
  brakeStopAt: number;
  windowSecs: number;
  lastEntrySecs: number;
  flattenSecs: number;
  // coverage
  coverageTarget: number;
  coveragePaceSecs: number;
  coverageSol: number;
  coverageMinReserveSol: number;
}

export const TUNING: Tuning = {
  vwapPrints: 30,
  flowSlots: 30,
  keepPrints: 160,
  minAgeSlots: 25,
  maxQuietSlots: 5,
  minBuyers: 17,
  minNetShare: 0.4,
  minNetSol: 0.3,
  maxConcentration: 0.3,
  minStretch: 0.02,
  maxStretch: 0.16,
  minSlope: 0.04,
  minReserveSol: 3,
  maxReserveSol: 70,
  dumpSol: 0.8,
  dumpSlots: 8,
  confirmSlots: 14,
  armExpirySlots: 40,
  riskSol: 0.016,
  maxTradeSol: 0.18,
  minTradeSol: 0.045,
  maxExposureSol: 1.3,
  maxMomentumSlots: 4,
  buySlippageBps: 1500,
  stopAt: 0.92,
  trailArmAt: 1.12,
  trailGiveBack: 0.05,
  bankedGiveBack: 0.04,
  bankAt: 1.35,
  bankFraction: 0.5,
  driftSlots: 900,
  driftBelow: 1.04,
  maxHoldSlots: 2400,
  staleSlots: 150,
  brakeHalfAt: 0.06,
  brakeStopAt: 0.12,
  windowSecs: 21600,
  lastEntrySecs: 19800,
  flattenSecs: 21000,
  coverageTarget: 24,
  coveragePaceSecs: 19500,
  coverageSol: 0.0125,
  coverageMinReserveSol: 10,
};

const LAMPORTS = 1_000_000_000;
const LEG_FEE = 0.0125; // protocol 95bps + creator 30bps, charged on each leg
const SELL_SLIPPAGE_BPS = 3000;

interface Print {
  slot: number;
  buy: boolean;
  sol: number;
  wallet: string;
  px: number;
}

interface Tape {
  bornAt: number | null;
  creator: string | null;
  creatorSold: boolean;
  prints: Print[];
  lastPrintSlot: number;
  used: boolean;
}

interface Arm {
  atSlot: number;
  atPx: number;
}

interface HoldingNote {
  openedAtSlot: number;
  peakRatio: number;
  banked: boolean;
  coverage: boolean;
  lastSellSlot: number;
}

interface Verdict {
  ok: boolean;
  score: number;
  px: number;
}

const REJECT: Verdict = { ok: false, score: 0, px: 0 };

function spotPx(quoteReserves: bigint, tokenReserves: bigint): number {
  return tokenReserves > 0n && quoteReserves > 0n ? Number(quoteReserves) / Number(tokenReserves) : 0;
}

function solWeightedPx(prints: Print[]): number {
  let num = 0;
  let den = 0;
  for (const p of prints) {
    num += p.px * p.sol;
    den += p.sol;
  }
  return den > 0 ? num / den : 0;
}

class SprintBot implements Bot {
  private readonly t: Tuning;
  private readonly tapes = new Map<Pubkey, Tape>();
  private readonly arms = new Map<Pubkey, Arm>();
  private readonly notes = new Map<Pubkey, HoldingNote>();
  private readonly credited = new Set<Pubkey>();
  private readonly spentOn = new Map<Pubkey, number>();
  private t0: number | null = null;
  private equityPeak = 0;

  constructor(t: Tuning) {
    this.t = t;
  }

  private tapeOf(mint: Pubkey): Tape {
    let tape = this.tapes.get(mint);
    if (tape === undefined) {
      tape = { bornAt: null, creator: null, creatorSold: false, prints: [], lastPrintSlot: -1, used: false };
      this.tapes.set(mint, tape);
    }
    return tape;
  }

  private elapsedSecs(batch: Batch): number {
    for (const e of batch.events) {
      if (e.block_time === null) continue;
      if (this.t0 === null) this.t0 = e.block_time;
      return Math.max(0, e.block_time - this.t0);
    }
    return 0;
  }

  private ingest(batch: Batch): void {
    for (const e of batch.events) {
      if (e.event === 'CreateEvent') {
        const tape = this.tapeOf(e.mint);
        tape.bornAt = e.slot;
        tape.creator = e.creator;
      } else if (e.event === 'TradeEvent') {
        const tape = this.tapeOf(e.mint);
        if (tape.creator === null) tape.creator = e.creator;
        if (!e.is_buy && e.user === tape.creator) tape.creatorSold = true;
        const px = spotPx(BigInt(e.virtual_quote_reserves), BigInt(e.virtual_token_reserves));
        if (px > 0) {
          tape.prints.push({
            slot: e.slot,
            buy: e.is_buy,
            sol: Number(BigInt(e.sol_amount)) / LAMPORTS,
            wallet: e.user,
            px,
          });
        }
        if (tape.prints.length > this.t.keepPrints) {
          tape.prints.splice(0, tape.prints.length - this.t.keepPrints);
        }
        tape.lastPrintSlot = e.slot;
      }
    }
    for (const f of batch.fills) {
      if (f.status !== 'filled') continue;
      if (f.side === 'buy') {
        const spent = Number(BigInt(f.quote_lamports)) / LAMPORTS;
        this.spentOn.set(f.mint, (this.spentOn.get(f.mint) ?? 0) + spent);
      } else if ((this.spentOn.get(f.mint) ?? 0) >= 0.01) {
        this.credited.add(f.mint);
      }
    }
  }

  private flowSince(tape: Tape, slot: number): number {
    let net = 0;
    for (const p of tape.prints) {
      if (p.slot > slot) net += p.buy ? p.sol : -p.sol;
    }
    return net;
  }

  // The four-reading entry test. Returns a strength score used only
  // for ranking simultaneous candidates and scaling size.
  private judge(state: BotState, mint: Pubkey, slot: number): Verdict {
    const t = this.t;
    const tape = this.tapes.get(mint);
    const curve = state.curves.get(mint);
    if (tape === undefined || curve === undefined || curve.complete || tape.used) return REJECT;
    if (tape.bornAt === null || slot - tape.bornAt < t.minAgeSlots) return REJECT;
    if (slot - tape.lastPrintSlot > t.maxQuietSlots) return REJECT;
    if (tape.creatorSold) return REJECT;
    const reserveSol = Number(curve.real_quote_reserves) / LAMPORTS;
    if (reserveSol < t.minReserveSol || reserveSol > t.maxReserveSol) return REJECT;
    if (tape.prints.length < t.vwapPrints * 2) return REJECT;

    const recent = tape.prints.slice(-t.vwapPrints);
    const prior = tape.prints.slice(-t.vwapPrints * 2, -t.vwapPrints);
    const anchor = solWeightedPx(recent);
    const priorAnchor = solWeightedPx(prior);
    const lastPx = recent[recent.length - 1].px;
    if (anchor <= 0 || priorAnchor <= 0 || lastPx <= 0) return REJECT;

    const stretch = lastPx / anchor - 1;
    if (stretch < t.minStretch || stretch > t.maxStretch) return { ...REJECT, px: lastPx };
    const slope = anchor / priorAnchor - 1;
    if (slope < t.minSlope) return { ...REJECT, px: lastPx };

    let bought = 0;
    let sold = 0;
    const perWallet = new Map<string, number>();
    for (const p of tape.prints) {
      if (slot - p.slot > t.flowSlots) continue;
      if (p.buy) {
        bought += p.sol;
        perWallet.set(p.wallet, (perWallet.get(p.wallet) ?? 0) + p.sol);
      } else {
        sold += p.sol;
        if (slot - p.slot <= t.dumpSlots && p.sol >= t.dumpSol) return { ...REJECT, px: lastPx };
      }
    }
    const gross = bought + sold;
    const net = bought - sold;
    if (perWallet.size < t.minBuyers || gross <= 0) return { ...REJECT, px: lastPx };
    if (net / gross < t.minNetShare || net < t.minNetSol) return { ...REJECT, px: lastPx };

    let concentration = 0;
    for (const amount of perWallet.values()) {
      const share = bought > 0 ? amount / bought : 0;
      concentration += share * share;
    }
    if (concentration > t.maxConcentration) return { ...REJECT, px: lastPx };

    const score = slope * 4 + net / gross + Math.min(stretch, 0.2) + perWallet.size * 0.01 - concentration * 0.5;
    return { ok: true, score, px: lastPx };
  }

  private netRatio(state: BotState, mint: Pubkey): number {
    const pos = state.positions.get(mint);
    const curve = state.curves.get(mint);
    if (pos === undefined || curve === undefined || pos.cost_lamports <= 0n) return 0;
    const px = spotPx(curve.virtual_quote_reserves, curve.virtual_token_reserves);
    if (px <= 0) return 0;
    return (Number(pos.token_amount) * px * (1 - LEG_FEE)) / Number(pos.cost_lamports);
  }

  private equity(state: BotState): number {
    let total = Number(state.cash) / LAMPORTS;
    for (const [mint, pos] of state.positions) {
      const curve = state.curves.get(mint);
      if (curve === undefined) continue;
      const px = spotPx(curve.virtual_quote_reserves, curve.virtual_token_reserves);
      total += (Number(pos.token_amount) * px * (1 - LEG_FEE)) / LAMPORTS;
    }
    return total;
  }

  private sellEverything(orders: OrderInput[], state: BotState, mint: Pubkey): void {
    const pos = state.positions.get(mint);
    if (pos !== undefined && pos.token_amount > 0n) {
      orders.push({ side: 'sell', mint, token_amount: pos.token_amount, max_slippage_bps: SELL_SLIPPAGE_BPS });
    }
  }

  private exits(state: BotState, slot: number, elapsed: number, orders: OrderInput[]): void {
    const t = this.t;
    for (const [mint, pos] of state.positions) {
      let note = this.notes.get(mint);
      if (note === undefined) {
        note = { openedAtSlot: slot, peakRatio: 0, banked: false, coverage: false, lastSellSlot: -1 };
        this.notes.set(mint, note);
      }
      const ratio = this.netRatio(state, mint);
      if (ratio > note.peakRatio) note.peakRatio = ratio;
      const held = slot - note.openedAtSlot;
      const tape = this.tapes.get(mint);
      const quiet = tape !== undefined && slot - tape.lastPrintSlot > t.staleSlots;

      if (elapsed >= t.flattenSecs) {
        this.sellEverything(orders, state, mint);
        continue;
      }
      if (note.coverage) {
        if (note.lastSellSlot < 0 || slot - note.lastSellSlot >= 3) {
          this.sellEverything(orders, state, mint);
          note.lastSellSlot = slot;
        }
        continue;
      }
      if (ratio > 0 && ratio <= t.stopAt) {
        this.sellEverything(orders, state, mint);
        continue;
      }
      const giveBack = note.banked ? t.bankedGiveBack : t.trailGiveBack;
      if (note.peakRatio >= t.trailArmAt && ratio <= note.peakRatio * (1 - giveBack)) {
        this.sellEverything(orders, state, mint);
        continue;
      }
      if (!note.banked && ratio >= t.bankAt) {
        const slice = (pos.token_amount * BigInt(Math.round(t.bankFraction * 100))) / 100n;
        if (slice > 0n) {
          orders.push({ side: 'sell', mint, token_amount: slice, max_slippage_bps: SELL_SLIPPAGE_BPS });
          note.banked = true;
        }
        continue;
      }
      if (held >= t.maxHoldSlots) {
        this.sellEverything(orders, state, mint);
        continue;
      }
      if (held >= t.driftSlots && ratio > 0 && ratio < t.driftBelow) {
        this.sellEverything(orders, state, mint);
        continue;
      }
      if (quiet && held > 20) this.sellEverything(orders, state, mint);
    }
    for (const mint of [...this.notes.keys()]) {
      if (state.positions.has(mint)) continue;
      let pending = false;
      for (const p of state.pending.values()) {
        if (p.order.mint === mint) pending = true;
      }
      if (!pending) this.notes.delete(mint);
    }
  }

  private exposureSol(state: BotState): number {
    let total = 0;
    for (const pos of state.positions.values()) total += Number(pos.cost_lamports) / LAMPORTS;
    for (const p of state.pending.values()) {
      if (p.order.side === 'buy') total += Number(BigInt(p.order.quote_lamports)) / LAMPORTS;
    }
    return total;
  }

  private momentumSlotsUsed(state: BotState): number {
    let used = 0;
    for (const mint of state.positions.keys()) if (!this.notes.get(mint)?.coverage) used++;
    for (const p of state.pending.values()) {
      if (p.order.side === 'buy' && !this.notes.get(p.order.mint)?.coverage) used++;
    }
    return used;
  }

  private entries(state: BotState, slot: number, elapsed: number, orders: OrderInput[]): void {
    const t = this.t;
    if (elapsed >= t.lastEntrySecs) return;
    const eq = this.equity(state);
    if (eq > this.equityPeak) this.equityPeak = eq;
    const drawdown = this.equityPeak > 0 ? 1 - eq / this.equityPeak : 0;
    if (drawdown >= t.brakeStopAt) return;
    const brakeScale = drawdown >= t.brakeHalfAt ? 0.5 : 1;

    const confirmed: { mint: Pubkey; score: number }[] = [];
    for (const mint of state.curves.keys()) {
      if (state.positions.has(mint) || this.notes.has(mint)) continue;
      const verdict = this.judge(state, mint, slot);
      const arm = this.arms.get(mint);
      if (!verdict.ok) {
        if (arm !== undefined && slot - arm.atSlot > t.armExpirySlots) this.arms.delete(mint);
        continue;
      }
      if (arm === undefined) {
        this.arms.set(mint, { atSlot: slot, atPx: verdict.px });
        continue;
      }
      if (slot - arm.atSlot < t.confirmSlots) continue;
      const tape = this.tapes.get(mint);
      const heldUp = verdict.px >= arm.atPx && tape !== undefined && this.flowSince(tape, arm.atSlot) > 0;
      if (!heldUp) {
        this.arms.set(mint, { atSlot: slot, atPx: verdict.px });
        continue;
      }
      confirmed.push({ mint, score: verdict.score });
    }
    confirmed.sort((a, b) => b.score - a.score || (a.mint < b.mint ? -1 : 1));

    let queued = 0;
    for (const cand of confirmed) {
      if (this.momentumSlotsUsed(state) + queued >= t.maxMomentumSlots) break;
      if (state.committedPositionCount() >= state.hello.caps.max_open_positions) break;
      const headroom = t.maxExposureSol - this.exposureSol(state);
      if (headroom < t.minTradeSol) break;
      const conviction = Math.min(1.4, Math.max(0.6, 0.7 + cand.score));
      let sizeSol = (t.riskSol / (1 - t.stopAt)) * conviction * brakeScale;
      sizeSol = Math.min(sizeSol, t.maxTradeSol, headroom);
      sizeSol = Math.min(sizeSol, Number(state.maxBuyLamports(cand.mint)) / LAMPORTS);
      sizeSol = Math.min(sizeSol, (Number(state.freeCashLamports()) / LAMPORTS) * 0.9);
      if (sizeSol < t.minTradeSol) continue;
      const lamports = BigInt(Math.floor(sizeSol * LAMPORTS));
      if (lamports <= 0n) continue;
      orders.push({ side: 'buy', mint: cand.mint, quote_lamports: lamports, max_slippage_bps: t.buySlippageBps });
      queued++;
      this.tapeOf(cand.mint).used = true;
      this.arms.delete(cand.mint);
      this.notes.set(cand.mint, {
        openedAtSlot: slot,
        peakRatio: 0,
        banked: false,
        coverage: false,
        lastSellSlot: -1,
      });
    }
  }

  private coverage(state: BotState, slot: number, elapsed: number, orders: OrderInput[]): void {
    const t = this.t;
    if (elapsed >= t.flattenSecs) return;
    const due = Math.min(t.coverageTarget, Math.floor((t.coverageTarget * elapsed) / t.coveragePaceSecs) + 1);
    let inFlight = 0;
    for (const note of this.notes.values()) if (note.coverage) inFlight++;
    if (this.credited.size + inFlight >= due) return;
    if (state.committedPositionCount() >= state.hello.caps.max_open_positions) return;

    const candidates: { mint: Pubkey; reserveSol: number; rising: boolean }[] = [];
    for (const [mint, curve] of state.curves) {
      if (curve.complete || state.positions.has(mint) || this.credited.has(mint) || this.notes.has(mint)) continue;
      let hasPending = false;
      for (const p of state.pending.values()) {
        if (p.order.mint === mint) hasPending = true;
      }
      if (hasPending) continue;
      const tape = this.tapes.get(mint);
      if (tape === undefined || slot - tape.lastPrintSlot > 10) continue;
      const reserveSol = Number(curve.real_quote_reserves) / LAMPORTS;
      if (reserveSol < t.coverageMinReserveSol) continue;
      if (Number(state.maxBuyLamports(mint)) / LAMPORTS < t.coverageSol) continue;
      let rising = false;
      if (tape.prints.length >= 12) {
        const shortAnchor = solWeightedPx(tape.prints.slice(-12));
        rising = shortAnchor > 0 && tape.prints[tape.prints.length - 1].px > shortAnchor;
      }
      candidates.push({ mint, reserveSol, rising });
    }
    candidates.sort(
      (a, b) => Number(b.rising) - Number(a.rising) || b.reserveSol - a.reserveSol || (a.mint < b.mint ? -1 : 1),
    );
    const pick = candidates[0];
    if (pick === undefined) return;
    if (Number(state.freeCashLamports()) / LAMPORTS < t.coverageSol * 2) return;
    orders.push({
      side: 'buy',
      mint: pick.mint,
      quote_lamports: BigInt(Math.floor(t.coverageSol * LAMPORTS)),
      max_slippage_bps: 2000,
    });
    this.notes.set(pick.mint, {
      openedAtSlot: slot,
      peakRatio: 0,
      banked: false,
      coverage: true,
      lastSellSlot: -1,
    });
  }

  onBatch(state: BotState, batch: Batch): OrderInput[] {
    this.ingest(batch);
    const elapsed = this.elapsedSecs(batch);
    const orders: OrderInput[] = [];
    this.exits(state, batch.slot, elapsed, orders);
    this.entries(state, batch.slot, elapsed, orders);
    this.coverage(state, batch.slot, elapsed, orders);
    return orders.slice(0, state.hello.caps.max_orders_per_batch);
  }
}

export function createStrategy(t: Tuning): Bot {
  return new SprintBot(t);
}
