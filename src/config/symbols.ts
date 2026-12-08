import { SYM, type SymbolId } from './math';

export type BurstStyle = 'sparks' | 'shards' | 'glitter' | 'embers' | 'drops' | 'puff' | 'decay' | 'flakes' | 'rust';

export interface SymbolVisual {
  id: SymbolId;
  /** interner Name, wird NIE auf dem Symbol angezeigt */
  name: string;
  /** Element-Hauptfarbe */
  color: number;
  /** Glow-/Highlight-Farbe */
  glow: number;
  /** Partikelstil beim Zerplatzen */
  burst: BurstStyle;
  /** Grundtonhöhe des Gewinn-Pops (Hz) */
  popPitch: number;
  high: boolean;
}

export const SYMBOL_VISUALS: Record<SymbolId, SymbolVisual> = {
  [SYM.GOLD]: { id: SYM.GOLD, name: 'Gold', color: 0xffc21a, glow: 0xffe27a, burst: 'sparks', popPitch: 880, high: true },
  [SYM.URANIUM]: { id: SYM.URANIUM, name: 'Uran', color: 0x5dff3a, glow: 0xa6ff6b, burst: 'decay', popPitch: 784, high: true },
  [SYM.CARBON]: { id: SYM.CARBON, name: 'Kohlenstoff', color: 0xdff6ff, glow: 0xffffff, burst: 'glitter', popPitch: 1046, high: true },
  [SYM.NEON]: { id: SYM.NEON, name: 'Neon', color: 0xff4a1c, glow: 0xff8a3c, burst: 'embers', popPitch: 698, high: true },
  [SYM.OXYGEN]: { id: SYM.OXYGEN, name: 'Sauerstoff', color: 0x2f7dff, glow: 0x7fb4ff, burst: 'flakes', popPitch: 587, high: false },
  [SYM.COPPER]: { id: SYM.COPPER, name: 'Kupfer', color: 0xd9733a, glow: 0xffa66b, burst: 'shards', popPitch: 523, high: false },
  [SYM.MERCURY]: { id: SYM.MERCURY, name: 'Quecksilber', color: 0xc9d2dc, glow: 0xffffff, burst: 'drops', popPitch: 466, high: false },
  [SYM.HYDROGEN]: { id: SYM.HYDROGEN, name: 'Wasserstoff', color: 0x7ff3ff, glow: 0xc4fbff, burst: 'puff', popPitch: 415, high: false },
  [SYM.IRON]: { id: SYM.IRON, name: 'Eisen', color: 0x6b6f78, glow: 0xc0603a, burst: 'rust', popPitch: 349, high: false },
  [SYM.SCATTER]: { id: SYM.SCATTER, name: 'Reaktor-Kolben', color: 0xff3df2, glow: 0xffb3ff, burst: 'glitter', popPitch: 1175, high: true },
  [SYM.ORB]: { id: SYM.ORB, name: 'Katalysator-Orb', color: 0xb44dff, glow: 0xe0a8ff, burst: 'sparks', popPitch: 1318, high: true },
};

/** Farbe eines Orb-Werts (steigt mit dem Wert). */
export function orbColor(value: number): number {
  if (value >= 100) return 0xff2f6d;
  if (value >= 50) return 0xff7a1a;
  if (value >= 25) return 0xffd21a;
  if (value >= 10) return 0x3dffb0;
  if (value >= 5) return 0x3dc8ff;
  return 0xb44dff;
}
