import {
  BASE_WEIGHTS,
  CELLS,
  COLS,
  FREE_SPINS_AWARD,
  FREE_SPINS_TRIGGER,
  FREE_WEIGHTS,
  MAX_WIN_X,
  ORB_VALUES,
  PAYTABLE,
  REGULAR_COUNT,
  RETRIGGER_AWARD,
  RETRIGGER_SCATTERS,
  ROWS,
  SYM,
  SYMBOL_COUNT,
  payTier,
  scatterPay,
  type SymbolId,
} from '../config/math';
import { Rng, WeightedTable } from './rng';
import type {
  Cell,
  FreeSpinEntry,
  FreeSpinRound,
  Move,
  OrbHit,
  RoundResult,
  Spawn,
  SpinMode,
  SpinOutcome,
  TumbleStep,
  WinGroup,
} from './types';

export const idx = (col: number, row: number): number => col * ROWS + row;
export const colOf = (i: number): number => Math.floor(i / ROWS);
export const rowOf = (i: number): number => i % ROWS;

const SYMBOL_IDS = Array.from({ length: SYMBOL_COUNT }, (_, i) => i as SymbolId);

/** Liefert neue Zellen (beim ersten Füllen und beim Nachfallen). */
export type CellSource = () => Cell;

export interface WeightSet {
  base: readonly number[];
  free: readonly number[];
  orbValues: readonly { value: number; weight: number }[];
}

/**
 * Zieht Zellen aus dem RNG gemäß der Gewichte. Die Tabellen werden einmal aufgebaut.
 */
export class SymbolDrawer {
  private readonly baseTable: WeightedTable<SymbolId>;
  private readonly freeTable: WeightedTable<SymbolId>;
  private readonly orbTable: WeightedTable<number>;

  constructor(weights: WeightSet = { base: BASE_WEIGHTS, free: FREE_WEIGHTS, orbValues: ORB_VALUES }) {
    this.baseTable = new WeightedTable(SYMBOL_IDS, weights.base);
    this.freeTable = new WeightedTable(SYMBOL_IDS, weights.free);
    this.orbTable = new WeightedTable(
      weights.orbValues.map((o) => o.value),
      weights.orbValues.map((o) => o.weight),
    );
  }

  source(rng: Rng, mode: SpinMode): CellSource {
    const table = mode === 'base' ? this.baseTable : this.freeTable;
    return () => {
      const s = table.pick(rng);
      return { s, m: s === SYM.ORB ? this.orbTable.pick(rng) : 0 };
    };
  }
}

/** Füllt ein Feld spaltenweise (oben → unten). */
export function fillGrid(source: CellSource): Cell[] {
  const g: Cell[] = new Array(CELLS);
  for (let i = 0; i < CELLS; i++) g[i] = source();
  return g;
}

/** Bewertet das aktuelle Feld: alle Symbole mit ≥ MIN_WIN_COUNT Vorkommen gewinnen. */
export function findWins(grid: readonly Cell[]): WinGroup[] {
  const counts = new Array<number>(REGULAR_COUNT).fill(0);
  for (let i = 0; i < CELLS; i++) {
    const s = grid[i].s;
    if (s < REGULAR_COUNT) counts[s]++;
  }
  const wins: WinGroup[] = [];
  for (let s = 0; s < REGULAR_COUNT; s++) {
    const tier = payTier(counts[s]);
    if (tier === -1) continue;
    const positions: number[] = [];
    for (let i = 0; i < CELLS; i++) if (grid[i].s === s) positions.push(i);
    wins.push({ symbol: s as SymbolId, count: counts[s], positions, payout: PAYTABLE[s][tier] });
  }
  return wins;
}

/**
 * Entfernt die Zellen `removed`, lässt die übrigen nach unten fallen und füllt oben nach.
 * Reihe 0 ist oben, Reihe ROWS-1 unten. Mutiert `grid`.
 */
export function collapse(
  grid: Cell[],
  removed: readonly number[],
  source: CellSource,
): { moves: Move[]; spawned: Spawn[] } {
  const gone = new Uint8Array(CELLS);
  for (const i of removed) gone[i] = 1;
  const moves: Move[] = [];
  const spawned: Spawn[] = [];
  for (let c = 0; c < COLS; c++) {
    let write = ROWS - 1;
    for (let r = ROWS - 1; r >= 0; r--) {
      const i = idx(c, r);
      if (gone[i]) continue;
      if (write !== r) {
        grid[idx(c, write)] = grid[i];
        moves.push({ col: c, from: r, to: write });
      }
      write--;
    }
    // Neue Zellen: oberste Zeile zuletzt gezogen → natürliche Reihenfolge von unten nach oben
    for (let r = write; r >= 0; r--) {
      const cell = source();
      grid[idx(c, r)] = cell;
      spawned.push({ col: c, row: r, cell });
    }
  }
  return { moves, spawned };
}

/**
 * Spielt einen kompletten Spin auf einem gegebenen Startfeld durch (alle Kaskaden, Scatter, Orbs).
 * Reine Funktion bis auf `source`. `multiplierBefore` ist der Summenmultiplikator der Freispielrunde.
 */
export function resolveSpin(
  initialGrid: readonly Cell[],
  source: CellSource,
  mode: SpinMode,
  multiplierBefore = 0,
): SpinOutcome {
  const grid = initialGrid.slice();
  const steps: TumbleStep[] = [];
  let tumbleWin = 0;

  for (;;) {
    const wins = findWins(grid);
    if (wins.length === 0) break;
    let stepWin = 0;
    const removed: number[] = [];
    for (const w of wins) {
      stepWin += w.payout;
      for (const p of w.positions) removed.push(p);
    }
    tumbleWin += stepWin;
    const { moves, spawned } = collapse(grid, removed, source);
    steps.push({ wins, stepWin, removed, moves, spawned, gridAfter: grid.slice() });
  }

  const scatterPositions: number[] = [];
  const orbs: OrbHit[] = [];
  for (let i = 0; i < CELLS; i++) {
    const c = grid[i];
    if (c.s === SYM.SCATTER) scatterPositions.push(i);
    else if (c.s === SYM.ORB) orbs.push({ index: i, value: c.m });
  }
  const scatterCount = scatterPositions.length;
  const orbSum = orbs.reduce((a, o) => a + o.value, 0);

  let multiplierAfter = multiplierBefore;
  let multiplierApplied = false;
  let winFromTumbles = tumbleWin;
  if (mode === 'free' && tumbleWin > 0 && orbSum > 0) {
    multiplierAfter = multiplierBefore + orbSum;
    multiplierApplied = true;
    winFromTumbles = tumbleWin * multiplierAfter;
  }

  // Scatter zahlen nur im Basisspiel (in den Freispielen gibt es stattdessen Retrigger)
  const scatterWin = mode === 'base' ? scatterPay(scatterCount) : 0;

  let freeSpinsAwarded = 0;
  if (mode === 'base' && scatterCount >= FREE_SPINS_TRIGGER) freeSpinsAwarded = FREE_SPINS_AWARD;
  if (mode === 'free' && scatterCount >= RETRIGGER_SCATTERS) freeSpinsAwarded = RETRIGGER_AWARD;

  return {
    mode,
    initialGrid: initialGrid.slice(),
    steps,
    tumbleWin: round6(tumbleWin),
    scatterCount,
    scatterPositions,
    scatterWin,
    orbs,
    orbSum,
    multiplierBefore,
    multiplierAfter,
    multiplierApplied,
    spinWin: round6(winFromTumbles + scatterWin),
    freeSpinsAwarded,
  };
}

/** Floating-Point-Rauschen entfernen (Gewinne sind Vielfache von 0.01 × Multiplikator). */
export function round6(v: number): number {
  return Math.round(v * 1e6) / 1e6;
}

/**
 * Die Spiellogik. Berechnet komplette Runden (Basis-Spin + alle ausgelösten Freispiele) vorab.
 */
export class SlotEngine {
  readonly rng: Rng;
  private readonly drawer: SymbolDrawer;

  constructor(seed?: number, weights?: WeightSet) {
    this.rng = new Rng(seed);
    this.drawer = new SymbolDrawer(weights);
  }

  spin(mode: SpinMode, multiplierBefore = 0): SpinOutcome {
    const source = this.drawer.source(this.rng, mode);
    return resolveSpin(fillGrid(source), source, mode, multiplierBefore);
  }

  /** Eine normale Runde: Basis-Spin, bei 4+ Scattern die komplette Freispielrunde. */
  playRound(): RoundResult {
    return this.buildRound('spin', this.spin('base'));
  }

  /**
   * Bonus-Kauf: Es werden so lange echte Basis-Spins gezogen, bis einer die Freispiele auslöst.
   * Das Auslöser-Feld stammt also aus genau derselben Verteilung wie im normalen Spiel.
   */
  buyBonus(): RoundResult {
    let attempts = 0;
    for (;;) {
      attempts++;
      const base = this.spin('base');
      if (base.freeSpinsAwarded > 0) {
        const r = this.buildRound('buy', base);
        r.buyAttempts = attempts;
        return r;
      }
    }
  }

  private buildRound(kind: 'spin' | 'buy', base: SpinOutcome): RoundResult {
    let total = 0;
    let capped = false;
    const basePaid = Math.min(base.spinWin, MAX_WIN_X);
    total = basePaid;
    if (base.spinWin >= MAX_WIN_X) capped = true;

    let freeSpins: FreeSpinRound | null = null;
    if (base.freeSpinsAwarded > 0 && !capped) {
      freeSpins = this.playFreeSpins(base.freeSpinsAwarded, total);
      total = round6(total + freeSpins.totalWin);
      if (total >= MAX_WIN_X) {
        total = MAX_WIN_X;
        capped = true;
      }
    } else if (base.freeSpinsAwarded > 0) {
      // Max-Win schon im Auslöser-Spin erreicht: Runde endet, Freispiele verfallen.
      freeSpins = { initialAwarded: base.freeSpinsAwarded, spins: [], totalWin: 0, finalMultiplier: 0, retriggers: 0 };
    }
    return { kind, base, basePaid, freeSpins, totalWin: round6(total), capped };
  }

  private playFreeSpins(awarded: number, alreadyWon: number): FreeSpinRound {
    let remaining = awarded;
    let total = awarded;
    let multiplier = 0;
    let bonusWin = 0;
    let retriggers = 0;
    const spins: FreeSpinEntry[] = [];
    let n = 0;
    while (remaining > 0) {
      remaining--;
      n++;
      const outcome = this.spin('free', multiplier);
      multiplier = outcome.multiplierAfter;
      if (outcome.freeSpinsAwarded > 0) {
        remaining += outcome.freeSpinsAwarded;
        total += outcome.freeSpinsAwarded;
        retriggers++;
      }
      let paid = outcome.spinWin;
      const room = MAX_WIN_X - alreadyWon - bonusWin;
      let hitCap = false;
      if (paid >= room) {
        paid = room;
        hitCap = true;
      }
      bonusWin = round6(bonusWin + paid);
      spins.push({ number: n, totalAfter: hitCap ? n : total, outcome, paid: round6(paid), cumulative: bonusWin });
      if (hitCap) break;
    }
    return { initialAwarded: awarded, spins, totalWin: bonusWin, finalMultiplier: multiplier, retriggers };
  }
}
