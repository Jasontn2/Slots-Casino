import { Container, Sprite, type Texture } from 'pixi.js';
import type { BurstStyle } from '../config/symbols';
import type { TextureBank } from './textures';

interface P {
  sprite: Sprite;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  life: number;
  maxLife: number;
  spin: number;
  scale0: number;
  scale1: number;
  alpha0: number;
  /** Partikel richtet sich nach Flugrichtung aus (Funken) */
  orient: boolean;
  /** schwebt (sinusförmige Seitwärtsbewegung) */
  wobble: number;
  flip: number;
  t: number;
}

export interface EmitOptions {
  texture: Texture;
  x: number;
  y: number;
  count: number;
  color: number | number[];
  speed: [number, number];
  /** Richtung in rad und Streuung; Standard: alle Richtungen */
  angle?: number;
  spread?: number;
  life: [number, number];
  scale: [number, number];
  scaleEnd?: number;
  gravity?: number;
  drag?: number;
  spin?: number;
  orient?: boolean;
  alpha?: number;
  additive?: boolean;
  wobble?: number;
  /** Startposition zufällig in einem Radius */
  radius?: number;
  /** Münz-Flip-Geschwindigkeit (rad/s), 0 = aus */
  flip?: number;
  /** Startbereich als Rechteck-Breite (horizontal um x verteilt) */
  width?: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * Leichtgewichtiges Partikelsystem mit Sprite-Pool. Keine Allokationen im laufenden Betrieb,
 * sobald der Pool aufgewärmt ist.
 */
export class Particles extends Container {
  private readonly pool: Sprite[] = [];
  private readonly live: P[] = [];
  private readonly freeP: P[] = [];
  /** Obergrenze lebender Partikel (Schutz für schwache Geräte) */
  maxParticles = 900;

  constructor(private readonly bank: TextureBank) {
    super();
    // Pool vorwärmen
    for (let i = 0; i < 300; i++) this.pool.push(this.makeSprite());
  }

  private makeSprite(): Sprite {
    const s = new Sprite();
    s.anchor.set(0.5);
    return s;
  }

  get count(): number {
    return this.live.length;
  }

  spawn(o: EmitOptions): void {
    const n = Math.min(o.count, this.maxParticles - this.live.length);
    for (let i = 0; i < n; i++) {
      const sprite = this.pool.pop() ?? this.makeSprite();
      sprite.texture = o.texture;
      sprite.tint = Array.isArray(o.color) ? o.color[(Math.random() * o.color.length) | 0] : o.color;
      sprite.blendMode = o.additive === false ? 'normal' : 'add';
      const a = o.angle !== undefined ? o.angle + (Math.random() - 0.5) * (o.spread ?? Math.PI * 2) : Math.random() * Math.PI * 2;
      const sp = rand(o.speed[0], o.speed[1]);
      const rr = o.radius ? Math.sqrt(Math.random()) * o.radius : 0;
      const ra = Math.random() * Math.PI * 2;
      sprite.position.set(o.x + Math.cos(ra) * rr + (o.width ? (Math.random() - 0.5) * o.width : 0), o.y + Math.sin(ra) * rr);
      const sc = rand(o.scale[0], o.scale[1]);
      sprite.scale.set(sc);
      sprite.alpha = o.alpha ?? 1;
      sprite.rotation = Math.random() * Math.PI * 2;
      this.addChild(sprite);
      const p = this.freeP.pop() ?? ({} as P);
      p.sprite = sprite;
      p.vx = Math.cos(a) * sp;
      p.vy = Math.sin(a) * sp;
      p.gravity = o.gravity ?? 0;
      p.drag = o.drag ?? 0.98;
      p.maxLife = p.life = rand(o.life[0], o.life[1]);
      p.spin = (Math.random() - 0.5) * (o.spin ?? 0);
      p.scale0 = sc;
      p.scale1 = sc * (o.scaleEnd ?? 0.2);
      p.alpha0 = o.alpha ?? 1;
      p.orient = o.orient ?? false;
      p.wobble = o.wobble ?? 0;
      p.flip = o.flip ? o.flip * (0.6 + Math.random() * 0.8) : 0;
      p.t = Math.random() * 10;
      this.live.push(p);
    }
  }

  /** Element-spezifisches Zerplatzen. `power` ≥ 1 steigert Menge und Tempo (Kaskaden-Steigerung). */
  burst(style: BurstStyle, x: number, y: number, color: number, glow: number, power = 1): void {
    const b = this.bank;
    const k = Math.min(3, power);
    const n = (base: number) => Math.round(base * (0.8 + k * 0.35));
    switch (style) {
      case 'sparks':
        this.spawn({ texture: b.spark, x, y, count: n(22), color: [color, glow, 0xffffff], speed: [260, 720], life: [0.35, 0.8], scale: [0.5, 1.1], gravity: 900, drag: 0.96, orient: true });
        this.spawn({ texture: b.star, x, y, count: n(6), color: 0xffffff, speed: [40, 180], life: [0.4, 0.9], scale: [0.5, 1], spin: 8 });
        break;
      case 'decay':
        this.spawn({ texture: b.dot, x, y, count: n(26), color: [color, glow, 0xeaff9a], speed: [60, 320], life: [0.6, 1.3], scale: [0.4, 1], gravity: -60, drag: 0.94, wobble: 40 });
        this.spawn({ texture: b.ring, x, y, count: 2, color, speed: [0, 0], life: [0.5, 0.6], scale: [0.6, 0.7], scaleEnd: 3, alpha: 0.8 });
        break;
      case 'glitter':
        this.spawn({ texture: b.star, x, y, count: n(18), color: [0xffffff, 0xbff4ff, 0xffd6f6, 0xfff6c4, color], speed: [120, 520], life: [0.5, 1.1], scale: [0.4, 1], gravity: 250, drag: 0.95, spin: 10 });
        this.spawn({ texture: b.shard, x, y, count: n(8), color: [0xdff6ff, 0xffffff], speed: [200, 500], life: [0.4, 0.8], scale: [0.4, 0.8], gravity: 900, spin: 14 });
        break;
      case 'embers':
        this.spawn({ texture: b.dot, x, y, count: n(24), color: [color, glow, 0xffd0a0], speed: [80, 420], life: [0.5, 1.1], scale: [0.3, 0.8], gravity: -120, drag: 0.95, wobble: 60 });
        this.spawn({ texture: b.spark, x, y, count: n(8), color: glow, speed: [300, 600], life: [0.25, 0.5], scale: [0.4, 0.8], drag: 0.92, orient: true });
        break;
      case 'flakes':
        this.spawn({ texture: b.dot, x, y, count: n(20), color: [color, glow, 0xffffff], speed: [120, 420], life: [0.5, 0.9], scale: [0.4, 0.9], gravity: 200, drag: 0.95 });
        this.spawn({ texture: b.ring, x, y, count: 1, color: glow, speed: [0, 0], life: [0.45, 0.45], scale: [0.5, 0.5], scaleEnd: 2.6, alpha: 0.7 });
        break;
      case 'shards':
        this.spawn({ texture: b.shard, x, y, count: n(16), color: [color, glow, 0xffd2b0], speed: [220, 620], life: [0.5, 0.9], scale: [0.5, 1.1], gravity: 1300, drag: 0.97, spin: 16, additive: false });
        this.spawn({ texture: b.spark, x, y, count: n(6), color: glow, speed: [200, 500], life: [0.2, 0.4], scale: [0.4, 0.7], orient: true });
        break;
      case 'drops':
        this.spawn({ texture: b.drop, x, y, count: n(18), color: [0xffffff, 0xdfe6ee], speed: [200, 620], life: [0.5, 0.9], scale: [0.35, 0.9], gravity: 1500, drag: 0.98, additive: false, scaleEnd: 0.6 });
        break;
      case 'puff':
        this.spawn({ texture: b.puff, x, y, count: n(8), color: [color, glow], speed: [30, 140], life: [0.5, 0.9], scale: [0.6, 1.1], scaleEnd: 2.4, alpha: 0.6, drag: 0.92, gravity: -80 });
        this.spawn({ texture: b.dot, x, y, count: n(10), color: 0xffffff, speed: [60, 260], life: [0.3, 0.6], scale: [0.2, 0.5], gravity: -150 });
        break;
      case 'rust':
        this.spawn({ texture: b.shard, x, y, count: n(14), color: [0x6b6f78, 0x9b3f1c, 0xc0603a], speed: [200, 560], life: [0.5, 0.9], scale: [0.4, 0.9], gravity: 1400, spin: 14, additive: false });
        this.spawn({ texture: b.spark, x, y, count: n(12), color: [0xffb060, 0xffffff], speed: [300, 700], life: [0.2, 0.45], scale: [0.3, 0.7], gravity: 600, orient: true });
        break;
    }
    // gemeinsamer Lichtblitz
    this.spawn({ texture: b.glow, x, y, count: 1, color: glow, speed: [0, 0], life: [0.25, 0.3], scale: [0.9 + k * 0.2, 1 + k * 0.2], scaleEnd: 1.8, alpha: 0.8 });
  }

  update(dt: number): void {
    const live = this.live;
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.removeChild(p.sprite);
        this.pool.push(p.sprite);
        live[i] = live[live.length - 1];
        live.pop();
        this.freeP.push(p);
        continue;
      }
      const f = Math.pow(p.drag, dt * 60);
      p.vx *= f;
      p.vy = p.vy * f + p.gravity * dt;
      p.t += dt;
      const s = p.sprite;
      s.x += (p.vx + (p.wobble ? Math.sin(p.t * 6) * p.wobble : 0)) * dt;
      s.y += p.vy * dt;
      const u = 1 - p.life / p.maxLife;
      const sc = p.scale0 + (p.scale1 - p.scale0) * u;
      if (p.flip) s.scale.set(sc * Math.cos(p.t * p.flip), sc);
      else s.scale.set(sc);
      s.alpha = p.alpha0 * (u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3);
      if (p.orient) s.rotation = Math.atan2(p.vy, p.vx);
      else s.rotation += p.spin * dt;
    }
  }

  clear(): void {
    for (const p of this.live) {
      this.removeChild(p.sprite);
      this.pool.push(p.sprite);
      this.freeP.push(p);
    }
    this.live.length = 0;
  }
}
