import { gsap } from 'gsap';
import { Container, FillGradient, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import { hexa } from './textures';

export const FONT = '"Trebuchet MS", "Arial Rounded MT Bold", "Arial Black", sans-serif';

function plaque(w: number, h: number, color: number): Graphics {
  const g = new Graphics();
  g.roundRect(-w / 2, -h / 2, w, h, 22).fill({ color: 0x0a0820, alpha: 0.85 });
  g.roundRect(-w / 2, -h / 2, w, h, 22).stroke({ width: 3, color, alpha: 0.9 });
  g.roundRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10, 18).stroke({ width: 1.5, color: 0xffffff, alpha: 0.12 });
  return g;
}

/**
 * Reaktor-Energie: Röhre, die sich mit jeder Scatter-Landung ein Stück füllt.
 * Rein visuelles Fortschrittsfeedback – reflektiert nur die tatsächlich gelandeten Scatter.
 */
export class ReactorMeter extends Container {
  private readonly liquid = new Graphics();
  private readonly glow: Sprite;
  private readonly caption: Text;
  private readonly bubbles: Sprite[] = [];
  private level = 0;
  private shown = 0;
  private time = 0;
  private readonly liquidFill = new FillGradient({
    type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, textureSpace: 'local',
    colorStops: [{ offset: 0, color: hexa(0xff7ae0) }, { offset: 0.5, color: hexa(0x8f6bff) }, { offset: 1, color: hexa(0x3dd6ff) }],
  });
  static readonly W = 70;
  static readonly H = 360;

  constructor(glowTex: Texture, dotTex: Texture) {
    super();
    const W = ReactorMeter.W, H = ReactorMeter.H;
    this.glow = new Sprite(glowTex);
    this.glow.anchor.set(0.5);
    this.glow.blendMode = 'add';
    this.glow.scale.set(1.6, 4.2);
    this.glow.alpha = 0;
    this.glow.tint = 0xff7ae0;
    const frame = new Graphics();
    // Sockel & Deckel
    frame.roundRect(-W / 2 - 12, -H / 2 - 22, W + 24, 26, 10).fill(new FillGradient({ type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, textureSpace: 'local', colorStops: [{ offset: 0, color: hexa(0xb6b9c8) }, { offset: 1, color: hexa(0x4a4d5c) }] }));
    frame.roundRect(-W / 2 - 12, H / 2 - 4, W + 24, 26, 10).fill(new FillGradient({ type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, textureSpace: 'local', colorStops: [{ offset: 0, color: hexa(0xb6b9c8) }, { offset: 1, color: hexa(0x4a4d5c) }] }));
    frame.roundRect(-W / 2, -H / 2, W, H, 30).fill({ color: 0x0a0820, alpha: 0.75 });
    const glass = new Graphics();
    glass.roundRect(-W / 2, -H / 2, W, H, 30).stroke({ width: 4, color: 0xd9c8ff, alpha: 0.85 });
    glass.roundRect(-W / 2 + 10, -H / 2 + 16, 8, H - 40, 4).fill({ color: 0xffffff, alpha: 0.22 });
    for (let i = 1; i < 4; i++) {
      const y = H / 2 - (H * i) / 4;
      glass.moveTo(W / 2 - 18, y).lineTo(W / 2 - 4, y).stroke({ width: 3, color: 0xffffff, alpha: 0.5 });
    }
    const mask = new Graphics().roundRect(-W / 2 + 4, -H / 2 + 4, W - 8, H - 8, 26).fill(0xffffff);
    this.liquid.mask = mask;
    this.caption = new Text({
      text: 'REAKTOR',
      style: { fontFamily: FONT, fontSize: 22, fontWeight: '900', fill: 0xd9c8ff, letterSpacing: 3, stroke: { color: 0x0a0820, width: 5 } },
    });
    this.caption.anchor.set(0.5);
    this.caption.y = H / 2 + 46;
    const bubbleLayer = new Container();
    const bubbleMask = mask.clone();
    bubbleLayer.mask = bubbleMask;
    for (let i = 0; i < 10; i++) {
      const b = new Sprite(dotTex);
      b.anchor.set(0.5);
      b.scale.set(0.3 + Math.random() * 0.3);
      b.alpha = 0.7;
      this.bubbles.push(b);
      bubbleLayer.addChild(b);
    }
    this.addChild(this.glow, frame, mask, bubbleMask, this.liquid, bubbleLayer, glass, this.caption);
  }

  /** count gelandete Scatter von needed */
  setLevel(count: number, needed: number): void {
    const target = Math.min(1, count / needed);
    if (target === this.level) return;
    this.level = target;
    gsap.to(this, { shown: target, duration: 0.45, ease: 'back.out(2)' });
    if (target >= 1) {
      gsap.fromTo(this.glow, { alpha: 1 }, { alpha: 0.5, duration: 0.5, repeat: 3, yoyo: true });
      gsap.fromTo(this.scale, { x: 1.12, y: 1.12 }, { x: 1, y: 1, duration: 0.6, ease: 'elastic.out(1, 0.4)' });
    } else if (target > 0) {
      gsap.fromTo(this.glow, { alpha: 0.7 }, { alpha: 0, duration: 0.6 });
    }
  }

  showCaption(on: boolean): void {
    this.caption.visible = on;
  }

  setLabel(text: string): void {
    this.caption.text = text;
  }

  /** Energie langsam ablassen */
  drain(): void {
    this.level = 0;
    gsap.to(this, { shown: 0, duration: 0.8, ease: 'power2.inOut' });
    gsap.to(this.glow, { alpha: 0, duration: 0.5 });
  }

  update(dt: number): void {
    this.time += dt;
    const W = ReactorMeter.W, H = ReactorMeter.H;
    const g = this.liquid;
    g.clear();
    const lvl = this.shown;
    const top = H / 2 - (H - 8) * lvl;
    if (lvl > 0.001) {
      g.moveTo(-W / 2, top + Math.sin(this.time * 4) * 3);
      for (let x = -W / 2; x <= W / 2; x += 7) g.lineTo(x, top + Math.sin(this.time * 4 + x * 0.12) * 3);
      g.lineTo(W / 2, H / 2).lineTo(-W / 2, H / 2).closePath();
      g.fill(this.liquidFill);
    }
    for (let i = 0; i < this.bubbles.length; i++) {
      const b = this.bubbles[i];
      const u = (this.time * (0.25 + (i % 4) * 0.08) + i * 0.137) % 1;
      b.x = Math.sin(i * 3.1 + this.time * 2) * (W / 2 - 14);
      b.y = H / 2 - u * (H - 8) * lvl;
      b.visible = lvl > 0.02;
    }
  }
}

/** Anzeige in den Freispielen: verbleibende Freispiele + Summenmultiplikator. */
export class FreeSpinsPanel extends Container {
  readonly spinsText: Text;
  readonly multText: Text;
  readonly multAnchor = new Container();
  private mult = 0;

  constructor() {
    super();
    const p1 = plaque(250, 110, 0x3dd6ff);
    const l1 = new Text({ text: 'FREISPIELE', style: { fontFamily: FONT, fontSize: 22, fontWeight: '900', fill: 0x9feaff, letterSpacing: 3 } });
    l1.anchor.set(0.5);
    l1.y = -30;
    this.spinsText = new Text({ text: '0 / 10', style: { fontFamily: FONT, fontSize: 46, fontWeight: '900', fill: 0xffffff, stroke: { color: 0x05223a, width: 6 } } });
    this.spinsText.anchor.set(0.5);
    this.spinsText.y = 14;
    const top = new Container();
    top.addChild(p1, l1, this.spinsText);
    top.y = -80;

    const p2 = plaque(250, 130, 0xff7ae0);
    const l2 = new Text({ text: 'MULTIPLIKATOR', style: { fontFamily: FONT, fontSize: 20, fontWeight: '900', fill: 0xffb3f0, letterSpacing: 2 } });
    l2.anchor.set(0.5);
    l2.y = -38;
    this.multText = new Text({ text: '–', style: { fontFamily: FONT, fontSize: 60, fontWeight: '900', fill: 0xfff27a, stroke: { color: 0x3a0a3a, width: 8 }, dropShadow: { color: 0xff7ae0, alpha: 0.8, blur: 12, distance: 0, angle: 0 } } });
    this.multText.anchor.set(0.5);
    this.multText.y = 14;
    const bottom = new Container();
    bottom.addChild(p2, l2, this.multText, this.multAnchor);
    this.multAnchor.y = 14;
    bottom.y = 60;
    this.addChild(top, bottom);
  }

  setSpins(n: number, total: number, pulse = false): void {
    this.spinsText.text = `${n} / ${total}`;
    if (pulse) gsap.fromTo(this.spinsText.scale, { x: 1.5, y: 1.5 }, { x: 1, y: 1, duration: 0.5, ease: 'back.out(3)' });
  }

  setMultiplier(n: number, animate = false): void {
    const from = this.mult;
    this.mult = n;
    if (!animate || n === from) {
      this.multText.text = n > 0 ? `×${n}` : '–';
      return;
    }
    const o = { v: from };
    gsap.to(o, { v: n, duration: 0.35, ease: 'power1.out', onUpdate: () => (this.multText.text = `×${Math.round(o.v)}`) });
    gsap.fromTo(this.multText.scale, { x: 1.6, y: 1.6 }, { x: 1, y: 1, duration: 0.5, ease: 'back.out(3)' });
  }
}
