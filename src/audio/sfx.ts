import { SYM, type SymbolId } from '../config/math';
import { bell, midi, noise, renderBuffer, reverb, tone } from './synth';

/** Alle Soundeffekte als Render-Rezepte. */
export const SFX_RECIPES: Record<string, () => Promise<AudioBuffer>> = {
  // ───── UI ─────
  click: () =>
    renderBuffer(0.12, (c, o) => {
      tone(c, o, { type: 'triangle', freq: 1400, freqEnd: 700, dur: 0.06, gain: 0.25 });
      noise(c, o, { dur: 0.02, gain: 0.08, filter: { type: 'highpass', freq: 4000 } });
    }),
  spin: () =>
    renderBuffer(0.45, (c, o) => {
      tone(c, o, { type: 'square', freq: 220, freqEnd: 880, dur: 0.18, gain: 0.12, filter: { type: 'lowpass', freq: 1800 } });
      noise(c, o, { dur: 0.35, attack: 0.02, gain: 0.12, filter: { type: 'bandpass', freq: 800, freqEnd: 5000, q: 1.5 } });
      tone(c, o, { type: 'sine', freq: 90, freqEnd: 50, dur: 0.15, gain: 0.35 });
    }),
  land: () =>
    renderBuffer(0.14, (c, o) => {
      tone(c, o, { type: 'sine', freq: 520, freqEnd: 300, dur: 0.07, gain: 0.25 });
      noise(c, o, { dur: 0.025, gain: 0.09, filter: { type: 'bandpass', freq: 3000, q: 2 } });
    }),
  scatterLand: () =>
    renderBuffer(1.2, (c, o) => {
      const r = reverb(c, o, 1.5, 0.35);
      bell(c, r, midi(84), 0, 1.0, 0.25);
      bell(c, r, midi(91), 0.03, 0.8, 0.12);
      noise(c, r, { dur: 0.4, gain: 0.05, filter: { type: 'highpass', freq: 6000 } });
      tone(c, r, { type: 'sine', freq: 110, freqEnd: 55, dur: 0.25, gain: 0.3 });
    }),
  riser: () =>
    renderBuffer(2.6, (c, o) => {
      noise(c, o, { dur: 2.5, attack: 2.2, gain: 0.22, filter: { type: 'bandpass', freq: 300, freqEnd: 6000, q: 3 } });
      tone(c, o, { type: 'sawtooth', freq: 110, freqEnd: 880, dur: 2.5, attack: 2.2, gain: 0.08, filter: { type: 'lowpass', freq: 600, freqEnd: 5000 } });
      tone(c, o, { type: 'sawtooth', freq: 111.5, freqEnd: 892, dur: 2.5, attack: 2.2, gain: 0.06, filter: { type: 'lowpass', freq: 600, freqEnd: 5000 } });
    }),
  heartbeat: () =>
    renderBuffer(0.6, (c, o) => {
      tone(c, o, { type: 'sine', freq: 70, freqEnd: 40, dur: 0.18, gain: 0.6 });
      tone(c, o, { type: 'sine', freq: 65, freqEnd: 38, start: 0.22, dur: 0.2, gain: 0.45 });
    }),
  tick: () =>
    renderBuffer(0.05, (c, o) => {
      tone(c, o, { type: 'square', freq: 2400, dur: 0.025, gain: 0.08, filter: { type: 'bandpass', freq: 2400, q: 3 } });
    }),
  /** 1-Sekunden-Loop aus Ticks für das Hochzählen */
  countLoop: () =>
    renderBuffer(1, (c, o) => {
      for (let i = 0; i < 16; i++) {
        const t = i / 16;
        tone(c, o, { type: 'square', freq: i % 2 ? 2200 : 2600, start: t, dur: 0.03, gain: 0.05, filter: { type: 'bandpass', freq: 2400, q: 3 } });
      }
    }),
  smallWin: () =>
    renderBuffer(0.9, (c, o) => {
      const r = reverb(c, o, 1.2, 0.25);
      bell(c, r, midi(76), 0, 0.6, 0.2);
      bell(c, r, midi(83), 0.09, 0.7, 0.2);
    }),
  win: () =>
    renderBuffer(1.4, (c, o) => {
      const r = reverb(c, o, 1.5, 0.3);
      [72, 76, 79, 84].forEach((n, i) => bell(c, r, midi(n), i * 0.08, 0.9, 0.18));
    }),
  orbFly: () =>
    renderBuffer(0.8, (c, o) => {
      noise(c, o, { dur: 0.7, attack: 0.35, gain: 0.2, filter: { type: 'bandpass', freq: 600, freqEnd: 4000, q: 2 } });
      tone(c, o, { type: 'sine', freq: 600, freqEnd: 2400, dur: 0.6, attack: 0.3, gain: 0.12, vibrato: [18, 40] });
    }),
  orbHit: () =>
    renderBuffer(1.0, (c, o) => {
      const r = reverb(c, o, 1.2, 0.3);
      tone(c, r, { type: 'sawtooth', freq: 1200, freqEnd: 200, dur: 0.25, gain: 0.15, filter: { type: 'lowpass', freq: 4000, freqEnd: 400 } });
      bell(c, r, midi(88), 0.02, 0.8, 0.2);
      tone(c, r, { type: 'sine', freq: 150, freqEnd: 50, dur: 0.3, gain: 0.4 });
    }),
  multiply: () =>
    renderBuffer(1.4, (c, o) => {
      const r = reverb(c, o, 1.6, 0.35);
      [60, 67, 72, 76, 79, 84].forEach((n, i) => tone(c, r, { type: 'square', freq: midi(n), start: i * 0.045, dur: 0.5, gain: 0.07, filter: { type: 'lowpass', freq: 3000 } }));
      tone(c, r, { type: 'sine', freq: 80, freqEnd: 40, dur: 0.5, gain: 0.5 });
      noise(c, r, { dur: 0.6, gain: 0.08, filter: { type: 'highpass', freq: 5000 } });
    }),
  boom: () =>
    renderBuffer(1.6, (c, o) => {
      const r = reverb(c, o, 2, 0.3);
      tone(c, r, { type: 'sine', freq: 120, freqEnd: 30, dur: 0.9, gain: 0.8 });
      noise(c, r, { dur: 1.2, gain: 0.35, filter: { type: 'lowpass', freq: 3000, freqEnd: 200 } });
      noise(c, r, { dur: 0.3, gain: 0.2, filter: { type: 'highpass', freq: 3000 } });
    }),
  flash: () =>
    renderBuffer(1.5, (c, o) => {
      const r = reverb(c, o, 2, 0.45);
      noise(c, r, { dur: 1.2, gain: 0.3, filter: { type: 'highpass', freq: 2000, freqEnd: 8000 } });
      [84, 88, 91, 96].forEach((n, i) => bell(c, r, midi(n), i * 0.03, 1.2, 0.12));
    }),
  fsIntro: () =>
    renderBuffer(3.2, (c, o) => {
      const r = reverb(c, o, 2.5, 0.4);
      const chord = [50, 57, 62, 66, 69, 74];
      chord.forEach((n, i) => {
        tone(c, r, { type: 'sawtooth', freq: midi(n), start: 0, dur: 2.8, attack: 0.6, gain: 0.05, detune: i * 4 - 10, filter: { type: 'lowpass', freq: 400, freqEnd: 5000 } });
      });
      [62, 66, 69, 74, 78, 81, 86].forEach((n, i) => bell(c, r, midi(n), 0.8 + i * 0.09, 1.4, 0.13));
      tone(c, r, { type: 'sine', freq: 70, freqEnd: 35, start: 0.8, dur: 1.2, gain: 0.6 });
      noise(c, r, { dur: 0.9, attack: 0.8, gain: 0.15, filter: { type: 'bandpass', freq: 500, freqEnd: 7000, q: 2 } });
    }),
  retrigger: () =>
    renderBuffer(2, (c, o) => {
      const r = reverb(c, o, 2, 0.4);
      [74, 78, 81, 86, 90].forEach((n, i) => bell(c, r, midi(n), i * 0.07, 1.1, 0.16));
      tone(c, r, { type: 'sine', freq: 90, freqEnd: 45, dur: 0.5, gain: 0.5 });
    }),
  fsEnd: () =>
    renderBuffer(3, (c, o) => {
      const r = reverb(c, o, 2.5, 0.4);
      const seq = [[60, 64, 67], [65, 69, 72], [67, 71, 74], [72, 76, 79, 84]];
      seq.forEach((ch, i) => ch.forEach((n) => tone(c, r, { type: 'square', freq: midi(n), start: i * 0.28, dur: i === 3 ? 1.8 : 0.3, gain: 0.05, filter: { type: 'lowpass', freq: 3500 } })));
      bell(c, r, midi(96), 0.84, 1.8, 0.15);
    }),
  coin: () =>
    renderBuffer(0.6, (c, o) => {
      bell(c, o, midi(93), 0, 0.4, 0.15, [[1, 1], [2.76, 0.4], [5.4, 0.2]]);
      bell(c, o, midi(100), 0.07, 0.5, 0.15, [[1, 1], [2.76, 0.4], [5.4, 0.2]]);
    }),
  maxWin: () =>
    renderBuffer(3, (c, o) => {
      const r = reverb(c, o, 2.5, 0.4);
      [48, 55, 60, 64, 67, 72, 76, 79, 84].forEach((n, i) => tone(c, r, { type: 'sawtooth', freq: midi(n), start: i * 0.05, dur: 2.5, attack: 0.05, gain: 0.04, filter: { type: 'lowpass', freq: 4000 } }));
      tone(c, r, { type: 'sine', freq: 60, freqEnd: 30, dur: 1.5, gain: 0.6 });
    }),
};

/** Big-Win-Fanfaren, Stufe 0..3 (BIG, MEGA, EPIC, ELEMENTAL), immer prächtiger. */
export function bigWinRecipe(tier: number): () => Promise<AudioBuffer> {
  return () =>
    renderBuffer(3.2, (c, o) => {
      const r = reverb(c, o, 2.5, 0.35);
      const base = 60 + tier * 2;
      const prog = [[0, 4, 7], [5, 9, 12], [7, 11, 14], [12, 16, 19, 24]];
      const step = 0.16 - tier * 0.015;
      prog.forEach((ch, i) =>
        ch.forEach((iv, k) => {
          const t = i * step;
          const last = i === prog.length - 1;
          tone(c, r, { type: 'sawtooth', freq: midi(base + iv), start: t, dur: last ? 2.2 : step * 1.2, attack: 0.01, gain: 0.045, detune: k * 3, filter: { type: 'lowpass', freq: 2500 + tier * 800 }, vibrato: last ? [5.5, 12] : undefined });
          tone(c, r, { type: 'square', freq: midi(base + iv + 12), start: t, dur: last ? 1.6 : step, gain: 0.02, filter: { type: 'lowpass', freq: 3500 } });
        }),
      );
      const tEnd = 3 * step;
      for (let k = 0; k <= tier + 1; k++) bell(c, r, midi(base + 24 + [0, 4, 7, 12, 16][k]), tEnd + k * 0.06, 1.6, 0.1);
      // Pauke
      tone(c, r, { type: 'sine', freq: 90, freqEnd: 40, start: tEnd, dur: 0.8, gain: 0.5 + tier * 0.1 });
      noise(c, r, { start: tEnd, dur: 1.4 + tier * 0.3, gain: 0.08 + tier * 0.03, filter: { type: 'highpass', freq: 6000 } });
    });
}

/** Gewinn-Pop je Element mit eigener Klangfarbe. */
export function popRecipe(sym: SymbolId): () => Promise<AudioBuffer> {
  return () =>
    renderBuffer(0.8, (c, o) => {
      switch (sym) {
        case SYM.GOLD:
          bell(c, o, midi(81), 0, 0.7, 0.22, [[1, 1], [2.4, 0.6], [4.1, 0.35], [6.3, 0.2]]);
          noise(c, o, { dur: 0.25, gain: 0.08, filter: { type: 'highpass', freq: 7000 } });
          break;
        case SYM.URANIUM:
          tone(c, o, { type: 'square', freq: 330, freqEnd: 165, dur: 0.3, gain: 0.12, filter: { type: 'lowpass', freq: 2000 }, vibrato: [30, 80] });
          for (let i = 0; i < 9; i++) noise(c, o, { start: i * 0.035 + Math.random() * 0.02, dur: 0.01, gain: 0.25, filter: { type: 'highpass', freq: 3000 } });
          break;
        case SYM.CARBON:
          bell(c, o, midi(91), 0, 0.7, 0.18, [[1, 1], [2, 0.3], [3, 0.4], [5.02, 0.2]]);
          bell(c, o, midi(98), 0.04, 0.5, 0.1);
          break;
        case SYM.NEON:
          tone(c, o, { type: 'sawtooth', freq: 1600, freqEnd: 160, dur: 0.28, gain: 0.14, filter: { type: 'lowpass', freq: 5000, freqEnd: 600, q: 6 } });
          tone(c, o, { type: 'square', freq: 120, dur: 0.12, gain: 0.05 });
          break;
        case SYM.OXYGEN:
          tone(c, o, { type: 'sine', freq: 400, freqEnd: 1400, dur: 0.14, gain: 0.3 });
          tone(c, o, { type: 'sine', freq: 700, freqEnd: 1800, start: 0.07, dur: 0.12, gain: 0.18 });
          break;
        case SYM.COPPER:
          bell(c, o, 520, 0, 0.6, 0.2, [[1, 1], [1.47, 0.6], [2.09, 0.45], [2.56, 0.3], [3.37, 0.2]]);
          noise(c, o, { dur: 0.05, gain: 0.15, filter: { type: 'bandpass', freq: 2500, q: 3 } });
          break;
        case SYM.MERCURY:
          tone(c, o, { type: 'sine', freq: 900, freqEnd: 250, dur: 0.22, gain: 0.32, vibrato: [24, 120] });
          tone(c, o, { type: 'sine', freq: 1300, freqEnd: 500, start: 0.08, dur: 0.15, gain: 0.15 });
          break;
        case SYM.HYDROGEN:
          noise(c, o, { dur: 0.3, attack: 0.01, gain: 0.25, filter: { type: 'bandpass', freq: 1200, freqEnd: 300, q: 1 } });
          tone(c, o, { type: 'sine', freq: 600, freqEnd: 300, dur: 0.08, gain: 0.25 });
          break;
        default:
          tone(c, o, { type: 'square', freq: 180, freqEnd: 90, dur: 0.12, gain: 0.15, filter: { type: 'lowpass', freq: 1200 } });
          bell(c, o, 760, 0.01, 0.35, 0.12, [[1, 1], [2.3, 0.5], [3.9, 0.3]]);
      }
    });
}
