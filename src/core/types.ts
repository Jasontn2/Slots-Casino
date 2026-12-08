import type { SymbolId } from '../config/math';

/** Eine Zelle des Feldes. `m` ist nur bei Katalysator-Orbs > 0 (Multiplikatorwert). */
export interface Cell {
  s: SymbolId;
  m: number;
}

export type SpinMode = 'base' | 'free';

/** Ein Gewinn eines Symbols innerhalb eines Tumble-Schritts. */
export interface WinGroup {
  symbol: SymbolId;
  count: number;
  /** Feld-Indizes (col * ROWS + row) */
  positions: number[];
  /** Auszahlung in x Einsatz */
  payout: number;
}

export interface Move {
  col: number;
  from: number;
  to: number;
}

export interface Spawn {
  col: number;
  row: number;
  cell: Cell;
}

/** Ein Tumble-Schritt: Gewinne auf dem aktuellen Feld → Entfernen → Nachrutschen → Nachfüllen. */
export interface TumbleStep {
  wins: WinGroup[];
  stepWin: number;
  removed: number[];
  moves: Move[];
  spawned: Spawn[];
  /** Feld NACH dem Nachfüllen */
  gridAfter: Cell[];
}

export interface OrbHit {
  index: number;
  value: number;
}

/** Komplettes, vorab berechnetes Ergebnis eines einzelnen Spins inklusive aller Kaskaden. */
export interface SpinOutcome {
  mode: SpinMode;
  initialGrid: Cell[];
  steps: TumbleStep[];
  /** Summe aller Kaskadengewinne ohne Multiplikator */
  tumbleWin: number;
  scatterCount: number;
  scatterPositions: number[];
  scatterWin: number;
  /** Orbs auf dem Endfeld */
  orbs: OrbHit[];
  orbSum: number;
  multiplierBefore: number;
  multiplierAfter: number;
  /** true, wenn der (Summen-)Multiplikator auf den Kaskadengewinn angewendet wurde */
  multiplierApplied: boolean;
  /** Gesamtgewinn des Spins (Kaskaden × ggf. Multiplikator + Scatter), x Einsatz, vor Max-Win-Deckel */
  spinWin: number;
  /** Anzahl neu gewonnener Freispiele durch diesen Spin */
  freeSpinsAwarded: number;
}

export interface FreeSpinEntry {
  /** 1-basiert */
  number: number;
  /** Gesamtzahl der Freispiele, wie sie NACH diesem Spin feststeht */
  totalAfter: number;
  outcome: SpinOutcome;
  /** tatsächlich gutgeschriebener Gewinn (ggf. durch Max-Win gekappt) */
  paid: number;
  /** aufaddierter Bonusgewinn inkl. dieses Spins */
  cumulative: number;
}

export interface FreeSpinRound {
  initialAwarded: number;
  spins: FreeSpinEntry[];
  totalWin: number;
  finalMultiplier: number;
  retriggers: number;
}

export interface RoundResult {
  kind: 'spin' | 'buy';
  base: SpinOutcome;
  /** tatsächlich gutgeschriebener Gewinn des Basis-Spins */
  basePaid: number;
  freeSpins: FreeSpinRound | null;
  /** Gesamtgewinn der Runde (x Einsatz), gedeckelt auf MAX_WIN_X */
  totalWin: number;
  capped: boolean;
  /** Anzahl Basis-Spins, die beim Bonus-Kauf bis zum Auslöser gezogen wurden (nur Statistik) */
  buyAttempts?: number;
}
