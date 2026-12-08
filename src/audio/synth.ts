/**
 * Kleine Synthesizer-Bausteine auf Basis der Web Audio API.
 * Alles wird mit OfflineAudioContext in AudioBuffer gerendert (keine Audiodateien nötig).
 */

export const SR = 44100;

export type Osc = OscillatorType;

export async function renderBuffer(
  seconds: number,
  build: (ctx: OfflineAudioContext, out: AudioNode) => void,
  channels = 2,
): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(channels, Math.ceil(seconds * SR), SR);
  const master = ctx.createGain();
  master.connect(ctx.destination);
  build(ctx, master);
  return ctx.startRendering();
}

export const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
export function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let b = noiseCache.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, SR * 2, SR);
    const d = b.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < d.length; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      d[i] = (seed / 0x7fffffff) * 2 - 1;
    }
    noiseCache.set(ctx, b);
  }
  return b;
}

export function reverb(ctx: BaseAudioContext, out: AudioNode, seconds = 2, wet = 0.3): AudioNode {
  const len = Math.floor(SR * seconds);
  const ir = ctx.createBuffer(2, len, SR);
  let seed = 999;
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      d[i] = ((seed / 0x7fffffff) * 2 - 1) * Math.pow(1 - i / len, 3);
    }
  }
  const conv = ctx.createConvolver();
  conv.buffer = ir;
  const wetG = ctx.createGain();
  wetG.gain.value = wet;
  const input = ctx.createGain();
  input.connect(out);
  input.connect(conv);
  conv.connect(wetG);
  wetG.connect(out);
  return input;
}

export interface FilterOpt {
  type: BiquadFilterType;
  freq: number;
  freqEnd?: number;
  q?: number;
}

export interface ToneOpt {
  type?: Osc;
  freq: number;
  /** Ziel-Frequenz (exponentieller Sweep über die Dauer) */
  freqEnd?: number;
  start?: number;
  dur: number;
  attack?: number;
  /** Haltepegel 0..1 relativ, danach Release bis Ende */
  sustain?: number;
  gain?: number;
  detune?: number;
  pan?: number;
  filter?: FilterOpt;
  /** Vibrato: [Rate Hz, Tiefe Cent] */
  vibrato?: [number, number];
}

function envelope(g: GainNode, start: number, dur: number, attack: number, peak: number, sustain?: number): void {
  const p = g.gain;
  p.setValueAtTime(0.0001, start);
  p.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + Math.max(0.002, attack));
  if (sustain !== undefined) {
    p.setValueAtTime(Math.max(0.0002, peak * sustain), start + dur * 0.7);
  }
  p.exponentialRampToValueAtTime(0.0001, start + dur);
}

function chainFilter(ctx: BaseAudioContext, src: AudioNode, f: FilterOpt | undefined, start: number, dur: number): AudioNode {
  if (!f) return src;
  const bq = ctx.createBiquadFilter();
  bq.type = f.type;
  bq.frequency.setValueAtTime(f.freq, start);
  if (f.freqEnd) bq.frequency.exponentialRampToValueAtTime(f.freqEnd, start + dur);
  bq.Q.value = f.q ?? 0.7;
  src.connect(bq);
  return bq;
}

function panNode(ctx: BaseAudioContext, src: AudioNode, pan: number | undefined, out: AudioNode): void {
  if (pan) {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    src.connect(p);
    p.connect(out);
  } else src.connect(out);
}

export function tone(ctx: BaseAudioContext, out: AudioNode, o: ToneOpt): void {
  const start = o.start ?? 0;
  const osc = ctx.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.freq, start);
  if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(o.freqEnd, start + o.dur);
  if (o.detune) osc.detune.value = o.detune;
  if (o.vibrato) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = o.vibrato[0];
    const lg = ctx.createGain();
    lg.gain.value = o.vibrato[1];
    lfo.connect(lg);
    lg.connect(osc.detune);
    lfo.start(start);
    lfo.stop(start + o.dur + 0.05);
  }
  const g = ctx.createGain();
  envelope(g, start, o.dur, o.attack ?? 0.005, o.gain ?? 0.3, o.sustain);
  const f = chainFilter(ctx, osc, o.filter, start, o.dur);
  f.connect(g);
  panNode(ctx, g, o.pan, out);
  osc.start(start);
  osc.stop(start + o.dur + 0.05);
}

export interface NoiseOpt {
  start?: number;
  dur: number;
  attack?: number;
  gain?: number;
  filter?: FilterOpt;
  pan?: number;
  sustain?: number;
}

export function noise(ctx: BaseAudioContext, out: AudioNode, o: NoiseOpt): void {
  const start = o.start ?? 0;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  src.loop = true;
  const g = ctx.createGain();
  envelope(g, start, o.dur, o.attack ?? 0.002, o.gain ?? 0.2, o.sustain);
  const f = chainFilter(ctx, src, o.filter, start, o.dur);
  f.connect(g);
  panNode(ctx, g, o.pan, out);
  src.start(start, Math.random());
  src.stop(start + o.dur + 0.05);
}

/** Glockenartiger Ton aus mehreren Teiltönen. */
export function bell(ctx: BaseAudioContext, out: AudioNode, freq: number, start: number, dur: number, gain: number, partials: [number, number][] = [[1, 1], [2.01, 0.5], [3.02, 0.25], [4.2, 0.12]]): void {
  for (const [ratio, amp] of partials) {
    tone(ctx, out, { type: 'sine', freq: freq * ratio, start, dur: dur / Math.sqrt(ratio), attack: 0.002, gain: gain * amp });
  }
}

/** Fügt den Nachhall nach `loopSeconds` an den Anfang (nahtlose Loops). */
export function foldLoop(buf: AudioBuffer, loopSeconds: number): AudioBuffer {
  const loopLen = Math.floor(loopSeconds * SR);
  const ctx = new OfflineAudioContext(buf.numberOfChannels, loopLen, SR);
  const out = ctx.createBuffer(buf.numberOfChannels, loopLen, SR);
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const src = buf.getChannelData(ch);
    const dst = out.getChannelData(ch);
    for (let i = 0; i < loopLen; i++) dst[i] = src[i];
    for (let i = loopLen; i < src.length; i++) dst[(i - loopLen) % loopLen] += src[i];
  }
  return out;
}

/** AudioBuffer → 16-bit PCM WAV → Blob-URL (für Howler). */
export function bufferToWavUrl(buf: AudioBuffer): string {
  const ch = buf.numberOfChannels;
  const len = buf.length;
  const bytes = 44 + len * ch * 2;
  const ab = new ArrayBuffer(bytes);
  const v = new DataView(ab);
  const w = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  w(0, 'RIFF');
  v.setUint32(4, bytes - 8, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, ch, true);
  v.setUint32(24, SR, true);
  v.setUint32(28, SR * ch * 2, true);
  v.setUint16(32, ch * 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, len * ch * 2, true);
  const chans = Array.from({ length: ch }, (_, i) => buf.getChannelData(i));
  // Normalisieren auf -1 dBFS, wenn übersteuert
  let peak = 0;
  for (const c of chans) for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(c[i]));
  const norm = peak > 0.89 ? 0.89 / peak : 1;
  let o = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < ch; c++) {
      const s = Math.max(-1, Math.min(1, chans[c][i] * norm));
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return URL.createObjectURL(new Blob([ab], { type: 'audio/wav' }));
}
