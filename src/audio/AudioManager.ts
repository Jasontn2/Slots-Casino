import { Howl, Howler } from 'howler';
import { SYM, type SymbolId } from '../config/math';
import { renderBaseMusic, renderFreeMusic } from './music';
import { SFX_RECIPES, bigWinRecipe, popRecipe } from './sfx';
import { bufferToWavUrl } from './synth';

export type MusicTrack = 'base' | 'free';

interface Settings {
  music: number;
  sfx: number;
  muted: boolean;
}

const STORE_KEY = 'er.audio';

/**
 * Lädt (rendert) alle Sounds prozedural und spielt sie über Howler ab.
 * Musik und Effekte haben getrennte Lautstärken; Audio startet erst nach der ersten Interaktion.
 */
export class AudioManager {
  private readonly sfx = new Map<string, Howl>();
  private readonly music = new Map<MusicTrack, Howl>();
  private currentTrack: MusicTrack | null = null;
  private wantedTrack: MusicTrack | null = 'base';
  private musicIds = new Map<MusicTrack, number>();
  private unlocked = false;
  private ready = false;
  private loops = new Map<string, number>();
  settings: Settings = { music: 0.5, sfx: 0.8, muted: false };

  constructor() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null');
      if (s) this.settings = { ...this.settings, ...s };
    } catch {
      /* ignorieren */
    }
    Howler.mute(this.settings.muted);
    const unlock = () => {
      if (this.unlocked) return;
      this.unlocked = true;
      const ctx = Howler.ctx;
      if (ctx && ctx.state !== 'running') void ctx.resume();
      this.applyMusic();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  /** Rendert alle Sounds. Läuft im Hintergrund; das Spiel ist schon vorher spielbar. */
  async load(): Promise<void> {
    const jobs: Promise<void>[] = [];
    const add = (name: string, recipe: () => Promise<AudioBuffer>) =>
      jobs.push(recipe().then((b) => void this.sfx.set(name, new Howl({ src: [bufferToWavUrl(b)], format: ['wav'], preload: true }))));
    for (const [name, recipe] of Object.entries(SFX_RECIPES)) add(name, recipe);
    for (let s = 0; s <= SYM.ORB; s++) add(`pop${s}`, popRecipe(s as SymbolId));
    for (let t = 0; t < 4; t++) add(`bigwin${t}`, bigWinRecipe(t));
    // Musik zuletzt (größter Brocken)
    await Promise.all(jobs);
    const [base, free] = await Promise.all([renderBaseMusic(), renderFreeMusic()]);
    this.music.set('base', new Howl({ src: [bufferToWavUrl(base)], format: ['wav'], loop: true, volume: 0 }));
    this.music.set('free', new Howl({ src: [bufferToWavUrl(free)], format: ['wav'], loop: true, volume: 0 }));
    this.ready = true;
    this.applyMusic();
  }

  play(name: string, opts: { rate?: number; volume?: number } = {}): number | null {
    const h = this.sfx.get(name);
    if (!h || !this.unlocked) return null;
    const id = h.play();
    h.volume((opts.volume ?? 1) * this.settings.sfx, id);
    if (opts.rate) h.rate(Math.max(0.5, Math.min(4, opts.rate)), id);
    return id;
  }

  pop(symbol: SymbolId, chain: number): void {
    // jede weitere Kaskade einen Ganzton höher und etwas lauter
    this.play(`pop${symbol}`, { rate: Math.pow(2, (Math.min(chain, 10) - 1) * 2 / 12), volume: Math.min(1, 0.65 + chain * 0.07) });
  }

  startLoop(name: string, volume = 1): void {
    if (this.loops.has(name)) return;
    const h = this.sfx.get(name);
    if (!h || !this.unlocked) return;
    h.loop(true);
    const id = h.play();
    h.volume(volume * this.settings.sfx, id);
    this.loops.set(name, id);
  }

  stopLoop(name: string): void {
    const id = this.loops.get(name);
    const h = this.sfx.get(name);
    if (id !== undefined && h) h.stop(id);
    this.loops.delete(name);
  }

  stop(name: string, id: number | null): void {
    if (id === null) return;
    this.sfx.get(name)?.stop(id);
  }

  setMusic(track: MusicTrack | null): void {
    this.wantedTrack = track;
    this.applyMusic();
  }

  /** Musik kurz absenken (z. B. während Big Wins) */
  duck(on: boolean): void {
    const tr = this.currentTrack;
    if (!tr) return;
    const h = this.music.get(tr)!;
    const id = this.musicIds.get(tr);
    if (id === undefined) return;
    h.fade(h.volume(id) as number, this.settings.music * (on ? 0.35 : 1), 400, id);
  }

  private applyMusic(): void {
    if (!this.ready || !this.unlocked) return;
    if (this.currentTrack === this.wantedTrack) return;
    // sanftes Ausblenden des alten Tracks
    if (this.currentTrack) {
      const old = this.music.get(this.currentTrack)!;
      const oid = this.musicIds.get(this.currentTrack)!;
      old.fade(old.volume(oid) as number, 0, 1200, oid);
      const tr = this.currentTrack;
      setTimeout(() => {
        if (this.currentTrack !== tr) old.stop(oid);
      }, 1300);
    }
    this.currentTrack = this.wantedTrack;
    if (this.currentTrack) {
      const h = this.music.get(this.currentTrack)!;
      const id = h.play();
      h.volume(0, id);
      h.fade(0, this.settings.music, 1500, id);
      this.musicIds.set(this.currentTrack, id);
    }
  }

  setVolumes(music: number, sfx: number): void {
    this.settings.music = music;
    this.settings.sfx = sfx;
    if (this.currentTrack) {
      const id = this.musicIds.get(this.currentTrack);
      if (id !== undefined) this.music.get(this.currentTrack)!.volume(music, id);
    }
    this.save();
  }

  setMuted(m: boolean): void {
    this.settings.muted = m;
    Howler.mute(m);
    this.save();
  }

  private save(): void {
    localStorage.setItem(STORE_KEY, JSON.stringify(this.settings));
  }
}

/** Haptisches Feedback (Vibration API auf dem Handy). */
export function haptic(pattern: number | number[]): void {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch {
      /* nicht unterstützt */
    }
  }
}
