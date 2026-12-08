import { gsap } from 'gsap';
import { Container, FillGradient, Graphics, Sprite, type Texture } from 'pixi.js';
import { hexa } from './textures';

export type Mood = 'idle' | 'happy' | 'excited' | 'nervous' | 'neutral';

/**
 * "Atomi" – ein lebendiges, freundliches Atom, das auf das Spielgeschehen reagiert.
 */
export class Mascot extends Container {
  private readonly rig = new Container();
  private readonly float = new Container();
  private readonly glow: Sprite;
  private readonly body = new Graphics();
  private readonly face = new Graphics();
  private readonly orbits = new Graphics();
  private readonly electrons: Sprite[] = [];
  private mood: Mood = 'idle';
  private time = Math.random() * 10;
  private blinkT = 2;
  private blinking = 0;
  private look = { x: 0, y: 0 };
  private speed = 1;
  private moodTimer: gsap.core.Tween | null = null;

  constructor(glowTex: Texture, dotTex: Texture) {
    super();
    this.glow = new Sprite(glowTex);
    this.glow.anchor.set(0.5);
    this.glow.tint = 0xff7ae0;
    this.glow.blendMode = 'add';
    this.glow.scale.set(2.2);
    this.glow.alpha = 0.35;

    // Körper: glänzender Kern
    this.body.circle(0, 0, 62).fill(new FillGradient({
      type: 'radial', center: { x: 0.38, y: 0.32 }, innerRadius: 0, outerCenter: { x: 0.5, y: 0.5 }, outerRadius: 0.62,
      colorStops: [{ offset: 0, color: hexa(0xffd6f6) }, { offset: 0.35, color: hexa(0xff6fd8) }, { offset: 1, color: hexa(0x7a1fa8) }],
      textureSpace: 'local',
    }));
    this.body.circle(0, 0, 62).stroke({ width: 4, color: 0xffffff, alpha: 0.85 });
    // Protonen/Neutronen-Bläschen als "Wangen"/Textur
    for (const [x, y, r, c] of [[-34, 22, 12, 0xff9ee8], [36, 20, 12, 0xff9ee8], [-10, -44, 9, 0xb57aff], [26, -38, 7, 0xb57aff]] as const) {
      this.body.circle(x, y, r).fill({ color: c, alpha: 0.55 });
    }
    this.body.ellipse(-22, -30, 16, 8).fill({ color: 0xffffff, alpha: 0.55 });

    for (let i = 0; i < 3; i++) {
      const e = new Sprite(dotTex);
      e.anchor.set(0.5);
      e.blendMode = 'add';
      e.tint = [0x7fe9ff, 0xfff27a, 0xa6ff6b][i];
      e.scale.set(0.9);
      this.electrons.push(e);
    }
    this.drawOrbits();
    this.rig.addChild(this.orbits, this.body, this.face, ...this.electrons);
    this.float.addChild(this.glow, this.rig);
    this.addChild(this.float);
    this.drawFace();
  }

  private drawOrbits(): void {
    const g = this.orbits;
    g.clear();
    for (const a of [-0.5, 0.5, Math.PI / 2]) {
      const pts: number[] = [];
      for (let i = 0; i < 48; i++) {
        const t = (i / 48) * Math.PI * 2;
        const x = Math.cos(t) * 100, y = Math.sin(t) * 30;
        pts.push(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a));
      }
      g.poly(pts).stroke({ width: 3, color: 0xd9c8ff, alpha: 0.45 });
    }
  }

  private drawFace(): void {
    const g = this.face;
    g.clear();
    const m = this.mood;
    const lx = this.look.x * 4, ly = this.look.y * 3;
    const eyeY = -6;
    for (const ex of [-21, 21]) {
      if (this.blinking > 0 && m !== 'excited') {
        g.moveTo(ex - 10, eyeY).quadraticCurveTo(ex, eyeY + 5, ex + 10, eyeY).stroke({ width: 4, color: 0x2a0a3a, cap: 'round' });
        continue;
      }
      if (m === 'happy') {
        // fröhliche Bogen-Augen
        g.moveTo(ex - 11, eyeY + 3).quadraticCurveTo(ex, eyeY - 12, ex + 11, eyeY + 3).stroke({ width: 5, color: 0x2a0a3a, cap: 'round' });
        continue;
      }
      if (m === 'excited') {
        // Sternaugen
        const s = 13, k = 4;
        g.poly([ex, eyeY - s, ex + k, eyeY - k, ex + s, eyeY, ex + k, eyeY + k, ex, eyeY + s, ex - k, eyeY + k, ex - s, eyeY, ex - k, eyeY - k]).fill(0xfff27a);
        g.poly([ex, eyeY - s, ex + k, eyeY - k, ex + s, eyeY, ex + k, eyeY + k, ex, eyeY + s, ex - k, eyeY + k, ex - s, eyeY, ex - k, eyeY - k]).stroke({ width: 2, color: 0x2a0a3a });
        continue;
      }
      const r = m === 'nervous' ? 14 : 12;
      g.ellipse(ex, eyeY, r, r * 1.1).fill(0xffffff);
      g.ellipse(ex, eyeY, r, r * 1.1).stroke({ width: 2, color: 0x2a0a3a });
      g.circle(ex + lx, eyeY + ly + 1, m === 'nervous' ? 4 : 6).fill(0x2a0a3a);
      g.circle(ex + lx - 2, eyeY + ly - 2, 2).fill(0xffffff);
    }
    // Mund
    switch (m) {
      case 'happy':
        g.moveTo(-18, 18).quadraticCurveTo(0, 42, 18, 18).closePath().fill(0x5a0f3a);
        g.moveTo(-18, 18).quadraticCurveTo(0, 42, 18, 18).closePath().stroke({ width: 3, color: 0x2a0a3a, join: 'round' });
        g.ellipse(0, 31, 7, 4).fill(0xff7a9a);
        break;
      case 'excited':
        g.ellipse(0, 26, 14, 16).fill(0x5a0f3a);
        g.ellipse(0, 26, 14, 16).stroke({ width: 3, color: 0x2a0a3a });
        g.ellipse(0, 33, 8, 5).fill(0xff7a9a);
        break;
      case 'nervous':
        g.moveTo(-14, 26).quadraticCurveTo(-7, 20, 0, 26).quadraticCurveTo(7, 32, 14, 26).stroke({ width: 3.5, color: 0x2a0a3a, cap: 'round' });
        // Schweißtropfen
        g.moveTo(46, -30).quadraticCurveTo(54, -16, 46, -12).quadraticCurveTo(38, -16, 46, -30).fill({ color: 0x9fe6ff, alpha: 0.95 });
        break;
      case 'neutral':
        g.moveTo(-10, 24).lineTo(10, 24).stroke({ width: 3.5, color: 0x2a0a3a, cap: 'round' });
        break;
      default:
        g.moveTo(-14, 20).quadraticCurveTo(0, 32, 14, 20).stroke({ width: 4, color: 0x2a0a3a, cap: 'round' });
    }
  }

  setMood(mood: Mood, holdSeconds = 0): void {
    this.moodTimer?.kill();
    this.mood = mood;
    this.speed = mood === 'excited' ? 3.5 : mood === 'happy' ? 2 : mood === 'nervous' ? 1.6 : 1;
    this.drawFace();
    if (holdSeconds > 0) this.moodTimer = gsap.delayedCall(holdSeconds, () => this.setMood('idle'));
  }

  /** Reaktion auf einen Gewinn – Intensität 0..3 */
  cheer(level: number): void {
    if (level <= 0) {
      this.setMood('neutral', 1.5);
      return;
    }
    this.setMood(level >= 2 ? 'excited' : 'happy', level >= 2 ? 4 : 2);
    gsap.killTweensOf(this.rig);
    gsap.killTweensOf(this.rig.scale);
    const jumps = Math.min(3, level);
    const tl = gsap.timeline();
    for (let i = 0; i < jumps; i++) {
      tl.to(this.rig.scale, { x: 1.15, y: 0.85, duration: 0.08 })
        .to(this.rig, { y: -40 - level * 10, duration: 0.22, ease: 'power2.out' }, '>')
        .to(this.rig.scale, { x: 0.92, y: 1.1, duration: 0.22 }, '<')
        .to(this.rig, { y: 0, duration: 0.2, ease: 'power2.in' })
        .to(this.rig.scale, { x: 1, y: 1, duration: 0.3, ease: 'elastic.out(1, 0.4)' });
    }
    if (level >= 2) gsap.fromTo(this.rig, { rotation: 0 }, { rotation: Math.PI * 2, duration: 0.6, ease: 'power2.inOut', delay: 0.1 });
  }

  update(dt: number): void {
    this.time += dt;
    const t = this.time;
    // Atmen / Schweben
    this.body.scale.set(1 + Math.sin(t * 2.2) * 0.02, 1 - Math.sin(t * 2.2) * 0.02);
    this.face.scale.copyFrom(this.body.scale);
    this.float.y = Math.sin(t * 1.4) * 6;
    this.glow.alpha = 0.3 + 0.1 * Math.sin(t * 3) + (this.mood === 'excited' ? 0.25 : 0);
    // Elektronen
    const orb = [-0.5, 0.5, Math.PI / 2];
    for (let i = 0; i < 3; i++) {
      const a = t * (1.6 + i * 0.3) * this.speed + i * 2.1;
      const x = Math.cos(a) * 100, y = Math.sin(a) * 30;
      const r = orb[i];
      const e = this.electrons[i];
      e.position.set(x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r));
      const front = Math.sin(a) > 0;
      e.alpha = front ? 1 : 0.35;
      e.scale.set(front ? 0.95 : 0.6);
    }
    // Blinzeln & Umherschauen
    this.blinkT -= dt;
    if (this.blinkT <= 0) {
      this.blinking = 0.12;
      this.blinkT = 2 + Math.random() * 3;
      if (Math.random() < 0.5) this.look = { x: Math.random() * 2 - 1, y: Math.random() * 2 - 1 };
      this.drawFace();
    }
    if (this.blinking > 0) {
      this.blinking -= dt;
      if (this.blinking <= 0) this.drawFace();
    }
    if (this.mood === 'nervous' && Math.random() < dt * 4) {
      this.look = { x: Math.random() * 2 - 1, y: -0.5 };
      this.drawFace();
    }
  }
}
