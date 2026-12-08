import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { SYM, type SymbolId } from '../config/math';
import { SYMBOL_VISUALS, orbColor } from '../config/symbols';
import type { Cell } from '../core/types';
import { TEX, type TextureBank } from './textures';

export const CELL = 150;
const SYMBOL_SCALE = (CELL - 4) / TEX;

const ELECTRON_ORBITS = [0, Math.PI / 3, (2 * Math.PI) / 3];

/**
 * Darstellung einer Zelle. Wird gepoolt und per `setCell` neu belegt.
 * Aufbau: Kachel → Glow → Objekt (+ symbolspezifische Extras).
 */
export class SymbolView extends Container {
  readonly tile: Sprite;
  readonly glow: Sprite;
  /** trägt Objekt + Extras; wird für Squash & Stretch skaliert */
  readonly body: Container;
  readonly obj: Sprite;
  private readonly extras: Container;
  private readonly dots: Sprite[] = [];
  private tendrils: Sprite | null = null;
  private valueText: Text | null = null;
  private bolt: Graphics | null = null;

  cell: Cell = { s: SYM.IRON, m: 0 };
  /** zufälliger Phasenversatz, damit nicht alle Symbole synchron atmen */
  private phase = Math.random() * 100;
  private nextEvent = 0;
  private eventT = -1;
  /** 0..1 Gewinn-Highlight (überlagert Idle-Glow) */
  highlight = 0;
  /** Idle-Animation aussetzen (z. B. während des Fallens) */
  idle = true;

  constructor(private readonly bank: TextureBank) {
    super();
    this.tile = new Sprite();
    this.tile.anchor.set(0.5);
    this.tile.scale.set(SYMBOL_SCALE);
    this.glow = new Sprite(bank.glow);
    this.glow.anchor.set(0.5);
    this.glow.blendMode = 'add';
    this.glow.alpha = 0;
    this.body = new Container();
    this.obj = new Sprite();
    this.obj.anchor.set(0.5);
    this.obj.scale.set(SYMBOL_SCALE);
    this.extras = new Container();
    this.body.addChild(this.obj, this.extras);
    this.addChild(this.tile, this.glow, this.body);
  }

  setCell(cell: Cell): this {
    this.cell = cell;
    const id = cell.s;
    const t = this.bank.symbols[id];
    this.tile.texture = t.tile;
    this.obj.texture = t.frames[0];
    this.obj.tint = 0xffffff;
    this.obj.position.set(0, 0);
    this.obj.scale.set(SYMBOL_SCALE);
    this.obj.rotation = 0;
    this.obj.alpha = 1;
    this.obj.skew.set(0, 0);
    this.glow.tint = SYMBOL_VISUALS[id].glow;
    this.glow.alpha = 0;
    this.highlight = 0;
    this.alpha = 1;
    this.scale.set(1);
    this.body.scale.set(1);
    this.body.position.set(0, 0);
    this.rotation = 0;
    this.visible = true;
    this.idle = true;
    this.nextEvent = 1 + Math.random() * 4;
    this.eventT = -1;
    this.buildExtras(id);
    return this;
  }

  private buildExtras(id: SymbolId): void {
    for (const d of this.dots) d.visible = false;
    if (this.tendrils) this.tendrils.visible = false;
    if (this.valueText) this.valueText.visible = false;
    if (this.bolt) this.bolt.visible = false;

    const needDots = id === SYM.OXYGEN ? 3 : id === SYM.URANIUM ? 5 : id === SYM.IRON ? 1 : id === SYM.SCATTER ? 4 : 0;
    while (this.dots.length < needDots) {
      const d = new Sprite(this.bank.dot);
      d.anchor.set(0.5);
      d.blendMode = 'add';
      this.extras.addChild(d);
      this.dots.push(d);
    }
    for (let i = 0; i < needDots; i++) {
      const d = this.dots[i];
      d.visible = true;
      d.alpha = 1;
      d.texture = id === SYM.IRON ? this.bank.star : id === SYM.SCATTER ? this.bank.puff : this.bank.dot;
      d.blendMode = id === SYM.SCATTER ? 'normal' : 'add';
      d.tint = id === SYM.OXYGEN ? 0xd6ecff : id === SYM.URANIUM ? 0xc8ff7a : id === SYM.SCATTER ? 0xffffff : 0xffffff;
      d.scale.set(id === SYM.OXYGEN ? 0.55 : id === SYM.URANIUM ? 0.35 : 0.5);
    }

    if (id === SYM.ORB) {
      if (!this.tendrils) {
        this.tendrils = new Sprite(this.bank.orbTendrils);
        this.tendrils.anchor.set(0.5);
        this.tendrils.blendMode = 'add';
        this.tendrils.scale.set(SYMBOL_SCALE);
        this.extras.addChildAt(this.tendrils, 0);
      }
      this.tendrils.visible = true;
      if (!this.valueText) {
        this.valueText = new Text({
          text: '',
          style: {
            fontFamily: 'Baloo 2, Arial Black, Arial, sans-serif',
            fontSize: 54,
            fontWeight: '900',
            fill: 0xffffff,
            stroke: { color: 0x1a0630, width: 8, join: 'round' },
            dropShadow: { color: 0x000000, alpha: 0.6, blur: 4, distance: 3, angle: Math.PI / 2 },
          },
        });
        this.valueText.anchor.set(0.5);
        this.extras.addChild(this.valueText);
      }
      this.valueText.visible = true;
      this.valueText.text = `${this.cell.m}×`;
      this.valueText.scale.set(this.cell.m >= 100 ? 0.78 : 1);
      const col = orbColor(this.cell.m);
      this.obj.tint = col;
      this.tendrils.tint = col;
      this.glow.tint = col;
    }
    if (id === SYM.SCATTER) {
      if (!this.bolt) {
        this.bolt = new Graphics();
        this.bolt.blendMode = 'add';
        this.extras.addChild(this.bolt);
      }
    }
  }

  /** Idle-Animation. `time` in Sekunden (global), `dt` Delta in Sekunden. */
  update(time: number, dt: number): void {
    const id = this.cell.s;
    const t = time + this.phase;
    const frames = this.bank.symbols[id].frames;
    let glowBase = 0;

    if (this.idle) {
      switch (id) {
        case SYM.GOLD: {
          glowBase = 0.18 + Math.sin(t * 2) * 0.06;
          this.nextEvent -= dt;
          if (this.eventT < 0 && this.nextEvent <= 0) this.eventT = 0;
          if (this.eventT >= 0) {
            this.eventT += dt;
            const n = frames.length - 1;
            const k = Math.floor((this.eventT / 0.7) * n);
            if (k >= n) {
              this.obj.texture = frames[0];
              this.eventT = -1;
              this.nextEvent = 2.5 + Math.random() * 4;
            } else this.obj.texture = frames[1 + k];
          }
          break;
        }
        case SYM.URANIUM: {
          const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
          glowBase = 0.25 + pulse * 0.3;
          this.obj.scale.set(SYMBOL_SCALE * (1 + pulse * 0.025));
          for (let i = 0; i < 5; i++) {
            const a = t * (1.2 + i * 0.25) + (i * Math.PI * 2) / 5;
            const d = this.dots[i];
            d.position.set(Math.cos(a) * 52, Math.sin(a) * 22 + Math.sin(a * 0.5 + i) * 18);
            d.alpha = 0.55 + 0.45 * Math.sin(t * 5 + i);
          }
          break;
        }
        case SYM.CARBON: {
          glowBase = 0.15 + 0.08 * Math.sin(t * 2.5);
          const k = Math.floor((t * 5) % frames.length);
          this.obj.texture = frames[k];
          break;
        }
        case SYM.NEON: {
          const flick = Math.random() < 0.04 ? -0.35 : 0;
          glowBase = 0.3 + 0.08 * Math.sin(t * 9) + flick;
          this.obj.alpha = flick < 0 ? 0.82 : 1;
          break;
        }
        case SYM.OXYGEN: {
          glowBase = 0.15 + 0.05 * Math.sin(t * 2);
          const s = SYMBOL_SCALE;
          for (let i = 0; i < 3; i++) {
            const a = t * (2.2 + i * 0.4) + i * 2;
            const rot = ELECTRON_ORBITS[i];
            const ex = Math.cos(a) * 58, ey = Math.sin(a) * 20;
            const d = this.dots[i];
            d.position.set((ex * Math.cos(rot) - ey * Math.sin(rot)) * s, (ex * Math.sin(rot) + ey * Math.cos(rot)) * s);
          }
          break;
        }
        case SYM.COPPER:
          glowBase = 0.12 + 0.06 * Math.sin(t * 1.8);
          this.obj.rotation = Math.sin(t * 1.1) * 0.03;
          break;
        case SYM.MERCURY: {
          glowBase = 0.1;
          const w = Math.sin(t * 3.4);
          const w2 = Math.sin(t * 5.3 + 1);
          this.obj.scale.set(SYMBOL_SCALE * (1 + w * 0.045 + w2 * 0.015), SYMBOL_SCALE * (1 - w * 0.045));
          this.obj.skew.x = w2 * 0.04;
          this.obj.y = w * 1.5;
          break;
        }
        case SYM.HYDROGEN:
          glowBase = 0.12 + 0.06 * Math.sin(t * 2.4);
          this.obj.y = Math.sin(t * 1.7) * 5;
          this.obj.x = Math.sin(t * 1.1) * 2;
          this.obj.scale.set(SYMBOL_SCALE * (1 + Math.sin(t * 2.3) * 0.02));
          break;
        case SYM.IRON: {
          glowBase = 0.06;
          const d = this.dots[0];
          this.nextEvent -= dt;
          if (this.eventT < 0 && this.nextEvent <= 0) {
            this.eventT = 0;
            const corners = [[0, -48], [46, -24], [-46, -24], [46, 28], [-46, 28], [0, 52], [0, 0]];
            const c = corners[(Math.random() * corners.length) | 0];
            d.position.set(c[0] * SYMBOL_SCALE, c[1] * SYMBOL_SCALE);
          }
          if (this.eventT >= 0) {
            this.eventT += dt;
            const u = this.eventT / 0.5;
            d.alpha = Math.sin(Math.min(1, u) * Math.PI);
            d.scale.set(0.3 + 0.5 * Math.sin(Math.min(1, u) * Math.PI));
            d.rotation = u * 2;
            if (u >= 1) {
              this.eventT = -1;
              this.nextEvent = 1 + Math.random() * 3;
            }
          } else d.alpha = 0;
          break;
        }
        case SYM.SCATTER: {
          glowBase = 0.35 + 0.15 * Math.sin(t * 4);
          this.obj.texture = frames[Math.floor((t * 8) % frames.length)];
          this.obj.rotation = Math.sin(t * 2.1) * 0.03;
          // Dampf
          for (let i = 0; i < 4; i++) {
            const d = this.dots[i];
            const u = ((t * 0.6 + i / 4) % 1);
            d.position.set(Math.sin(u * 7 + i) * 8, -62 - u * 46);
            d.alpha = Math.sin(u * Math.PI) * 0.5;
            d.scale.set(0.25 + u * 0.45);
          }
          // Blitze
          this.nextEvent -= dt;
          const b = this.bolt!;
          if (this.nextEvent <= 0) {
            this.nextEvent = 0.6 + Math.random() * 1.6;
            this.eventT = 0;
            b.clear();
            const n = 1 + ((Math.random() * 2) | 0);
            for (let k = 0; k < n; k++) {
              let x = (Math.random() - 0.5) * 40, y = -20;
              b.moveTo(x, y);
              const side = Math.random() < 0.5 ? -1 : 1;
              for (let s = 0; s < 5; s++) {
                x += side * (8 + Math.random() * 10);
                y += (Math.random() - 0.6) * 22;
                b.lineTo(x, y);
              }
              b.stroke({ width: 3, color: 0xfff2ff, alpha: 1, join: 'round' });
            }
            b.visible = true;
          }
          if (this.eventT >= 0) {
            this.eventT += dt;
            b.alpha = Math.max(0, 1 - this.eventT / 0.18) * (Math.random() < 0.5 ? 1 : 0.5);
            if (this.eventT > 0.18) {
              this.eventT = -1;
              b.visible = false;
            }
          }
          break;
        }
        case SYM.ORB: {
          const pulse = 0.5 + 0.5 * Math.sin(t * 4);
          glowBase = 0.4 + pulse * 0.3;
          this.tendrils!.rotation = t * 1.6;
          this.tendrils!.alpha = 0.6 + 0.4 * Math.sin(t * 13);
          this.obj.scale.set(SYMBOL_SCALE * (1 + pulse * 0.04));
          break;
        }
      }
    }
    this.glow.alpha = Math.max(0, glowBase) * 0.8 + this.highlight;
    this.glow.scale.set(1.25 + this.highlight * 0.5);
  }
}
