/**
 * Seeded PRNG (mulberry32). Schnell, 32-bit Zustand, gut genug für Spielgeld-Simulationen
 * und vollständig reproduzierbar: gleicher Seed → gleiche Ergebnisfolge.
 */
export class Rng {
  private state: number;

  constructor(seed: number = Rng.randomSeed()) {
    this.state = seed >>> 0;
  }

  static randomSeed(): number {
    if (typeof crypto !== 'undefined' && 'getRandomValues' in crypto) {
      const a = new Uint32Array(1);
      crypto.getRandomValues(a);
      return a[0];
    }
    return (Math.random() * 0x100000000) >>> 0;
  }

  getState(): number {
    return this.state;
  }

  setState(s: number): void {
    this.state = s >>> 0;
  }

  /** Gleichverteilte Zahl in [0, 1). */
  next(): number {
    let t = (this.state = (this.state + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Ganzzahl in [0, n). */
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
}

/** Vorberechnete kumulative Gewichtstabelle für schnelles gewichtetes Ziehen. */
export class WeightedTable<T> {
  readonly items: readonly T[];
  private readonly cumulative: Float64Array;
  readonly total: number;

  constructor(items: readonly T[], weights: readonly number[]) {
    if (items.length !== weights.length) throw new Error('items/weights length mismatch');
    this.items = items;
    this.cumulative = new Float64Array(weights.length);
    let acc = 0;
    for (let i = 0; i < weights.length; i++) {
      if (weights[i] < 0) throw new Error('negative weight');
      acc += weights[i];
      this.cumulative[i] = acc;
    }
    if (acc <= 0) throw new Error('total weight must be > 0');
    this.total = acc;
  }

  pickIndex(rng: Rng): number {
    const r = rng.next() * this.total;
    const c = this.cumulative;
    for (let i = 0; i < c.length; i++) if (r < c[i]) return i;
    return c.length - 1;
  }

  pick(rng: Rng): T {
    return this.items[this.pickIndex(rng)];
  }

  probability(index: number): number {
    const prev = index === 0 ? 0 : this.cumulative[index - 1];
    return (this.cumulative[index] - prev) / this.total;
  }
}
