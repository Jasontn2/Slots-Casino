import { gsap } from 'gsap';
import { Container, Graphics } from 'pixi.js';
import { CELLS, COLS, ROWS, SYM, type SymbolId } from '../config/math';
import { SYMBOL_VISUALS } from '../config/symbols';
import { colOf, idx, rowOf } from '../core/engine';
import type { Cell, TumbleStep } from '../core/types';
import { Particles } from './Particles';
import { CELL, SymbolView } from './SymbolView';
import type { TextureBank } from './textures';
import { play } from './tween';

export const BOARD_W = COLS * CELL;
export const BOARD_H = ROWS * CELL;

export interface BoardHooks {
  /** Symbol ist gelandet (für Sound/Haptik) */
  onLand?(col: number, row: number, symbol: SymbolId): void;
  /** Spalte ist komplett gelandet */
  onColumnLanded?(col: number): void;
  /** Gewinnsymbole zerplatzen */
  onPop?(symbols: SymbolId[], chain: number): void;
}

export const cellX = (col: number) => col * CELL + CELL / 2;
export const cellY = (row: number) => row * CELL + CELL / 2;

export class Board extends Container {
  readonly views: (SymbolView | null)[] = new Array(CELLS).fill(null);
  private readonly pool: SymbolView[] = [];
  private readonly cellLayer = new Container();
  private readonly colGlows: Graphics[] = [];
  readonly particles: Particles;
  hooks: BoardHooks = {};
  private time = 0;

  constructor(private readonly bank: TextureBank) {
    super();
    this.addChild(this.buildBackdrop());

    for (let c = 0; c < COLS; c++) {
      const g = new Graphics();
      g.roundRect(c * CELL + 3, 3, CELL - 6, BOARD_H - 6, 26).fill({ color: 0xffe36b, alpha: 0.12 });
      for (let i = 0; i < 5; i++) {
        g.roundRect(c * CELL + 3 + i * 2, 3 + i * 2, CELL - 6 - i * 4, BOARD_H - 6 - i * 4, 26).stroke({ width: 2, color: 0xffd23a, alpha: 0.5 - i * 0.08 });
      }
      g.blendMode = 'add';
      g.alpha = 0;
      g.visible = false;
      this.colGlows.push(g);
      this.addChild(g);
    }

    const mask = new Graphics().rect(-30, -8, BOARD_W + 60, BOARD_H + 16).fill(0xffffff);
    this.cellLayer.mask = mask;
    this.addChild(mask, this.cellLayer);

    this.particles = new Particles(bank);
    this.addChild(this.particles);
  }

  private buildBackdrop(): Container {
    const g = new Graphics();
    const pad = 18;
    // äußerer Neon-Rahmen
    g.roundRect(-pad - 8, -pad - 8, BOARD_W + (pad + 8) * 2, BOARD_H + (pad + 8) * 2, 46).fill({ color: 0x7a3cff, alpha: 0.12 });
    g.roundRect(-pad, -pad, BOARD_W + pad * 2, BOARD_H + pad * 2, 40).fill({ color: 0x070818, alpha: 0.78 });
    g.roundRect(-pad, -pad, BOARD_W + pad * 2, BOARD_H + pad * 2, 40).stroke({ width: 4, color: 0x8f6bff, alpha: 0.9 });
    g.roundRect(-pad + 6, -pad + 6, BOARD_W + pad * 2 - 12, BOARD_H + pad * 2 - 12, 34).stroke({ width: 2, color: 0x3dd6ff, alpha: 0.45 });
    // dezentes Raster
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        g.roundRect(c * CELL + 6, r * CELL + 6, CELL - 12, CELL - 12, 24).fill({ color: 0xffffff, alpha: 0.025 });
      }
    }
    for (let c = 1; c < COLS; c++) {
      g.moveTo(c * CELL, 10).lineTo(c * CELL, BOARD_H - 10).stroke({ width: 1, color: 0x8f6bff, alpha: 0.15 });
    }
    return g;
  }

  // ───────────── Pool ─────────────

  private acquire(cell: Cell): SymbolView {
    const v = this.pool.pop() ?? new SymbolView(this.bank);
    v.setCell(cell);
    this.cellLayer.addChild(v);
    return v;
  }

  private release(v: SymbolView): void {
    gsap.killTweensOf(v);
    gsap.killTweensOf(v.scale);
    gsap.killTweensOf(v.body);
    gsap.killTweensOf(v.body.scale);
    this.cellLayer.removeChild(v);
    this.pool.push(v);
  }

  /** Sofort ein Feld anzeigen (ohne Animation). */
  setGrid(grid: readonly Cell[]): void {
    for (let i = 0; i < CELLS; i++) {
      const old = this.views[i];
      if (old) this.release(old);
      const v = this.acquire(grid[i]);
      v.position.set(cellX(colOf(i)), cellY(rowOf(i)));
      this.views[i] = v;
    }
  }

  // ───────────── Animationen ─────────────

  /** Alle Symbole fallen nach unten aus dem Bild. */
  async dropOut(): Promise<void> {
    const tl = gsap.timeline();
    for (let i = 0; i < CELLS; i++) {
      const v = this.views[i];
      if (!v) continue;
      v.idle = false;
      const c = colOf(i), r = rowOf(i);
      tl.to(v, { y: v.y + BOARD_H + CELL, duration: 0.34, ease: 'power2.in', onComplete: () => this.release(v) }, c * 0.035 + (ROWS - 1 - r) * 0.02);
      this.views[i] = null;
    }
    await play(tl);
  }

  /**
   * Eine Spalte fällt von oben ein. `cells` sind die Zellen der Spalte von oben nach unten.
   * `slow` = Anticipation (langsamer, schwererer Fall).
   */
  async dropColumn(col: number, cells: readonly Cell[], slow = false): Promise<void> {
    const tl = gsap.timeline();
    const dur = slow ? 0.75 : 0.36;
    for (let r = ROWS - 1; r >= 0; r--) {
      const v = this.acquire(cells[r]);
      const i = idx(col, r);
      const ty = cellY(r);
      v.position.set(cellX(col), ty - BOARD_H - CELL * 0.6);
      v.body.scale.set(0.94, 1.08);
      this.views[i] = v;
      const delay = (ROWS - 1 - r) * (slow ? 0.06 : 0.035);
      tl.to(v, { y: ty, duration: dur, ease: slow ? 'power3.in' : 'power2.in' }, delay);
      tl.add(() => {
        this.landSquash(v, 1);
        this.hooks.onLand?.(col, r, v.cell.s);
      }, delay + dur);
    }
    tl.add(() => this.hooks.onColumnLanded?.(col));
    await play(tl);
  }

  /** Squash & Stretch beim Aufprall. */
  private landSquash(v: SymbolView, strength: number): void {
    const s = 0.16 * strength;
    gsap.killTweensOf(v.body.scale);
    gsap.killTweensOf(v.body);
    gsap
      .timeline()
      .to(v.body.scale, { x: 1 + s * 0.8, y: 1 - s, duration: 0.06, ease: 'power1.out' }, 0)
      .to(v.body, { y: (s * CELL) / 2.4, duration: 0.06, ease: 'power1.out' }, 0)
      .to(v.body.scale, { x: 1, y: 1, duration: 0.42, ease: 'elastic.out(1.1, 0.4)' }, 0.06)
      .to(v.body, { y: 0, duration: 0.42, ease: 'elastic.out(1.1, 0.4)' }, 0.06)
      .add(() => (v.idle = true));
  }

  /** Gewinnsymbole pulsieren 2× und leuchten auf. */
  async pulseWins(positions: readonly number[]): Promise<void> {
    const tl = gsap.timeline();
    for (const p of positions) {
      const v = this.views[p];
      if (!v) continue;
      this.cellLayer.addChild(v); // nach vorne
      tl.to(v, { highlight: 0.9, duration: 0.18 }, 0);
      tl.to(v.scale, { x: 1.16, y: 1.16, duration: 0.15, ease: 'sine.out', yoyo: true, repeat: 3 }, 0);
    }
    await play(tl);
  }

  /** Gewinnsymbole zerplatzen in Partikel ihrer Elementfarbe. `chain` steigert die Intensität. */
  async explode(positions: readonly number[], chain: number): Promise<void> {
    const tl = gsap.timeline();
    const syms = new Set<SymbolId>();
    for (const p of positions) {
      const v = this.views[p];
      if (!v) continue;
      this.views[p] = null;
      syms.add(v.cell.s);
      const vis = SYMBOL_VISUALS[v.cell.s];
      const x = v.x, y = v.y;
      tl.to(v.scale, { x: 1.35, y: 1.35, duration: 0.1, ease: 'power2.out' }, 0);
      tl.to(v, { alpha: 0, duration: 0.1 }, 0.04);
      tl.add(() => {
        this.particles.burst(vis.burst, x, y, vis.color, vis.glow, 1 + chain * 0.35);
        this.release(v);
      }, 0.1);
    }
    this.hooks.onPop?.([...syms], chain);
    await play(tl);
  }

  /** Nachrutschen + Nachfüllen gemäß vorberechnetem Tumble-Schritt. */
  async collapse(step: TumbleStep): Promise<void> {
    const tl = gsap.timeline();
    const next: (SymbolView | null)[] = this.views.slice();
    // Bewegungen
    for (const m of step.moves) {
      const v = this.views[idx(m.col, m.from)];
      if (!v) continue;
      next[idx(m.col, m.from)] = null;
      next[idx(m.col, m.to)] = v;
      const dist = m.to - m.from;
      const dur = 0.2 + dist * 0.045;
      const delay = m.col * 0.03;
      v.idle = false;
      tl.to(v, { y: cellY(m.to), duration: dur, ease: 'power2.in' }, delay);
      tl.add(() => this.landSquash(v, 0.7), delay + dur);
    }
    // Neue Symbole
    const perCol = new Array<number>(COLS).fill(0);
    for (const s of step.spawned) perCol[s.col]++;
    for (const s of step.spawned) {
      const v = this.acquire(s.cell);
      const ty = cellY(s.row);
      const startY = ty - perCol[s.col] * CELL - 40;
      v.position.set(cellX(s.col), startY);
      v.idle = false;
      next[idx(s.col, s.row)] = v;
      const dur = 0.26 + perCol[s.col] * 0.04;
      const delay = 0.08 + s.col * 0.03 + (ROWS - 1 - s.row) * 0.02;
      tl.to(v, { y: ty, duration: dur, ease: 'power2.in' }, delay);
      tl.add(() => {
        this.landSquash(v, 0.8);
        this.hooks.onLand?.(s.col, s.row, s.cell.s);
      }, delay + dur);
    }
    for (let i = 0; i < CELLS; i++) this.views[i] = next[i];
    await play(tl);
  }

  /** Scatter hervorheben (Anticipation / Trigger). */
  highlightSymbols(symbol: SymbolId, on: boolean): void {
    for (const v of this.views) {
      if (!v || v.cell.s !== symbol) continue;
      gsap.to(v, { highlight: on ? 0.8 : 0, duration: 0.3 });
      if (on) gsap.fromTo(v.scale, { x: 1, y: 1 }, { x: 1.12, y: 1.12, duration: 0.25, yoyo: true, repeat: 1, ease: 'sine.inOut' });
    }
  }

  setColumnGlow(col: number, on: boolean): void {
    const g = this.colGlows[col];
    gsap.killTweensOf(g);
    if (on) {
      g.visible = true;
      g.alpha = 0;
      gsap.to(g, { alpha: 1, duration: 0.2 });
      gsap.to(g, { alpha: 0.55, duration: 0.3, repeat: -1, yoyo: true, delay: 0.2, ease: 'sine.inOut' });
    } else {
      gsap.to(g, { alpha: 0, duration: 0.25, onComplete: () => void (g.visible = false) });
    }
  }

  /** Einzelnes Symbol spektakulär explodieren lassen (z. B. Kolben-Kettenreaktion). */
  blast(i: number, power = 2.5): void {
    const v = this.views[i];
    if (!v) return;
    this.views[i] = null;
    const vis = SYMBOL_VISUALS[v.cell.s];
    this.cellLayer.addChild(v);
    gsap.to(v.scale, { x: 1.6, y: 1.6, duration: 0.18, ease: 'power2.out' });
    gsap.to(v, { alpha: 0, duration: 0.18, delay: 0.06, onComplete: () => this.release(v) });
    this.particles.burst(vis.burst, v.x, v.y, vis.color, vis.glow, power);
    this.particles.burst('decay', v.x, v.y, 0xff7ae0, 0x7fe9ff, power);
  }

  viewAt(i: number): SymbolView | null {
    return this.views[i];
  }

  scatterIndices(): number[] {
    const out: number[] = [];
    this.views.forEach((v, i) => v && v.cell.s === SYM.SCATTER && out.push(i));
    return out;
  }

  update(dt: number): void {
    this.time += dt;
    for (const v of this.cellLayer.children as SymbolView[]) v.update(this.time, dt);
    this.particles.update(dt);
  }
}
