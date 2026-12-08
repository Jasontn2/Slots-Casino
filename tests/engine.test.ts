import { describe, expect, it } from 'vitest';
import {
  CELLS,
  COLS,
  MAX_WIN_X,
  PAYTABLE,
  ROWS,
  SYM,
  payTier,
  scatterPay,
  type SymbolId,
} from '../src/config/math';
import { SlotEngine, collapse, findWins, idx, resolveSpin, type CellSource } from '../src/core/engine';
import { Rng, WeightedTable } from '../src/core/rng';
import type { Cell } from '../src/core/types';

const c = (s: SymbolId, m = 0): Cell => ({ s, m });

/**
 * Baut ein Feld, das garantiert keinen Gewinn hat: die 9 regulären Symbole
 * werden zyklisch verteilt (max. 4 pro Symbol), Scatter/Orbs gibt es nicht.
 */
function noWinGrid(): Cell[] {
  const g: Cell[] = [];
  for (let i = 0; i < CELLS; i++) g.push(c((i % 9) as SymbolId));
  return g;
}

/** Quelle, die eine feste Folge liefert und danach "gewinnlose" Füllzellen. */
function seqSource(seq: Cell[]): CellSource {
  let i = 0;
  let filler = 0;
  return () => {
    if (i < seq.length) return seq[i++];
    // Füller rotieren über alle 9 Symbole, damit nie 8 gleiche entstehen
    const cell = c(((filler * 4 + 1) % 9) as SymbolId);
    filler++;
    return cell;
  };
}

describe('RNG', () => {
  it('ist reproduzierbar mit gleichem Seed', () => {
    const a = new Rng(1234);
    const b = new Rng(1234);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });

  it('liefert Werte in [0,1)', () => {
    const r = new Rng(7);
    for (let i = 0; i < 10000; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('gewichtetes Ziehen trifft die Wahrscheinlichkeiten', () => {
    const t = new WeightedTable(['a', 'b', 'c'], [1, 2, 7]);
    const r = new Rng(99);
    const n = 200_000;
    const counts = { a: 0, b: 0, c: 0 };
    for (let i = 0; i < n; i++) counts[t.pick(r) as 'a' | 'b' | 'c']++;
    expect(counts.a / n).toBeCloseTo(0.1, 2);
    expect(counts.b / n).toBeCloseTo(0.2, 2);
    expect(counts.c / n).toBeCloseTo(0.7, 2);
  });

  it('gleicher Seed → identische Runden', () => {
    const a = new SlotEngine(42);
    const b = new SlotEngine(42);
    for (let i = 0; i < 200; i++) expect(a.playRound()).toEqual(b.playRound());
  });
});

describe('Gewinnberechnung', () => {
  it('Stufen 8–9, 10–11, 12+', () => {
    expect(payTier(7)).toBe(-1);
    expect(payTier(8)).toBe(0);
    expect(payTier(9)).toBe(0);
    expect(payTier(10)).toBe(1);
    expect(payTier(11)).toBe(1);
    expect(payTier(12)).toBe(2);
    expect(payTier(30)).toBe(2);
  });

  it('kein Gewinn bei maximal 7 gleichen', () => {
    // Grundbelegung ohne Gold: Symbole 1..8 zyklisch (max. 4 Stück je Symbol)
    const g: Cell[] = Array.from({ length: CELLS }, (_, i) => c(((i % 8) + 1) as SymbolId));
    for (let i = 0; i < 7; i++) g[i * 4] = c(SYM.GOLD);
    expect(g.filter((x) => x.s === SYM.GOLD)).toHaveLength(7);
    expect(findWins(g)).toEqual([]);
  });

  it('8 Gold irgendwo auf dem Feld gewinnen (Scatter Pays)', () => {
    const g = noWinGrid();
    // 8 Gold verstreut, nicht benachbart
    const spots = [0, 7, 11, 13, 17, 22, 26, 29];
    for (const s of spots) g[s] = c(SYM.GOLD);
    // sicherstellen, dass dadurch kein anderes Symbol 8+ erreicht
    const wins = findWins(g);
    expect(wins).toHaveLength(1);
    expect(wins[0].symbol).toBe(SYM.GOLD);
    expect(wins[0].count).toBeGreaterThanOrEqual(8);
    expect(wins[0].positions.sort((a, b) => a - b)).toEqual(
      g.map((x, i) => (x.s === SYM.GOLD ? i : -1)).filter((i) => i >= 0),
    );
  });

  it('richtige Auszahlung je Stufe', () => {
    for (const [n, tier] of [
      [8, 0],
      [10, 1],
      [12, 2],
      [15, 2],
    ] as const) {
      const g: Cell[] = [];
      for (let i = 0; i < CELLS; i++) g.push(c(i < n ? SYM.IRON : (((i % 8) + 0) as SymbolId)));
      // Füllung 0..7 rotierend → max 3 Stück je anderes Symbol
      const w = findWins(g);
      const iron = w.find((x) => x.symbol === SYM.IRON);
      expect(iron?.count).toBe(n);
      expect(iron?.payout).toBe(PAYTABLE[SYM.IRON][tier]);
    }
  });

  it('mehrere Symbole gewinnen gleichzeitig', () => {
    const g: Cell[] = [];
    for (let i = 0; i < CELLS; i++) {
      if (i < 8) g.push(c(SYM.NEON));
      else if (i < 18) g.push(c(SYM.COPPER));
      else g.push(c(((i % 6) + 4 === SYM.COPPER ? SYM.CARBON : (i % 3) + 0) as SymbolId));
    }
    const wins = findWins(g);
    const syms = wins.map((w) => w.symbol).sort();
    expect(syms).toContain(SYM.NEON);
    expect(syms).toContain(SYM.COPPER);
  });

  it('Scatter-Auszahlung 4/5/6+', () => {
    expect(scatterPay(3)).toBe(0);
    expect(scatterPay(4)).toBe(3);
    expect(scatterPay(5)).toBe(5);
    expect(scatterPay(6)).toBe(100);
    expect(scatterPay(7)).toBe(100);
  });
});

describe('Kaskaden', () => {
  it('collapse: Symbole fallen nach unten, oben wird nachgefüllt', () => {
    const g = noWinGrid();
    // Spalte 0: Reihen 0..4 = Symbole 0..4. Entferne Reihe 4 (unten) und Reihe 2.
    const before = [0, 1, 2, 3, 4].map((r) => g[idx(0, r)].s);
    const { moves, spawned } = collapse(g, [idx(0, 4), idx(0, 2)], seqSource([c(SYM.IRON), c(SYM.HYDROGEN)]));
    // verbleibend: Reihen 0,1,3 → wandern nach 2,3,4
    expect(g[idx(0, 4)].s).toBe(before[3]);
    expect(g[idx(0, 3)].s).toBe(before[1]);
    expect(g[idx(0, 2)].s).toBe(before[0]);
    expect(g[idx(0, 1)].s).toBe(SYM.IRON);
    expect(g[idx(0, 0)].s).toBe(SYM.HYDROGEN);
    expect(moves).toEqual([
      { col: 0, from: 3, to: 4 },
      { col: 0, from: 1, to: 3 },
      { col: 0, from: 0, to: 2 },
    ]);
    expect(spawned.map((s) => s.row)).toEqual([1, 0]);
    // andere Spalten unverändert
    for (let col = 1; col < COLS; col++) for (let r = 0; r < ROWS; r++) expect(g[idx(col, r)]).toEqual(noWinGrid()[idx(col, r)]);
  });

  it('Kettenreaktion: Nachfallende Symbole erzeugen einen zweiten Gewinn', () => {
    const g = noWinGrid();
    // 8 Kupfer unten in Spalten 0..3 (Reihen 3,4)
    for (let col = 0; col < 4; col++) {
      g[idx(col, 4)] = c(SYM.COPPER);
      g[idx(col, 3)] = c(SYM.COPPER);
    }
    // Restliche Kupfer aus der Grundbelegung entfernen, damit genau 8 auf dem Feld sind
    for (let i = 0; i < CELLS; i++) {
      const col = Math.floor(i / ROWS);
      const row = i % ROWS;
      if (g[i].s === SYM.COPPER && !(col < 4 && row >= 3)) g[i] = c(SYM.SCATTER);
    }
    // 8 Nachfüller = Gold, danach Füller. Im Feld liegen bereits Golds (4 Stück) → ≥ 8 Gold nach Kaskade
    const refill = seqSource(Array.from({ length: 8 }, () => c(SYM.GOLD)));
    const out = resolveSpin(g, refill, 'base');
    expect(out.steps.length).toBeGreaterThanOrEqual(2);
    expect(out.steps[0].wins[0].symbol).toBe(SYM.COPPER);
    expect(out.steps[1].wins.some((w) => w.symbol === SYM.GOLD)).toBe(true);
    const sum = out.steps.reduce((a, s) => a + s.stepWin, 0);
    expect(out.tumbleWin).toBeCloseTo(sum, 6);
  });

  it('Feld bleibt nach jeder Kaskade vollständig (30 Zellen)', () => {
    const e = new SlotEngine(5);
    for (let i = 0; i < 2000; i++) {
      const o = e.spin('base');
      for (const s of o.steps) {
        expect(s.gridAfter).toHaveLength(CELLS);
        expect(s.spawned.length).toBe(s.removed.length);
        expect(findWins(s.gridAfter).length === 0).toBe(s === o.steps[o.steps.length - 1]);
      }
    }
  });
});

describe('Multiplikatoren (Freispiele)', () => {
  function gridWithWinAndOrbs(orbs: number[]): Cell[] {
    const g = noWinGrid();
    for (let i = 0; i < 8; i++) g[i] = c(SYM.IRON);
    // Basisraster hat bereits einige IRON (Index 8,17,26) → insgesamt 11 → Stufe 10-11
    orbs.forEach((v, k) => (g[29 - k] = c(SYM.ORB, v)));
    return g;
  }

  it('Orbs multiplizieren den Kaskadengewinn, Summenmultiplikator wächst', () => {
    const g = gridWithWinAndOrbs([2, 5]);
    const ironCount = g.filter((x) => x.s === SYM.IRON).length;
    const base = PAYTABLE[SYM.IRON][payTier(ironCount) as 0 | 1 | 2];
    const out = resolveSpin(g, seqSource([]), 'free', 3);
    expect(out.orbSum).toBe(7);
    expect(out.multiplierApplied).toBe(true);
    expect(out.multiplierAfter).toBe(10);
    expect(out.spinWin).toBeCloseTo(base * 10, 6);
  });

  it('ohne Gewinn bleiben Orbs wirkungslos', () => {
    const g = noWinGrid();
    g[0] = c(SYM.ORB, 50);
    const out = resolveSpin(g, seqSource([]), 'free', 4);
    expect(out.spinWin).toBe(0);
    expect(out.multiplierApplied).toBe(false);
    expect(out.multiplierAfter).toBe(4);
  });

  it('Gewinn ohne Orb wird nicht multipliziert', () => {
    const g = gridWithWinAndOrbs([]);
    const out = resolveSpin(g, seqSource([]), 'free', 20);
    expect(out.multiplierApplied).toBe(false);
    expect(out.spinWin).toBe(out.tumbleWin);
  });

  it('im Basisspiel wirken keine Multiplikatoren', () => {
    const g = gridWithWinAndOrbs([10]);
    const out = resolveSpin(g, seqSource([]), 'base');
    expect(out.multiplierApplied).toBe(false);
  });
});

describe('Freispiel-Trigger', () => {
  function gridWithScatters(n: number): Cell[] {
    const g = noWinGrid();
    for (let k = 0; k < n; k++) g[k * 5 + 2] = c(SYM.SCATTER);
    return g;
  }

  it('3 Scatter im Basisspiel: keine Freispiele', () => {
    const o = resolveSpin(gridWithScatters(3), seqSource([]), 'base');
    expect(o.freeSpinsAwarded).toBe(0);
    expect(o.scatterWin).toBe(0);
  });

  it('4 Scatter → 10 Freispiele + 3x', () => {
    const o = resolveSpin(gridWithScatters(4), seqSource([]), 'base');
    expect(o.freeSpinsAwarded).toBe(10);
    expect(o.scatterWin).toBe(3);
  });

  it('6 Scatter → 100x', () => {
    const o = resolveSpin(gridWithScatters(6), seqSource([]), 'base');
    expect(o.scatterWin).toBe(100);
  });

  it('Retrigger: 3 Scatter in den Freispielen → +5', () => {
    const o = resolveSpin(gridWithScatters(3), seqSource([]), 'free');
    expect(o.freeSpinsAwarded).toBe(5);
  });

  it('Freispielrunde: Anzahl gespielter Spins = 10 + 5 × Retrigger', () => {
    const e = new SlotEngine(2024);
    let checked = 0;
    for (let i = 0; i < 20 && checked < 20; i++) {
      const r = e.buyBonus();
      const fs = r.freeSpins!;
      if (r.capped) continue;
      expect(fs.spins.length).toBe(10 + 5 * fs.retriggers);
      const sum = fs.spins.reduce((a, s) => a + s.paid, 0);
      expect(fs.totalWin).toBeCloseTo(sum, 4);
      // Summenmultiplikator wächst monoton
      let last = 0;
      for (const s of fs.spins) {
        expect(s.outcome.multiplierBefore).toBe(last);
        expect(s.outcome.multiplierAfter).toBeGreaterThanOrEqual(last);
        last = s.outcome.multiplierAfter;
      }
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('Bonus-Kauf liefert immer eine Freispielrunde', () => {
    const e = new SlotEngine(77);
    for (let i = 0; i < 10; i++) {
      const r = e.buyBonus();
      expect(r.base.scatterCount).toBeGreaterThanOrEqual(4);
      expect(r.freeSpins).not.toBeNull();
    }
  });

  it('Max-Win-Deckel wird nie überschritten', () => {
    const e = new SlotEngine(1);
    for (let i = 0; i < 300; i++) {
      const r = e.buyBonus();
      expect(r.totalWin).toBeLessThanOrEqual(MAX_WIN_X);
    }
  });
});
