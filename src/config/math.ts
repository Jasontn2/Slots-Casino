/**
 * ELEMENTAL RUSH – alle mathematischen Parameter an einem Ort.
 *
 * Gewinne werden intern IMMER als Vielfaches des Einsatzes (x) gerechnet.
 * Erst die UI multipliziert mit dem gewählten Einsatz.
 */

export const COLS = 6;
export const ROWS = 5;
export const CELLS = COLS * ROWS;

/** Symbol-IDs. 0–8 reguläre Symbole (hoch → niedrig), 9 Scatter, 10 Multiplikator-Orb. */
export const SYM = {
  GOLD: 0,
  URANIUM: 1,
  CARBON: 2,
  NEON: 3,
  OXYGEN: 4,
  COPPER: 5,
  MERCURY: 6,
  HYDROGEN: 7,
  IRON: 8,
  SCATTER: 9,
  ORB: 10,
} as const;

export type SymbolId = (typeof SYM)[keyof typeof SYM];
export const REGULAR_COUNT = 9;
export const SYMBOL_COUNT = 11;

/** Mindestanzahl gleicher Symbole irgendwo auf dem Feld für einen Gewinn. */
export const MIN_WIN_COUNT = 8;

/**
 * Auszahlungstabelle (x Einsatz) je Symbol für [8–9, 10–11, 12+] Symbole.
 */
export const PAYTABLE: readonly (readonly [number, number, number])[] = [
  /* GOLD     */ [20, 50, 100],
  /* URANIUM  */ [6, 20, 50],
  /* CARBON   */ [5, 12, 30],
  /* NEON     */ [3.5, 7, 25],
  /* OXYGEN   */ [2.8, 5, 20],
  /* COPPER   */ [2.2, 3.5, 16],
  /* MERCURY  */ [1.5, 3, 12],
  /* HYDROGEN */ [1.1, 2.2, 8],
  /* IRON     */ [0.7, 1.6, 5],
];

export function payTier(count: number): 0 | 1 | 2 | -1 {
  if (count >= 12) return 2;
  if (count >= 10) return 1;
  if (count >= MIN_WIN_COUNT) return 0;
  return -1;
}

/** Scatter-Auszahlung (x Einsatz) nach Anzahl Scatter auf dem Endfeld. 6+ zahlt den Höchstwert. */
export function scatterPay(count: number): number {
  if (count >= 6) return 100;
  if (count === 5) return 5;
  if (count === 4) return 3;
  return 0;
}

export const FREE_SPINS_TRIGGER = 4;
export const FREE_SPINS_AWARD = 10;
export const RETRIGGER_SCATTERS = 3;
export const RETRIGGER_AWARD = 5;

/**
 * Symbolgewichte im Basisspiel (Index = SymbolId). Jede Zelle wird unabhängig gezogen,
 * auch beim Nachfallen. ORB = 0: im Basisspiel gibt es keine Multiplikatoren.
 */
export const BASE_WEIGHTS: readonly number[] = [
  /* GOLD     */ 42,
  /* URANIUM  */ 52,
  /* CARBON   */ 62,
  /* NEON     */ 74,
  /* OXYGEN   */ 92,
  /* COPPER   */ 104,
  /* MERCURY  */ 118,
  /* HYDROGEN */ 130,
  /* IRON     */ 145,
  /* SCATTER  */ 14.3,
  /* ORB      */ 0,
];

/** Symbolgewichte in den Freispielen (mit Katalysator-Orbs). */
export const FREE_WEIGHTS: readonly number[] = [
  /* GOLD     */ 42,
  /* URANIUM  */ 52,
  /* CARBON   */ 62,
  /* NEON     */ 74,
  /* OXYGEN   */ 92,
  /* COPPER   */ 104,
  /* MERCURY  */ 118,
  /* HYDROGEN */ 130,
  /* IRON     */ 145,
  /* SCATTER  */ 13,
  /* ORB      */ 27,
];

/** Wert-Verteilung der Katalysator-Orbs. */
export const ORB_VALUES: readonly { value: number; weight: number }[] = [
  { value: 2, weight: 300 },
  { value: 3, weight: 250 },
  { value: 5, weight: 200 },
  { value: 10, weight: 120 },
  { value: 25, weight: 40 },
  { value: 50, weight: 12 },
  { value: 100, weight: 4 },
];

/** Gewinn-Obergrenze pro Runde (Basis-Spin + alle zugehörigen Freispiele), x Einsatz. */
export const MAX_WIN_X = 5000;

export const BONUS_BUY_COST_X = 100;

export const BET_LEVELS: readonly number[] = [
  0.2, 0.4, 0.6, 0.8, 1, 1.5, 2, 3, 4, 5, 7.5, 10, 15, 20, 25, 50, 75, 100,
];
export const DEFAULT_BET_INDEX = 4;
export const START_BALANCE = 10_000;
export const DAILY_BONUS = 2_500;

/** Big-Win-Schwellen (x Einsatz). */
export const BIG_WIN_TIERS = [
  { name: 'BIG WIN', min: 10 },
  { name: 'MEGA WIN', min: 25 },
  { name: 'EPIC WIN', min: 50 },
  { name: 'ELEMENTAL WIN', min: 100 },
] as const;

/** Nominaler RTP laut Simulation (wird im Info-Screen angezeigt, siehe README). */
export const DISPLAY_RTP = 96.0;
