import { gsap } from 'gsap';
import { Application, Container, Sprite } from 'pixi.js';
import { AudioManager } from './audio/AudioManager';
import { SYMBOL_COUNT } from './config/math';
import { Game } from './game/Game';
import { Scene } from './render/Scene';
import { Hud } from './ui/Hud';
import { modalOpen } from './ui/Modals';

async function boot(): Promise<void> {
  const stageEl = document.getElementById('stage')!;
  const app = new Application();
  await app.init({
    resizeTo: window,
    background: 0x06051a,
    antialias: true,
    resolution: Math.min(2, window.devicePixelRatio || 1),
    autoDensity: true,
    powerPreference: 'high-performance',
  });
  stageEl.appendChild(app.canvas);

  // GSAP läuft auf seinem eigenen rAF-Ticker; Lag-Smoothing aus, damit Timings stabil bleiben
  gsap.ticker.lagSmoothing(0);

  const audio = new AudioManager();
  const scene = new Scene(app, audio);
  let game: Game | null = null;
  const hud = new Hud(document.getElementById('hud')!, {
    spin: () => game?.spinPressed(),
    betDown: () => game?.changeBet(-1),
    betUp: () => game?.changeBet(1),
    reset: () => game?.resetBalance(),
    autoplay: (n) => game?.startAutoplay(n),
    stopAutoplay: () => game?.stopAutoplay(),
    turbo: () => game?.toggleTurbo(),
    bonusBuy: () => game?.bonusBuyPressed(),
    info: () => game?.showInfo(),
    stats: () => game?.showStats(),
    settings: () => game?.showSettings(),
    mute: () => game?.toggleMute(),
  });
  game = new Game(scene, hud, audio);

  const relayout = () => scene.layout(hud.height);
  window.addEventListener('resize', () => requestAnimationFrame(relayout));
  relayout();

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !modalOpen()) {
      e.preventDefault();
      if (!e.repeat) game?.spinPressed();
    }
  });
  app.canvas.addEventListener('pointerdown', () => game?.tap());

  // Symbolbilder für den Info-Screen (aus denselben vorgerenderten Texturen)
  const images: Record<number, string> = {};
  for (let s = 0; s < SYMBOL_COUNT; s++) {
    const c = new Container();
    const t = scene.bank.symbols[s as keyof typeof scene.bank.symbols];
    c.addChild(new Sprite(t.tile), new Sprite(t.frames[0]));
    if (s === 10) (c.children[1] as Sprite).tint = 0xb44dff;
    images[s] = await app.renderer.extract.base64({ target: c, resolution: 1 });
    c.destroy();
  }
  game.setSymbolImages(images);

  const loading = document.getElementById('loading')!;
  loading.style.opacity = '0';
  setTimeout(() => loading.remove(), 500);

  // Sounds im Hintergrund rendern
  audio.load().catch((err) => console.warn('Audio konnte nicht erzeugt werden:', err));

  setTimeout(() => game?.checkDailyBonus(), 900);

  // Für Debugging/Tests im Browser
  (window as unknown as { __er: unknown }).__er = { app, scene, game, audio, gsap };
}

boot().catch((err) => {
  console.error(err);
  const el = document.getElementById('loading');
  if (el) el.innerHTML = `<div style="padding:24px;text-align:center">Fehler beim Start: ${String(err)}</div>`;
});
