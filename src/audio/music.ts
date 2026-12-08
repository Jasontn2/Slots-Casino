import { bell, foldLoop, midi, noise, renderBuffer, reverb, tone } from './synth';

/** Gemeinsame Drum-Bausteine */
function kick(c: BaseAudioContext, o: AudioNode, t: number, g = 0.7): void {
  tone(c, o, { type: 'sine', freq: 150, freqEnd: 42, start: t, dur: 0.32, attack: 0.002, gain: g });
  noise(c, o, { start: t, dur: 0.02, gain: 0.08, filter: { type: 'highpass', freq: 2000 } });
}
function snare(c: BaseAudioContext, o: AudioNode, t: number, g = 0.22): void {
  noise(c, o, { start: t, dur: 0.18, gain: g, filter: { type: 'bandpass', freq: 1800, q: 0.8 } });
  tone(c, o, { type: 'triangle', freq: 220, freqEnd: 160, start: t, dur: 0.08, gain: g * 0.6 });
}
function clap(c: BaseAudioContext, o: AudioNode, t: number, g = 0.2): void {
  for (let i = 0; i < 3; i++) noise(c, o, { start: t + i * 0.011, dur: 0.05, gain: g * 0.6, filter: { type: 'bandpass', freq: 1500, q: 1.5 } });
  noise(c, o, { start: t + 0.033, dur: 0.2, gain: g, filter: { type: 'bandpass', freq: 1300, q: 1 } });
}
function hat(c: BaseAudioContext, o: AudioNode, t: number, g = 0.05, open = false): void {
  noise(c, o, { start: t, dur: open ? 0.18 : 0.04, gain: g, filter: { type: 'highpass', freq: 8000 }, pan: 0.2 });
}

/**
 * Basisspiel: verspielt-elektronisch, 104 BPM, a-Moll, 8 Takte.
 */
export async function renderBaseMusic(): Promise<AudioBuffer> {
  const bpm = 104;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const bars = 8;
  const len = bar * bars;
  // Akkorde (MIDI-Grundtöne + Typ)
  const chords: number[][] = [
    [57, 60, 64], // Am
    [53, 57, 60], // F
    [48, 52, 55], // C
    [55, 59, 62], // G
    [57, 60, 64], // Am
    [53, 57, 60], // F
    [50, 53, 57], // Dm
    [52, 56, 59], // E
  ];
  const melody: [number, number, number][] = [
    // [Takt, Beat, MIDI]
    [0, 0, 76], [0, 1.5, 79], [0, 2.5, 81], [1, 0, 77], [1, 2, 76], [1, 3, 72],
    [2, 0, 74], [2, 1.5, 76], [2, 2.5, 79], [3, 0, 74], [3, 2, 71],
    [4, 0, 76], [4, 1.5, 79], [4, 2.5, 84], [5, 0, 81], [5, 2, 77],
    [6, 0, 77], [6, 1, 76], [6, 2, 74], [6, 3, 72], [7, 0, 71], [7, 2, 68],
  ];
  const buf = await renderBuffer(len + 2.5, (c, out) => {
    const rv = reverb(c, out, 2.2, 0.28);
    for (let b = 0; b < bars; b++) {
      const t0 = b * bar;
      const ch = chords[b];
      // Pad
      for (const n of ch) {
        for (const det of [-7, 7]) {
          tone(c, rv, { type: 'sawtooth', freq: midi(n), start: t0, dur: bar + 0.3, attack: 0.4, sustain: 0.8, gain: 0.022, detune: det, filter: { type: 'lowpass', freq: 900 } });
        }
      }
      // Arpeggio (Achtel, Pluck)
      const arp = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[1] + 12, ch[0] + 24, ch[2] + 12, ch[1] + 12, ch[2] + 12];
      arp.forEach((n, i) =>
        tone(c, rv, { type: 'square', freq: midi(n), start: t0 + i * beat * 0.5, dur: 0.2, gain: 0.03, filter: { type: 'lowpass', freq: 2600, freqEnd: 700 }, pan: i % 2 ? 0.35 : -0.35 }),
      );
      // Bass (synkopiert)
      for (const [pos, d] of [[0, 0.7], [1.5, 0.35], [2, 0.6], [3.5, 0.3]] as const) {
        tone(c, out, { type: 'triangle', freq: midi(ch[0] - 24), start: t0 + pos * beat, dur: d * beat * 1.4, gain: 0.22, filter: { type: 'lowpass', freq: 600 } });
      }
      // Drums
      kick(c, out, t0, 0.55);
      kick(c, out, t0 + 2.5 * beat, 0.4);
      snare(c, rv, t0 + beat, 0.12);
      snare(c, rv, t0 + 3 * beat, 0.12);
      for (let i = 0; i < 8; i++) hat(c, out, t0 + i * beat * 0.5, i % 2 ? 0.035 : 0.02);
    }
    // Marimba-artige Melodie
    for (const [b, bt, n] of melody) {
      const t = b * bar + bt * beat;
      bell(c, rv, midi(n), t, 0.6, 0.07, [[1, 1], [4, 0.25], [9.2, 0.05]]);
    }
  });
  return foldLoop(buf, len);
}

/**
 * Freispiele: treibend, 128 BPM, d-Moll, Four-on-the-Floor, 8 Takte.
 */
export async function renderFreeMusic(): Promise<AudioBuffer> {
  const bpm = 128;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const bars = 8;
  const len = bar * bars;
  const chords: number[][] = [
    [50, 53, 57], // Dm
    [46, 50, 53], // Bb
    [53, 57, 60], // F
    [48, 52, 55], // C
    [50, 53, 57], // Dm
    [46, 50, 53], // Bb
    [43, 46, 50], // Gm
    [45, 49, 52], // A
  ];
  const lead: [number, number, number, number][] = [
    // Takt, Beat, MIDI, Länge in Beats
    [0, 0, 74, 0.5], [0, 0.75, 77, 0.5], [0, 1.5, 81, 1], [0, 3, 79, 0.5], [0, 3.5, 77, 0.5],
    [1, 0, 74, 1.5], [1, 2, 70, 1], [1, 3, 72, 1],
    [2, 0, 72, 0.5], [2, 0.75, 77, 0.5], [2, 1.5, 81, 1], [2, 3, 84, 0.5], [2, 3.5, 81, 0.5],
    [3, 0, 79, 2], [3, 2.5, 76, 1],
    [4, 0, 74, 0.5], [4, 0.75, 77, 0.5], [4, 1.5, 81, 1], [4, 3, 86, 1],
    [5, 0, 82, 1.5], [5, 2, 81, 1], [5, 3, 77, 1],
    [6, 0, 79, 1], [6, 1, 82, 1], [6, 2, 86, 1], [6, 3, 82, 1],
    [7, 0, 81, 2], [7, 2, 85, 2],
  ];
  const buf = await renderBuffer(len + 2.5, (c, out) => {
    const rv = reverb(c, out, 1.6, 0.22);
    for (let b = 0; b < bars; b++) {
      const t0 = b * bar;
      const ch = chords[b];
      for (let q = 0; q < 4; q++) kick(c, out, t0 + q * beat, 0.7);
      clap(c, rv, t0 + beat, 0.18);
      clap(c, rv, t0 + 3 * beat, 0.18);
      for (let i = 0; i < 16; i++) hat(c, out, t0 + i * beat * 0.25, i % 4 === 2 ? 0.06 : 0.025, i % 4 === 2);
      // Offbeat-Bass
      for (let q = 0; q < 4; q++) {
        tone(c, out, { type: 'sawtooth', freq: midi(ch[0] - 12), start: t0 + q * beat + beat * 0.5, dur: beat * 0.45, gain: 0.12, filter: { type: 'lowpass', freq: 900, freqEnd: 250, q: 4 } });
        tone(c, out, { type: 'sine', freq: midi(ch[0] - 24), start: t0 + q * beat + beat * 0.5, dur: beat * 0.45, gain: 0.2 });
      }
      // Stabs
      for (const pos of [0.5, 1.75, 2.5, 3.75]) {
        for (const n of ch) tone(c, rv, { type: 'sawtooth', freq: midi(n + 12), start: t0 + pos * beat, dur: 0.16, gain: 0.025, filter: { type: 'lowpass', freq: 3200, freqEnd: 900 } });
      }
      // 16tel-Arp
      for (let i = 0; i < 16; i++) {
        const n = ch[i % 3] + (i % 6 < 3 ? 24 : 12);
        tone(c, rv, { type: 'square', freq: midi(n), start: t0 + i * beat * 0.25, dur: 0.1, gain: 0.018, filter: { type: 'lowpass', freq: 3000 }, pan: Math.sin(i) * 0.5 });
      }
      // Pad
      for (const n of ch) tone(c, rv, { type: 'sawtooth', freq: midi(n), start: t0, dur: bar, attack: 0.2, sustain: 0.7, gain: 0.015, detune: 6, filter: { type: 'lowpass', freq: 1400 } });
    }
    for (const [b, bt, n, l] of lead) {
      const t = b * bar + bt * beat;
      tone(c, rv, { type: 'square', freq: midi(n), start: t, dur: l * beat * 0.95, attack: 0.01, sustain: 0.7, gain: 0.035, filter: { type: 'lowpass', freq: 3800 }, vibrato: [6, 10] });
      tone(c, rv, { type: 'sawtooth', freq: midi(n), start: t, dur: l * beat * 0.95, attack: 0.01, sustain: 0.7, gain: 0.02, detune: 9, filter: { type: 'lowpass', freq: 2500 } });
    }
    // Riser im letzten Takt
    noise(c, out, { start: len - bar, dur: bar, attack: bar * 0.9, gain: 0.08, filter: { type: 'bandpass', freq: 400, freqEnd: 8000, q: 2 } });
  });
  return foldLoop(buf, len);
}
