import { gsap } from 'gsap';
import { Container, FillGradient, Point, Sprite, Text, type Application } from 'pixi.js';
import { SYM } from '../config/math';
import { orbColor } from '../config/symbols';
import { Background } from './Background';
import { BOARD_W, Board } from './Board';
import { Mascot } from './Mascot';
import { FONT, FreeSpinsPanel, ReactorMeter } from './Panels';
import { Overlays, type OverlaySound } from './Overlays';
import { Particles } from './Particles';
import { buildTextures, hexa, type TextureBank } from './textures';

type Orientation = 'landscape' | 'portrait';

interface LayoutSpec {
  w: number;
  h: number;
  board: [number, number];
  title: [number, number];
  win: [number, number];
  meter: [number, number, number];
  mascotBase: [number, number];
  mascotFree: [number, number];
  panel: [number, number];
  info: [number, number];
}

const LAYOUTS: Record<Orientation, LayoutSpec> = {
  landscape: {
    w: 1560,
    h: 1000,
    board: [330, 190],
    title: [780, 52],
    win: [780, 136],
    meter: [170, 555, 0],
    mascotBase: [1390, 560],
    mascotFree: [1390, 800],
    panel: [1390, 400],
    info: [780, 975],
  },
  portrait: {
    w: 1000,
    h: 1560,
    board: [50, 560],
    title: [500, 170],
    win: [500, 250],
    meter: [500, 1390, -Math.PI / 2],
    mascotBase: [500, 420],
    mascotFree: [790, 420],
    panel: [290, 420],
    info: [500, 1475],
  },
};

/**
 * Szene: Hintergrund (Bildschirm) → Spielbereich (skaliert, mit Shake/Zoom-Kamera) → Overlays (Bildschirm).
 */
export class Scene {
  readonly bank: TextureBank;
  readonly background: Background;
  /** Layout-Skalierung */
  readonly root = new Container();
  /** Wackeln */
  private readonly shaker = new Container();
  /** Zoom */
  readonly camera = new Container();
  readonly board: Board;
  readonly title: Text;
  readonly winText: Text;
  readonly chainText: Text;
  readonly infoText: Text;
  readonly mascot: Mascot;
  readonly meter: ReactorMeter;
  readonly fsPanel: FreeSpinsPanel;
  readonly fx: Particles;
  readonly overlays: Overlays;
  orientation: Orientation = 'landscape';
  private spec: LayoutSpec = LAYOUTS.landscape;
  private winShown = 0;
  private winTween: gsap.core.Tween | null = null;
  private formatter: (cents: number) => string = (c) => (c / 100).toFixed(2);
  private shakeStrength = 0;
  private shakeTime = 0;
  private freeMode = false;
  private readonly winFillNormal: FillGradient;

  constructor(private readonly app: Application, sound: OverlaySound) {
    this.bank = buildTextures(app.renderer);
    this.background = new Background(app.renderer, this.bank.glow);
    this.board = new Board(this.bank);
    this.mascot = new Mascot(this.bank.glow, this.bank.dot);
    this.meter = new ReactorMeter(this.bank.glow, this.bank.dot);
    this.fsPanel = new FreeSpinsPanel();
    this.fsPanel.visible = false;
    this.fx = new Particles(this.bank);

    this.title = new Text({
      text: 'ELEMENTAL RUSH',
      style: {
        fontFamily: FONT,
        fontSize: 66,
        fontWeight: '900',
        letterSpacing: 6,
        fill: new FillGradient({
          type: 'linear', start: { x: 0, y: 0 }, end: { x: 1, y: 0 }, textureSpace: 'local',
          colorStops: [{ offset: 0, color: hexa(0xffd23a) }, { offset: 0.5, color: hexa(0xff5ad9) }, { offset: 1, color: hexa(0x3dd6ff) }],
        }),
        stroke: { color: 0x1a0b4a, width: 8, join: 'round' },
        dropShadow: { color: 0x8f6bff, alpha: 0.8, blur: 18, distance: 0, angle: 0 },
      },
    });
    this.title.anchor.set(0.5);

    this.winFillNormal = new FillGradient({
      type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, textureSpace: 'local',
      colorStops: [{ offset: 0, color: hexa(0xffffff) }, { offset: 0.4, color: hexa(0xffe36b) }, { offset: 1, color: hexa(0xff9a1a) }],
    });
    this.winText = new Text({
      text: '',
      style: {
        fontFamily: FONT, fontSize: 60, fontWeight: '900', fill: this.winFillNormal,
        stroke: { color: 0x3a1a00, width: 8, join: 'round' },
        dropShadow: { color: 0xffa31a, alpha: 0.7, blur: 14, distance: 0, angle: 0 },
      },
    });
    this.winText.anchor.set(0.5);

    this.chainText = new Text({
      text: '',
      style: {
        fontFamily: FONT, fontSize: 34, fontWeight: '900', fill: 0x7fe9ff,
        stroke: { color: 0x05223a, width: 6, join: 'round' },
        dropShadow: { color: 0x3dd6ff, alpha: 0.8, blur: 10, distance: 0, angle: 0 },
      },
    });
    this.chainText.anchor.set(0.5);
    this.chainText.alpha = 0;

    this.infoText = new Text({
      text: '',
      style: { fontFamily: FONT, fontSize: 30, fontWeight: '800', fill: 0xe9e3ff, stroke: { color: 0x120a3a, width: 6 } },
    });
    this.infoText.anchor.set(0.5);

    this.camera.addChild(this.title, this.meter, this.fsPanel, this.mascot, this.board, this.fx, this.winText, this.chainText, this.infoText);
    this.shaker.addChild(this.camera);
    this.root.addChild(this.shaker);
    this.overlays = new Overlays(this.bank, sound);
    this.overlays.shake = (s, d) => this.shake(s, d);
    app.stage.addChild(this.background, this.root, this.overlays);

    app.stage.eventMode = 'static';
    app.stage.on('globalpointermove', (e) => {
      const w = app.screen.width, h = app.screen.height;
      this.background.setPointer((e.global.x / w) * 2 - 1, (e.global.y / h) * 2 - 1);
    });

    app.ticker.add((t) => {
      const raw = Math.min(0.05, t.deltaMS / 1000);
      const dt = raw * gsap.globalTimeline.timeScale();
      this.background.update(raw);
      this.board.update(dt);
      this.mascot.update(raw);
      this.meter.update(raw);
      this.fx.update(dt);
      this.overlays.update(raw);
      if (this.shakeTime > 0) {
        this.shakeTime -= raw;
        const s = this.shakeStrength * Math.max(0, Math.min(1, this.shakeTime * 3));
        this.shaker.position.set((Math.random() - 0.5) * 2 * s, (Math.random() - 0.5) * 2 * s);
        if (this.shakeTime <= 0) this.shaker.position.set(0, 0);
      }
    });
  }

  setFormatter(f: (cents: number) => string): void {
    this.formatter = f;
  }

  /** Layout an Bildschirm anpassen. `bottomReserved` = Höhe der DOM-Steuerleiste. */
  layout(bottomReserved: number): void {
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    this.background.resize(w, h);
    this.overlays.resize(w, h);
    const availH = Math.max(200, h - bottomReserved);
    const sL = Math.min(w / LAYOUTS.landscape.w, availH / LAYOUTS.landscape.h);
    const sP = Math.min(w / LAYOUTS.portrait.w, availH / LAYOUTS.portrait.h);
    this.orientation = sP > sL * 1.08 ? 'portrait' : 'landscape';
    const spec = (this.spec = LAYOUTS[this.orientation]);
    const s = this.orientation === 'portrait' ? sP : sL;
    this.root.scale.set(s);
    this.root.position.set((w - spec.w * s) / 2, Math.max(0, (availH - spec.h * s) / 2));
    this.board.position.set(...spec.board);
    this.title.position.set(...spec.title);
    this.winText.position.set(...spec.win);
    this.chainText.position.set(spec.board[0] + BOARD_W - 110, spec.win[1]);
    this.infoText.position.set(...spec.info);
    this.meter.position.set(spec.meter[0], spec.meter[1]);
    this.meter.rotation = spec.meter[2];
    this.meter.scale.set(this.orientation === 'portrait' ? 0.75 : 1);
    this.meter.showCaption(this.orientation !== 'portrait');
    this.fsPanel.position.set(...spec.panel);
    this.fsPanel.scale.set(this.orientation === 'portrait' ? 0.95 : 1);
    this.placeMascot(false);
  }

  private placeMascot(animate: boolean): void {
    const [x, y] = this.freeMode ? this.spec.mascotFree : this.spec.mascotBase;
    const sc = this.orientation === 'portrait' ? 1 : 1.25;
    gsap.killTweensOf(this.mascot.position);
    this.mascot.scale.set(sc);
    if (animate) gsap.to(this.mascot.position, { x, y, duration: 0.8, ease: 'power2.inOut' });
    else this.mascot.position.set(x, y);
  }

  setFreeMode(on: boolean): void {
    this.freeMode = on;
    this.fsPanel.visible = on;
    this.background.setMode(on ? 'free' : 'base');
    this.meter.setLabel(on ? 'RETRIGGER' : 'REAKTOR');
    this.placeMascot(true);
    if (on) {
      this.fsPanel.alpha = 0;
      gsap.to(this.fsPanel, { alpha: 1, duration: 0.6 });
    }
  }

  // ───────────── Kamera ─────────────

  shake(strength: number, duration: number): void {
    this.shakeStrength = Math.max(this.shakeStrength * (this.shakeTime > 0 ? 1 : 0), strength);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  /** Zoomt auf einen Punkt in Spielbereich-Koordinaten. */
  zoomTo(x: number, y: number, scale: number, duration: number): Promise<void> {
    return new Promise((resolve) => {
      const cam = this.camera;
      // Pivot so verschieben, dass sich nichts sichtbar bewegt
      const gx = cam.x + (x - cam.pivot.x) * cam.scale.x;
      const gy = cam.y + (y - cam.pivot.y) * cam.scale.y;
      cam.pivot.set(x, y);
      cam.position.set(gx, gy);
      gsap.to(cam.scale, { x: scale, y: scale, duration, ease: 'power2.inOut' });
      gsap.to(cam.position, { x: scale === 1 ? x : this.spec.w / 2, y: scale === 1 ? y : this.spec.h / 2, duration, ease: 'power2.inOut', onComplete: resolve });
    });
  }

  resetZoom(duration = 0.6): Promise<void> {
    return new Promise((resolve) => {
      const cam = this.camera;
      gsap.to(cam.scale, { x: 1, y: 1, duration, ease: 'power2.inOut' });
      gsap.to(cam.pivot, { x: 0, y: 0, duration, ease: 'power2.inOut' });
      gsap.to(cam.position, { x: 0, y: 0, duration, ease: 'power2.inOut', onComplete: resolve });
    });
  }

  /** Board-Index → Position im Kamera-Raum */
  cellPoint(i: number): Point {
    const v = this.board.viewAt(i);
    const p = new Point(v ? v.x : 0, v ? v.y : 0);
    return new Point(p.x + this.board.x, p.y + this.board.y);
  }

  // ───────────── Gewinnanzeige ─────────────

  /** Zählt die Gewinnanzeige auf `cents` hoch. Dauer wächst mit dem Gewinn relativ zum Einsatz. */
  rollWinTo(cents: number, betCents: number, onTick?: () => void): Promise<void> {
    this.winTween?.kill();
    const from = this.winShown;
    const ratio = (cents - from) / Math.max(1, betCents);
    const duration = Math.min(3, 0.35 + Math.sqrt(Math.max(0, ratio)) * 0.4);
    const obj = { v: from };
    this.winText.visible = true;
    let last = 0;
    return new Promise((resolve) => {
      this.winTween = gsap.to(obj, {
        v: cents,
        duration,
        ease: 'power1.out',
        onUpdate: () => {
          this.setWinText(Math.round(obj.v));
          const now = performance.now();
          if (onTick && now - last > 70) {
            last = now;
            onTick();
          }
        },
        onComplete: () => {
          this.setWinText(cents);
          resolve();
        },
        onInterrupt: () => resolve(),
      });
      gsap.fromTo(this.winText.scale, { x: 1.12, y: 1.12 }, { x: 1, y: 1, duration: 0.35, ease: 'back.out(3)' });
    });
  }

  /** Rollup sofort beenden (Antippen überspringt). */
  skipRollup(): void {
    if (this.winTween && this.winTween.isActive()) this.winTween.progress(1);
  }

  /** Ehrliche Anzeige: Gewinne unter dem Einsatz neutral (weiß, ohne Glow). */
  setWinTone(neutral: boolean): void {
    const st = this.winText.style;
    st.fill = neutral ? 0xe9e3ff : this.winFillNormal;
    st.fontSize = neutral ? 46 : 60;
    st.dropShadow = neutral ? false : { color: 0xffa31a, alpha: 0.7, blur: 14, distance: 0, angle: 0 };
  }

  setWinLabel(text: string): void {
    this.winTween?.kill();
    this.winText.text = text;
  }

  private setWinText(cents: number): void {
    this.winShown = cents;
    this.winText.text = cents > 0 ? this.formatter(cents) : '';
  }

  get shownWin(): number {
    return this.winShown;
  }

  resetWin(): void {
    this.winTween?.kill();
    this.setWinText(0);
    this.setWinTone(false);
    this.chainText.alpha = 0;
  }

  showChain(n: number): void {
    if (n < 2) return;
    this.chainText.text = `KETTE ×${n}`;
    gsap.killTweensOf(this.chainText);
    gsap.killTweensOf(this.chainText.scale);
    this.chainText.alpha = 1;
    this.chainText.style.fontSize = Math.min(52, 30 + n * 3);
    gsap.fromTo(this.chainText.scale, { x: 1.7, y: 1.7 }, { x: 1, y: 1, duration: 0.4, ease: 'back.out(2.5)' });
  }

  hideChain(): void {
    gsap.to(this.chainText, { alpha: 0, duration: 0.4 });
  }

  setInfo(text: string): void {
    this.infoText.text = text;
  }

  // ───────────── Orb-Flug ─────────────

  /**
   * Alle Orbs fliegen nacheinander mit Leuchtspur in die Multiplikator-Anzeige.
   * `onArrive(value)` wird bei jeder Ankunft aufgerufen.
   */
  async flyOrbs(orbs: { index: number; value: number }[], onLaunch: () => void, onArrive: (value: number) => void): Promise<void> {
    const target = this.fsPanel.multAnchor.getGlobalPosition();
    const tLocal = this.camera.toLocal(target);
    const flights: Promise<void>[] = [];
    orbs.forEach((orb, k) => {
      const view = this.board.viewAt(orb.index);
      if (!view) return;
      const start = this.camera.toLocal(view.getGlobalPosition());
      const s = new Sprite(this.bank.symbols[SYM.ORB].frames[0]);
      s.anchor.set(0.5);
      s.tint = orbColor(orb.value);
      s.scale.set(0.8);
      s.position.copyFrom(start);
      s.visible = false;
      this.camera.addChild(s);
      const col = orbColor(orb.value);
      const ctrl = { x: (start.x + tLocal.x) / 2 + (Math.random() - 0.5) * 200, y: Math.min(start.y, tLocal.y) - 220 };
      const prog = { u: 0 };
      flights.push(
        new Promise<void>((resolve) => {
          gsap.to(prog, {
            u: 1,
            duration: 0.75,
            delay: k * 0.28,
            ease: 'power2.in',
            onStart: () => {
              s.visible = true;
              view.highlight = 1;
              onLaunch();
            },
            onUpdate: () => {
              const u = prog.u;
              const x = (1 - u) * (1 - u) * start.x + 2 * (1 - u) * u * ctrl.x + u * u * tLocal.x;
              const y = (1 - u) * (1 - u) * start.y + 2 * (1 - u) * u * ctrl.y + u * u * tLocal.y;
              s.position.set(x, y);
              s.scale.set(0.8 - u * 0.35);
              this.fx.spawn({ texture: this.bank.dot, x, y, count: 3, color: [col, 0xffffff], speed: [0, 40], life: [0.25, 0.5], scale: [0.5, 1], scaleEnd: 0.1, radius: 10 });
            },
            onComplete: () => {
              s.destroy();
              this.fx.burst('sparks', tLocal.x, tLocal.y, col, 0xffffff, 2);
              onArrive(orb.value);
              resolve();
            },
          });
        }),
      );
    });
    await Promise.all(flights);
  }
}
