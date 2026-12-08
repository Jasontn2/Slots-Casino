import { gsap } from 'gsap';
import { Container, FillGradient, Graphics, Text, type TextStyleOptions } from 'pixi.js';
import { BIG_WIN_TIERS } from '../config/math';
import { FONT } from './Panels';
import { Particles } from './Particles';
import { hexa, type TextureBank } from './textures';

export interface OverlaySound {
  play(name: string, opts?: { rate?: number; volume?: number }): unknown;
  startLoop(name: string, volume?: number): void;
  stopLoop(name: string): void;
  duck(on: boolean): void;
}

export interface WinPresentation {
  cents: number;
  betCents: number;
  format: (cents: number) => string;
  /** Überschrift über dem Betrag (z. B. beim Freispiel-Abschluss) */
  header?: string;
  /** auch unterhalb der Big-Win-Schwelle anzeigen (Abschluss-Screen) */
  always?: boolean;
  maxWin?: boolean;
}

const TIER_COLORS = [
  [0xffe36b, 0xff9a1a],
  [0x7fe9ff, 0x3d7bff],
  [0xff9cf2, 0xb44dff],
  [0xa6ff6b, 0x1ad6a0],
];

function bigStyle(size: number, c1: number, c2: number, stroke = 0x1a0b3a): TextStyleOptions {
  return {
    fontFamily: FONT,
    fontSize: size,
    fontWeight: '900',
    align: 'center',
    fill: new FillGradient({
      type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, textureSpace: 'local',
      colorStops: [{ offset: 0, color: hexa(0xffffff) }, { offset: 0.35, color: hexa(c1) }, { offset: 1, color: hexa(c2) }],
    }),
    stroke: { color: stroke, width: Math.round(size / 7), join: 'round' },
    dropShadow: { color: c2, alpha: 0.9, blur: 24, distance: 0, angle: 0 },
    letterSpacing: Math.round(size / 18),
  };
}

/**
 * Vollbild-Ebene über dem Spiel: Big Wins, Freispiel-Intro/-Retrigger/-Abschluss, Blitz.
 */
export class Overlays extends Container {
  private readonly dim = new Graphics();
  private readonly flashG = new Graphics();
  readonly rain: Particles;
  private readonly content = new Container();
  private readonly rays = new Graphics();
  private readonly tierTexts: Text[];
  private readonly headerText: Text;
  private readonly amountText: Text;
  private readonly hintText: Text;
  private w = 1;
  private h = 1;
  private raining = 0;
  private rainAcc = 0;
  private tapResolve: (() => void) | null = null;
  private skipFn: (() => void) | null = null;
  private time = 0;
  /** Bildschirm wackeln lassen (wird von der Szene gesetzt) */
  shake: (strength: number, duration: number) => void = () => {};

  constructor(private readonly bank: TextureBank, private readonly sound: OverlaySound) {
    super();
    this.rain = new Particles(bank);
    this.rain.maxParticles = 600;
    this.tierTexts = BIG_WIN_TIERS.map((t, i) => {
      const tx = new Text({ text: t.name, style: bigStyle(120, TIER_COLORS[i][0], TIER_COLORS[i][1]) });
      tx.anchor.set(0.5);
      tx.visible = false;
      return tx;
    });
    this.headerText = new Text({ text: '', style: bigStyle(64, 0xffe36b, 0xff7ae0) });
    this.headerText.anchor.set(0.5);
    this.amountText = new Text({
      text: '',
      style: {
        fontFamily: FONT, fontSize: 110, fontWeight: '900', fill: 0xffffff,
        stroke: { color: 0x3a1a00, width: 12, join: 'round' },
        dropShadow: { color: 0xffb21a, alpha: 0.9, blur: 22, distance: 0, angle: 0 },
      },
    });
    this.amountText.anchor.set(0.5);
    this.hintText = new Text({ text: '', style: { fontFamily: FONT, fontSize: 30, fontWeight: '800', fill: 0xd9c8ff, letterSpacing: 2 } });
    this.hintText.anchor.set(0.5);
    this.rays.blendMode = 'add';
    this.content.addChild(this.rays, ...this.tierTexts, this.headerText, this.amountText, this.hintText);
    this.addChild(this.dim, this.rain, this.content, this.flashG);
    this.visible = true;
    this.dim.alpha = 0;
    this.content.visible = false;
    this.flashG.alpha = 0;
    this.dim.eventMode = 'none';
    this.drawRays();
  }

  private drawRays(): void {
    const g = this.rays;
    g.clear();
    for (let i = 0; i < 16; i++) {
      const a0 = (i / 16) * Math.PI * 2;
      const a1 = a0 + Math.PI / 32;
      g.moveTo(0, 0).lineTo(Math.cos(a0) * 1400, Math.sin(a0) * 1400).lineTo(Math.cos(a1) * 1400, Math.sin(a1) * 1400).closePath().fill({ color: 0xffe9a0, alpha: 0.08 });
    }
    g.alpha = 0;
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.dim.clear().rect(0, 0, w, h).fill({ color: 0x05030f, alpha: 0.78 });
    this.flashG.clear().rect(0, 0, w, h).fill(0xffffff);
    this.content.position.set(w / 2, h / 2);
    const s = Math.min(w / 1100, h / 900);
    this.content.scale.set(s);
  }

  /** Funkenregen in Bildschirmmitte */
  sparkle(): void {
    this.rain.burst('sparks', this.w / 2, this.h / 2, 0xffe36b, 0xffffff, 3);
    this.rain.burst('glitter', this.w / 2, this.h / 2, 0xffe36b, 0xffffff, 3);
  }

  get active(): boolean {
    return this.content.visible;
  }

  /** Bildschirm/Tap: überspringen bzw. schließen */
  tap(): boolean {
    if (this.skipFn) {
      this.skipFn();
      return true;
    }
    if (this.tapResolve) {
      const r = this.tapResolve;
      this.tapResolve = null;
      r();
      return true;
    }
    return false;
  }

  async flash(duration = 0.5, peak = 1): Promise<void> {
    gsap.killTweensOf(this.flashG);
    this.flashG.alpha = peak;
    await new Promise<void>((r) => gsap.to(this.flashG, { alpha: 0, duration, ease: 'power2.out', onComplete: r }));
  }

  private show(dimAlpha = 1): void {
    this.content.visible = true;
    this.dim.eventMode = 'static';
    gsap.killTweensOf(this.dim);
    gsap.to(this.dim, { alpha: dimAlpha, duration: 0.3 });
    for (const t of this.tierTexts) t.visible = false;
    this.headerText.visible = false;
    this.amountText.visible = false;
    this.hintText.visible = false;
    this.content.alpha = 1;
  }

  private async hide(): Promise<void> {
    this.raining = 0;
    this.dim.eventMode = 'none';
    await new Promise<void>((r) => {
      gsap.to(this.content, { alpha: 0, duration: 0.35 });
      gsap.to(this.rays, { alpha: 0, duration: 0.35 });
      gsap.to(this.dim, { alpha: 0, duration: 0.4, onComplete: r });
    });
    this.content.visible = false;
  }

  /** wartet auf Tap oder Timeout */
  private waitTap(timeout: number): Promise<void> {
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        this.tapResolve = null;
        resolve();
      };
      this.tapResolve = finish;
      gsap.delayedCall(timeout, finish);
    });
  }

  private punch(t: Text, from = 2.2): void {
    gsap.killTweensOf(t.scale);
    t.visible = true;
    t.alpha = 1;
    gsap.fromTo(t.scale, { x: from, y: from }, { x: 1, y: 1, duration: 0.55, ease: 'back.out(2.2)' });
  }

  /** Gibt die Big-Win-Stufe (−1 = keine) für einen Gewinn zurück. */
  static tierFor(cents: number, betCents: number): number {
    let tier = -1;
    BIG_WIN_TIERS.forEach((t, i) => {
      if (cents >= t.min * betCents) tier = i;
    });
    return tier;
  }

  /**
   * Big-Win-Präsentation: Betrag zählt hoch, Stufen bauen sich nacheinander auf.
   * Antippen springt ans Ende, zweites Antippen schließt.
   */
  async presentWin(p: WinPresentation): Promise<void> {
    const finalTier = Overlays.tierFor(p.cents, p.betCents);
    if (finalTier < 0 && !p.always) return;
    this.show();
    this.sound.duck(true);
    const yAmount = 70;
    if (p.header) {
      this.headerText.text = p.header;
      this.headerText.y = -230;
      this.punch(this.headerText, 1.6);
    }
    this.amountText.y = yAmount;
    this.amountText.text = p.format(0);
    this.amountText.visible = true;
    this.amountText.scale.set(1);
    gsap.to(this.rays, { alpha: 1, duration: 0.6 });

    let tier = -1;
    const setTier = (t: number) => {
      if (t <= tier) return;
      for (let i = 0; i < this.tierTexts.length; i++) this.tierTexts[i].visible = false;
      tier = t;
      const tx = this.tierTexts[t];
      tx.y = p.header ? -110 : -90;
      this.punch(tx);
      this.raining = t + 1;
      this.sound.play(`bigwin${t}`);
      this.shake(8 + t * 6, 0.5 + t * 0.15);
      this.rain.burst('sparks', this.w / 2, this.h / 2, 0xffe36b, 0xffffff, 3);
      gsap.fromTo(this.amountText.scale, { x: 1.25, y: 1.25 }, { x: 1, y: 1, duration: 0.4, ease: 'back.out(3)' });
    };

    const tiersReached = Math.max(0, finalTier + 1);
    const duration = finalTier < 0 ? 2 : 2.6 + tiersReached * 2.1;
    const counter = { v: 0 };
    this.sound.startLoop('countLoop', 0.7);
    await new Promise<void>((resolve) => {
      const tween = gsap.to(counter, {
        v: p.cents,
        duration,
        ease: 'power1.inOut',
        onUpdate: () => {
          this.amountText.text = p.format(Math.round(counter.v));
          const t = Overlays.tierFor(counter.v, p.betCents);
          if (t > tier) setTier(t);
        },
        onComplete: () => {
          this.amountText.text = p.format(p.cents);
          if (finalTier > tier) setTier(finalTier);
          resolve();
        },
      });
      this.skipFn = () => tween.progress(1);
    });
    this.skipFn = null;
    this.sound.stopLoop('countLoop');
    if (finalTier < 0) this.sound.play('fsEnd');
    gsap.fromTo(this.amountText.scale, { x: 1.35, y: 1.35 }, { x: 1, y: 1, duration: 0.6, ease: 'elastic.out(1, 0.4)' });
    if (p.maxWin) {
      this.hintText.text = 'MAX WIN ERREICHT!';
      this.hintText.style.fill = 0xffe36b;
      this.sound.play('maxWin');
    } else {
      this.hintText.text = 'Tippen zum Fortfahren';
      this.hintText.style.fill = 0xd9c8ff;
    }
    this.hintText.y = 230;
    this.hintText.visible = true;
    this.hintText.alpha = 0;
    gsap.to(this.hintText, { alpha: 1, duration: 0.4, delay: 0.3 });
    await this.waitTap(finalTier >= 2 ? 4 : 3);
    this.sound.duck(false);
    await this.hide();
  }

  /** Freispiel-Intro mit Countdown; Tippen startet sofort. */
  async freeSpinsIntro(count: number): Promise<void> {
    this.show();
    this.raining = 1;
    this.headerText.text = `${count}`;
    this.headerText.style = bigStyle(220, 0xffe36b, 0xff5ad9);
    this.headerText.y = -110;
    this.punch(this.headerText, 3);
    this.amountText.style.fontSize = 90;
    this.amountText.text = 'FREISPIELE';
    this.amountText.y = 60;
    this.punch(this.amountText, 1.8);
    this.hintText.y = 210;
    this.hintText.visible = true;
    this.hintText.style.fill = 0xd9c8ff;
    gsap.to(this.rays, { alpha: 1, duration: 0.6 });
    for (let s = 5; s >= 1; s--) {
      this.hintText.text = `Tippen zum Starten  ·  ${s}`;
      let tapped = false;
      await Promise.race([
        new Promise<void>((r) => gsap.delayedCall(1, r)),
        new Promise<void>((r) => {
          this.tapResolve = () => {
            tapped = true;
            r();
          };
        }),
      ]);
      this.tapResolve = null;
      if (tapped) break;
    }
    this.sound.play('click');
    this.headerText.style = bigStyle(64, 0xffe36b, 0xff7ae0);
    this.amountText.style.fontSize = 110;
    await this.hide();
  }

  /** Kurze Einblendung, z. B. "+5 FREISPIELE" */
  async banner(title: string, subtitle = '', seconds = 1.8): Promise<void> {
    this.show(0.55);
    this.raining = 1;
    this.headerText.text = title;
    this.headerText.y = -20;
    this.punch(this.headerText, 2.5);
    if (subtitle) {
      this.hintText.text = subtitle;
      this.hintText.y = 70;
      this.hintText.visible = true;
      this.hintText.alpha = 1;
    }
    gsap.to(this.rays, { alpha: 0.7, duration: 0.4 });
    await this.waitTap(seconds);
    await this.hide();
  }

  update(dt: number): void {
    this.time += dt;
    this.rays.rotation += dt * 0.25;
    if (this.raining > 0) {
      this.rainAcc += dt * (14 + this.raining * 22);
      while (this.rainAcc >= 1) {
        this.rainAcc -= 1;
        const coin = Math.random() < 0.65;
        this.rain.spawn({
          texture: coin ? this.bank.coin : this.bank.gem,
          x: this.w / 2,
          width: this.w * 1.05,
          y: -40,
          count: 1,
          color: coin ? 0xffffff : [0xffffff, 0xbff4ff, 0xffb3f0, 0xa6ff6b][(Math.random() * 4) | 0],
          speed: [200, 420],
          angle: Math.PI / 2,
          spread: 0.5,
          life: [2.2, 3],
          scale: [0.5 * (this.h / 900), 0.95 * (this.h / 900)],
          scaleEnd: 1,
          gravity: 500,
          drag: 0.995,
          spin: coin ? 0 : 6,
          flip: coin ? 9 : 0,
          additive: false,
        });
      }
    }
    this.rain.update(dt);
  }
}
