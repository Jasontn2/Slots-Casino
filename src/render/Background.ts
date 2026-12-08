import { gsap } from 'gsap';
import { Container, FillGradient, Graphics, Rectangle, Sprite, type Renderer, type Texture } from 'pixi.js';
import { hexa } from './textures';

interface Floater {
  s: Sprite;
  depth: number;
  vx: number;
  vy: number;
  spin: number;
  baseAlpha: number;
  phase: number;
}

const BASE_PALETTE = { top: 0x1a1450, mid: 0x0f0c33, bottom: 0x06051a, accent: [0x7a5cff, 0x3dd6ff, 0xff5ad9, 0x5dff8a] };

function moleculeTexture(renderer: Renderer, kind: number): Texture {
  const g = new Graphics();
  const atom = (x: number, y: number, r: number, c: number) => {
    g.circle(x, y, r).fill({ color: c, alpha: 0.9 });
    g.circle(x - r * 0.3, y - r * 0.3, r * 0.35).fill({ color: 0xffffff, alpha: 0.5 });
  };
  const bond = (x1: number, y1: number, x2: number, y2: number) =>
    g.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 6, color: 0xffffff, alpha: 0.5, cap: 'round' });
  switch (kind) {
    case 0: // gewinkeltes Dreiatom-Molekül
      bond(64, 64, 30, 92); bond(64, 64, 98, 92);
      atom(64, 64, 22, 0xff5a5a); atom(30, 92, 13, 0xffffff); atom(98, 92, 13, 0xffffff);
      break;
    case 1: // lineares Molekül
      bond(20, 64, 108, 64);
      atom(64, 64, 18, 0x555555); atom(22, 64, 16, 0xff5a5a); atom(106, 64, 16, 0xff5a5a);
      break;
    case 2: { // Ring
      const pts: number[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        pts.push(64 + Math.cos(a) * 38, 64 + Math.sin(a) * 38);
      }
      g.poly(pts).stroke({ width: 6, color: 0xffffff, alpha: 0.45, join: 'round' });
      g.circle(64, 64, 22).stroke({ width: 4, color: 0xffffff, alpha: 0.3 });
      for (let i = 0; i < 6; i++) atom(pts[i * 2], pts[i * 2 + 1], 10, 0x7a7a90);
      break;
    }
    default: // Tetraeder
      bond(64, 64, 64, 18); bond(64, 64, 22, 92); bond(64, 64, 106, 92); bond(64, 64, 80, 104);
      atom(64, 64, 18, 0x3dd6ff); atom(64, 18, 11, 0xffffff); atom(22, 92, 11, 0xffffff); atom(106, 92, 11, 0xffffff); atom(80, 104, 9, 0xffffff);
  }
  const t = renderer.generateTexture({ target: g, frame: new Rectangle(0, 0, 128, 128), resolution: 1, antialias: true });
  g.destroy();
  return t;
}

function shelfTexture(renderer: Renderer): Texture {
  // Silhouette eines Laborregals mit Glasgefäßen, gekachelt nebeneinander
  const W = 1024, H = 420;
  const g = new Graphics();
  for (const y of [150, 330]) {
    g.rect(0, y, W, 12).fill({ color: 0x2a2470, alpha: 0.9 });
    g.rect(0, y + 12, W, 4).fill({ color: 0x000000, alpha: 0.4 });
  }
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const shelfY of [150, 330]) {
    let x = 20;
    while (x < W - 60) {
      const kind = Math.floor(rnd() * 3);
      const h = 50 + rnd() * 70;
      const w = 30 + rnd() * 40;
      const liquid = [0x7a5cff, 0x3dd6ff, 0xff5ad9, 0x5dff8a, 0xffd23a][Math.floor(rnd() * 5)];
      if (kind === 0) {
        g.roundRect(x, shelfY - h, w, h, 6).fill({ color: 0x3a3490, alpha: 0.55 });
        g.roundRect(x + 3, shelfY - h * 0.55, w - 6, h * 0.55 - 3, 4).fill({ color: liquid, alpha: 0.35 });
      } else if (kind === 1) {
        g.moveTo(x + w * 0.35, shelfY - h).lineTo(x + w * 0.65, shelfY - h).lineTo(x + w * 0.65, shelfY - h * 0.6)
          .lineTo(x + w, shelfY).lineTo(x, shelfY).lineTo(x + w * 0.35, shelfY - h * 0.6).closePath()
          .fill({ color: 0x3a3490, alpha: 0.55 });
        g.moveTo(x + w * 0.15, shelfY - h * 0.3).lineTo(x + w * 0.85, shelfY - h * 0.3).lineTo(x + w, shelfY).lineTo(x, shelfY).closePath()
          .fill({ color: liquid, alpha: 0.35 });
      } else {
        g.circle(x + w / 2, shelfY - w / 2, w / 2).fill({ color: 0x3a3490, alpha: 0.55 });
        g.rect(x + w / 2 - 5, shelfY - w - h * 0.4, 10, h * 0.4).fill({ color: 0x3a3490, alpha: 0.55 });
        g.circle(x + w / 2, shelfY - w / 2 + 4, w / 2 - 6).fill({ color: liquid, alpha: 0.3 });
      }
      x += w + 16 + rnd() * 40;
    }
  }
  const t = renderer.generateTexture({ target: g, frame: new Rectangle(0, 0, W, H), resolution: 1, antialias: true });
  g.destroy();
  return t;
}

/**
 * Animierter Labor-Hintergrund: Verlauf, Regal-Silhouetten (Parallax fern), schwebende Moleküle
 * (Parallax mittel) und Bokeh-Lichter (Parallax nah).
 */
export class Background extends Container {
  private readonly grad = new Graphics();
  private readonly far = new Container();
  private readonly mid = new Container();
  private readonly near = new Container();
  private readonly shelves: Sprite[] = [];
  private readonly floaters: Floater[] = [];
  private readonly vignette = new Graphics();
  private w = 1;
  private h = 1;
  private pointerX = 0;
  private pointerY = 0;
  private px = 0;
  private py = 0;
  private time = 0;
  private readonly shelfTex: Texture;
  /** Freispiel-Labor: dunkel, Neonröhren, brodelnde Reagenzgläser */
  private readonly freeLayer = new Container();
  private readonly freeGfx = new Graphics();
  private readonly neon = new Graphics();
  private readonly tubeBubbles: { s: Sprite; x: number; bottom: number; top: number; speed: number; u: number }[] = [];
  private readonly bubbleLayer = new Container();
  private mode: 'base' | 'free' = 'base';

  constructor(renderer: Renderer, glowTex: Texture) {
    super();
    this.addChild(this.grad, this.far, this.freeLayer, this.mid, this.near, this.vignette);
    this.freeLayer.addChild(this.freeGfx, this.neon, this.bubbleLayer);
    this.neon.blendMode = 'add';
    this.freeLayer.alpha = 0;
    this.freeLayer.visible = false;
    for (let i = 0; i < 48; i++) {
      const b = new Sprite(glowTex);
      b.anchor.set(0.5);
      b.blendMode = 'add';
      this.bubbleLayer.addChild(b);
      this.tubeBubbles.push({ s: b, x: 0, bottom: 0, top: 0, speed: 0.3 + Math.random() * 0.5, u: Math.random() });
    }
    this.shelfTex = shelfTexture(renderer);
    for (let i = 0; i < 3; i++) {
      const s = new Sprite(this.shelfTex);
      s.alpha = 0.55;
      this.shelves.push(s);
      this.far.addChild(s);
    }
    const mols = [0, 1, 2, 3].map((k) => moleculeTexture(renderer, k));
    for (let i = 0; i < 14; i++) {
      const s = new Sprite(mols[i % mols.length]);
      s.anchor.set(0.5);
      const depth = 0.3 + Math.random() * 0.5;
      s.scale.set(0.35 + depth * 0.6);
      s.alpha = 0.12 + depth * 0.18;
      this.mid.addChild(s);
      this.floaters.push({ s, depth, vx: (Math.random() - 0.5) * 14, vy: -6 - Math.random() * 12, spin: (Math.random() - 0.5) * 0.3, baseAlpha: s.alpha, phase: Math.random() * 10 });
    }
    for (let i = 0; i < 26; i++) {
      const s = new Sprite(glowTex);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      const depth = 0.8 + Math.random() * 0.8;
      s.scale.set(0.3 + Math.random() * 1.1);
      s.tint = BASE_PALETTE.accent[i % BASE_PALETTE.accent.length];
      s.alpha = 0.06 + Math.random() * 0.12;
      this.near.addChild(s);
      this.floaters.push({ s, depth, vx: (Math.random() - 0.5) * 8, vy: -4 - Math.random() * 8, spin: 0, baseAlpha: s.alpha, phase: Math.random() * 10 });
    }
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.grad.clear();
    this.grad.rect(0, 0, w, h).fill(new FillGradient({
      type: 'linear',
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      colorStops: [
        { offset: 0, color: hexa(BASE_PALETTE.top) },
        { offset: 0.55, color: hexa(BASE_PALETTE.mid) },
        { offset: 1, color: hexa(BASE_PALETTE.bottom) },
      ],
      textureSpace: 'local',
    }));
    // Lichtkegel von oben
    this.grad.ellipse(w * 0.5, -h * 0.05, w * 0.55, h * 0.5).fill(new FillGradient({
      type: 'radial', center: { x: 0.5, y: 0.5 }, innerRadius: 0, outerCenter: { x: 0.5, y: 0.5 }, outerRadius: 0.5,
      colorStops: [{ offset: 0, color: hexa(0x8f6bff, 0.28) }, { offset: 1, color: hexa(0x8f6bff, 0) }], textureSpace: 'local',
    }));
    const sh = Math.max(h * 0.6, 300);
    const scale = sh / 420;
    this.shelves.forEach((s, i) => {
      s.scale.set(scale);
      s.x = i * 1024 * scale - 40;
      s.y = h * 0.08;
    });
    this.vignette.clear();
    this.vignette.rect(0, 0, w, h).fill(new FillGradient({
      type: 'radial', center: { x: 0.5, y: 0.5 }, innerRadius: 0, outerCenter: { x: 0.5, y: 0.5 }, outerRadius: 0.75,
      colorStops: [{ offset: 0.55, color: hexa(0x000000, 0) }, { offset: 1, color: hexa(0x000000, 0.6) }], textureSpace: 'local',
    }));
    for (const f of this.floaters) {
      f.s.x = Math.random() * w;
      f.s.y = Math.random() * h;
    }
    this.drawFreeLab(w, h);
  }

  private drawFreeLab(w: number, h: number): void {
    const g = this.freeGfx;
    g.clear();
    g.rect(0, 0, w, h).fill(new FillGradient({
      type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, textureSpace: 'local',
      colorStops: [{ offset: 0, color: hexa(0x12052a) }, { offset: 0.6, color: hexa(0x07020f) }, { offset: 1, color: hexa(0x000000) }],
    }));
    // Reagenzglas-Reihen links und rechts
    const tubeColors = [0xff3df2, 0x3dd6ff, 0x5dff8a, 0xffd23a, 0xff5a3d];
    const tubes: { x: number; top: number; bottom: number; c: number; w: number }[] = [];
    const n = Math.max(6, Math.round(w / 140));
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * (w / n);
      const tw = 38 + (i % 3) * 8;
      const top = h * (0.35 + ((i * 37) % 20) / 100);
      const bottom = h * 0.92;
      tubes.push({ x, top, bottom, c: tubeColors[i % tubeColors.length], w: tw });
    }
    for (const t of tubes) {
      g.roundRect(t.x - t.w / 2, t.top, t.w, t.bottom - t.top, t.w / 2).fill({ color: 0xffffff, alpha: 0.04 });
      const liq = t.top + (t.bottom - t.top) * 0.35;
      g.roundRect(t.x - t.w / 2 + 4, liq, t.w - 8, t.bottom - liq - 4, t.w / 2 - 4).fill({ color: t.c, alpha: 0.25 });
      g.roundRect(t.x - t.w / 2, t.top, t.w, t.bottom - t.top, t.w / 2).stroke({ width: 2, color: 0xffffff, alpha: 0.18 });
    }
    g.rect(0, h * 0.92, w, h * 0.08).fill({ color: 0x1a0b3a, alpha: 0.9 });
    // Neonröhren an der Decke / Wand
    const ng = this.neon;
    ng.clear();
    const neonLine = (pts: number[], c: number) => {
      ng.poly(pts, false).stroke({ width: 26, color: c, alpha: 0.12, cap: 'round', join: 'round' });
      ng.poly(pts, false).stroke({ width: 10, color: c, alpha: 0.5, cap: 'round', join: 'round' });
      ng.poly(pts, false).stroke({ width: 3, color: 0xffffff, alpha: 0.9, cap: 'round', join: 'round' });
    };
    neonLine([w * 0.04, h * 0.1, w * 0.3, h * 0.1, w * 0.36, h * 0.18], 0xff3df2);
    neonLine([w * 0.96, h * 0.1, w * 0.7, h * 0.1, w * 0.64, h * 0.18], 0x3dd6ff);
    neonLine([w * 0.08, h * 0.28, w * 0.08, h * 0.7], 0x8f6bff);
    neonLine([w * 0.92, h * 0.28, w * 0.92, h * 0.7], 0x8f6bff);
    // Blasen den Röhren zuordnen
    this.tubeBubbles.forEach((b, i) => {
      const t = tubes[i % tubes.length];
      b.x = t.x + (Math.random() - 0.5) * (t.w - 16);
      b.bottom = t.bottom - 10;
      b.top = t.top + (t.bottom - t.top) * 0.35;
      b.s.tint = t.c;
      b.s.scale.set(0.06 + Math.random() * 0.1);
    });
  }

  setMode(mode: 'base' | 'free'): void {
    if (mode === this.mode) return;
    this.mode = mode;
    gsap.killTweensOf(this.freeLayer);
    if (mode === 'free') {
      this.freeLayer.visible = true;
      gsap.to(this.freeLayer, { alpha: 1, duration: 1.2 });
      gsap.to(this.far, { alpha: 0, duration: 1.2 });
    } else {
      gsap.to(this.freeLayer, { alpha: 0, duration: 1.2, onComplete: () => void (this.freeLayer.visible = false) });
      gsap.to(this.far, { alpha: 1, duration: 1.2 });
    }
  }

  /** Zeigerposition normalisiert (-1..1) für Parallax. */
  setPointer(nx: number, ny: number): void {
    this.pointerX = nx;
    this.pointerY = ny;
  }

  update(dt: number): void {
    this.time += dt;
    // weiches Nachziehen + leichte automatische Bewegung (wirkt auch auf Touch-Geräten lebendig)
    const tx = this.pointerX + Math.sin(this.time * 0.15) * 0.3;
    const ty = this.pointerY + Math.cos(this.time * 0.11) * 0.2;
    this.px += (tx - this.px) * Math.min(1, dt * 2);
    this.py += (ty - this.py) * Math.min(1, dt * 2);
    this.far.position.set(-this.px * 12, -this.py * 8);
    this.mid.position.set(-this.px * 28, -this.py * 18);
    this.near.position.set(-this.px * 52, -this.py * 32);
    this.freeLayer.position.set(-this.px * 16, -this.py * 10);
    if (this.freeLayer.visible) {
      this.neon.alpha = 0.85 + 0.15 * Math.sin(this.time * 7) * (Math.random() < 0.03 ? 3 : 1);
      for (const b of this.tubeBubbles) {
        b.u = (b.u + dt * b.speed) % 1;
        b.s.position.set(b.x + Math.sin(b.u * 12 + b.speed * 10) * 3, b.bottom - (b.bottom - b.top) * b.u);
        b.s.alpha = Math.sin(b.u * Math.PI) * 0.8;
      }
    }
    const m = 120;
    for (const f of this.floaters) {
      f.s.x += f.vx * f.depth * dt;
      f.s.y += f.vy * f.depth * dt;
      f.s.rotation += f.spin * dt;
      f.s.alpha = f.baseAlpha * (0.75 + 0.25 * Math.sin(this.time * 0.8 + f.phase));
      if (f.s.y < -m) { f.s.y = this.h + m; f.s.x = Math.random() * this.w; }
      if (f.s.x < -m) f.s.x = this.w + m;
      if (f.s.x > this.w + m) f.s.x = -m;
    }
  }
}
