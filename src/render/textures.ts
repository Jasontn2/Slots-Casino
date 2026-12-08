import { Container, FillGradient, Graphics, Rectangle, type Renderer, type Texture } from 'pixi.js';
import { SYM, type SymbolId } from '../config/math';
import { SYMBOL_VISUALS } from '../config/symbols';

/** Kantenlänge einer Symboltextur in logischen Pixeln. */
export const TEX = 160;
const C = TEX / 2;

export interface SymbolTextures {
  tile: Texture;
  /** mindestens ein Frame; mehrere Frames = vorgerenderte Animation */
  frames: Texture[];
}

export interface TextureBank {
  symbols: Record<SymbolId, SymbolTextures>;
  glow: Texture;
  dot: Texture;
  spark: Texture;
  star: Texture;
  drop: Texture;
  shard: Texture;
  ring: Texture;
  puff: Texture;
  /** Plasma-Ranken des Orbs (rotiert separat) */
  orbTendrils: Texture;
  /** Rahmen-Glow für Anticipation */
  frameGlow: Texture;
  coin: Texture;
  gem: Texture;
}

// ───────────────────────── Farb-Helfer ─────────────────────────

export function hexa(color: number, alpha = 1): string {
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255);
  return '#' + color.toString(16).padStart(6, '0') + a.toString(16).padStart(2, '0');
}

export function mix(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

export const lighten = (c: number, t: number) => mix(c, 0xffffff, t);
export const darken = (c: number, t: number) => mix(c, 0x000000, t);

export function hsl(h: number, s: number, l: number): number {
  h = ((h % 360) + 360) % 360;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255);
}

type Stop = [number, string];

function linear(stops: Stop[], x0 = 0, y0 = 0, x1 = 0, y1 = 1): FillGradient {
  return new FillGradient({
    type: 'linear',
    start: { x: x0, y: y0 },
    end: { x: x1, y: y1 },
    colorStops: stops.map(([offset, color]) => ({ offset, color })),
    textureSpace: 'local',
  });
}

function radial(stops: Stop[], cx = 0.5, cy = 0.5, r = 0.5, ox = 0.5, oy = 0.5): FillGradient {
  return new FillGradient({
    type: 'radial',
    center: { x: cx, y: cy },
    innerRadius: 0,
    outerCenter: { x: ox, y: oy },
    outerRadius: r,
    colorStops: stops.map(([offset, color]) => ({ offset, color })),
    textureSpace: 'local',
  });
}

function softCircle(g: Graphics, x: number, y: number, r: number, color: number, alpha: number): void {
  g.circle(x, y, r).fill(radial([
    [0, hexa(color, alpha)],
    [0.45, hexa(color, alpha * 0.45)],
    [1, hexa(color, 0)],
  ]));
}

function rotPts(pts: number[], cx: number, cy: number, ang: number): number[] {
  const out: number[] = [];
  const cs = Math.cos(ang), sn = Math.sin(ang);
  for (let i = 0; i < pts.length; i += 2) {
    const x = pts[i] - cx, y = pts[i + 1] - cy;
    out.push(cx + x * cs - y * sn, cy + x * sn + y * cs);
  }
  return out;
}

function ellipsePts(cx: number, cy: number, rx: number, ry: number, ang: number, n = 48): number[] {
  const pts: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    pts.push(cx + Math.cos(t) * rx, cy + Math.sin(t) * ry);
  }
  return rotPts(pts, cx, cy, ang);
}

// ───────────────────────── Kachel ─────────────────────────

function drawTile(color: number, special = false): Container {
  const g = new Graphics();
  const pad = 5, w = TEX - pad * 2, r = 30;
  // weicher äußerer Glow (in der Kachel selbst)
  g.roundRect(pad, pad, w, w, r).fill(linear([
    [0, hexa(mix(0x23285a, color, 0.22))],
    [0.55, hexa(mix(0x141737, color, 0.12))],
    [1, hexa(mix(0x0a0b1f, color, 0.06))],
  ]));
  // Innenschatten: dunkler Rand nach innen, oben stärker
  g.roundRect(pad + 3, pad + 3, w - 6, w - 6, r - 3).stroke({ width: 7, color: 0x000000, alpha: 0.28 });
  g.roundRect(pad + 6, pad + 8, w - 12, w - 14, r - 6).stroke({ width: 3, color: 0x000000, alpha: 0.12 });
  // innerer Farbschein
  g.roundRect(pad + 10, pad + 10, w - 20, w - 20, r - 8).fill(radial([
    [0, hexa(color, special ? 0.32 : 0.22)],
    [1, hexa(color, 0)],
  ], 0.5, 0.55, 0.6, 0.5, 0.55));
  // Rand
  g.roundRect(pad, pad, w, w, r).stroke({ width: 3, color: lighten(color, 0.2), alpha: special ? 0.95 : 0.55 });
  g.roundRect(pad + 2, pad + 2, w - 4, w - 4, r - 2).stroke({ width: 1.5, color: 0xffffff, alpha: 0.12 });
  // Glanzlicht oben links
  g.ellipse(pad + 40, pad + 26, 34, 13).fill(radial([[0, hexa(0xffffff, 0.22)], [1, hexa(0xffffff, 0)]]));
  const c = new Container();
  c.addChild(g);
  return c;
}

// ───────────────────────── Symbole ─────────────────────────

function gloss(g: Graphics, x: number, y: number, rx: number, ry: number, a = 0.75): void {
  g.ellipse(x, y, rx, ry).fill(radial([[0, hexa(0xffffff, a)], [0.6, hexa(0xffffff, a * 0.3)], [1, hexa(0xffffff, 0)]]));
}

function drawGold(sheen: number | null): Container {
  const c = new Container();
  const g = new Graphics();
  const col = SYMBOL_VISUALS[SYM.GOLD].color;
  softCircle(g, C, C + 8, 70, col, 0.45);
  // Schatten
  g.ellipse(C, 124, 54, 9).fill({ color: 0x000000, alpha: 0.35 });
  const top = [50, 48, 110, 48, 124, 74, 36, 74];
  const front = [36, 74, 124, 74, 134, 116, 26, 116];
  const left = [26, 116, 36, 74, 50, 48, 40, 92];
  g.poly(front).fill(linear([[0, '#ffd34d'], [0.5, '#f0a313'], [1, '#a35b06']]));
  g.poly(left).fill(linear([[0, '#c97c0b'], [1, '#7a4204']], 0, 0, 1, 0));
  g.poly(top).fill(linear([[0, '#fff6c2'], [1, '#ffcb3a']]));
  // Facetten
  g.poly(top).stroke({ width: 2, color: 0xfff3b0, alpha: 0.9, join: 'round' });
  g.poly(front).stroke({ width: 2.5, color: 0x8a4a03, alpha: 0.6, join: 'round' });
  g.moveTo(36, 74).lineTo(124, 74).stroke({ width: 3, color: 0xffffff, alpha: 0.85 });
  // Prägung
  g.roundRect(56, 86, 48, 18, 6).fill({ color: 0xb36a07, alpha: 0.35 });
  g.roundRect(56, 86, 48, 18, 6).stroke({ width: 1.5, color: 0xffe38a, alpha: 0.6 });
  gloss(g, 66, 58, 16, 5, 0.9);
  c.addChild(g);
  if (sheen !== null) {
    const band = new Graphics();
    const x = -40 + sheen * 220;
    band.poly([x, 30, x + 22, 30, x - 30, 130, x - 52, 130]).fill({ color: 0xffffff, alpha: 0.55 });
    band.poly([x + 30, 30, x + 36, 30, x - 16, 130, x - 22, 130]).fill({ color: 0xffffff, alpha: 0.35 });
    const mask = new Graphics();
    mask.poly(front).fill(0xffffff);
    mask.poly(top).fill(0xffffff);
    mask.poly(left).fill(0xffffff);
    band.mask = mask;
    c.addChild(mask, band);
  }
  return c;
}

function crystal(g: Graphics, cx: number, cy: number, w: number, h: number, ang: number, base: number): void {
  const hw = w / 2, hh = h / 2, tip = w * 0.55;
  const outline = rotPts([cx, cy - hh, cx + hw, cy - hh + tip, cx + hw, cy + hh - tip, cx, cy + hh, cx - hw, cy + hh - tip, cx - hw, cy - hh + tip], cx, cy, ang);
  const leftF = rotPts([cx, cy - hh, cx, cy + hh, cx - hw, cy + hh - tip, cx - hw, cy - hh + tip], cx, cy, ang);
  const rightF = rotPts([cx, cy - hh, cx + hw, cy - hh + tip, cx + hw, cy + hh - tip, cx, cy + hh], cx, cy, ang);
  const midF = rotPts([cx, cy - hh, cx + hw * 0.35, cy - hh + tip * 0.9, cx + hw * 0.35, cy + hh - tip * 0.9, cx, cy + hh], cx, cy, ang);
  g.poly(leftF).fill(linear([[0, hexa(lighten(base, 0.15))], [1, hexa(darken(base, 0.55))]]));
  g.poly(rightF).fill(linear([[0, hexa(lighten(base, 0.6))], [1, hexa(darken(base, 0.2))]]));
  g.poly(midF).fill({ color: 0xffffff, alpha: 0.22 });
  g.poly(outline).stroke({ width: 2.5, color: lighten(base, 0.7), alpha: 0.9, join: 'round' });
  const ridge = rotPts([cx, cy - hh, cx, cy + hh], cx, cy, ang);
  g.moveTo(ridge[0], ridge[1]).lineTo(ridge[2], ridge[3]).stroke({ width: 1.5, color: 0xeaffd8, alpha: 0.7 });
}

function drawUranium(): Container {
  const g = new Graphics();
  const col = SYMBOL_VISUALS[SYM.URANIUM].color;
  softCircle(g, C, C, 76, col, 0.6);
  g.ellipse(C, 132, 44, 7).fill({ color: 0x000000, alpha: 0.3 });
  crystal(g, 54, 100, 26, 56, -0.5, 0x2fbf1c);
  crystal(g, 110, 102, 24, 50, 0.55, 0x2fbf1c);
  crystal(g, C, 78, 40, 104, 0, 0x45e62a);
  // radioaktiver Kern-Schein
  softCircle(g, C, 80, 26, 0xeaff9a, 0.55);
  const c = new Container();
  c.addChild(g);
  return c;
}

const DIAMOND_PALETTE = [0xffffff, 0xbff4ff, 0xffd6f6, 0xd9ccff, 0xfff6c4, 0xc4ffe6];

function drawCarbon(frame: number, frames: number): Container {
  const g = new Graphics();
  softCircle(g, C, C, 74, 0xbfeaff, 0.45);
  g.ellipse(C, 136, 40, 6).fill({ color: 0x000000, alpha: 0.3 });
  const L = 30, R = 130, gy = 66, ty = 40, tl = 56, tr = 104, bot = 136;
  const hueShift = (frame / frames) * 360;
  // Krone (oben)
  const crown: number[][] = [
    [L, gy, tl, ty, 64, gy],
    [tl, ty, 80, ty, 64, gy],
    [80, ty, 96, gy, 64, gy],
    [80, ty, tr, ty, 96, gy],
    [tr, ty, R, gy, 96, gy],
  ];
  // Pavillon (unten)
  const pav: number[][] = [
    [L, gy, 64, gy, 80, bot],
    [64, gy, 96, gy, 80, bot],
    [96, gy, R, gy, 80, bot],
  ];
  crown.forEach((p, i) => {
    const tint = hsl(hueShift + i * 55, 0.9, 0.86);
    g.poly(p).fill(linear([[0, hexa(mix(DIAMOND_PALETTE[i % 6], tint, 0.5))], [1, hexa(mix(0x9fd8ff, tint, 0.3))]]));
  });
  pav.forEach((p, i) => {
    const tint = hsl(hueShift + 180 + i * 70, 0.85, 0.7);
    g.poly(p).fill(linear([[0, hexa(mix(0xdff6ff, tint, 0.45))], [1, hexa(mix(0x4f86c9, tint, 0.35))]]));
  });
  // Facettenlinien
  const outline = [L, gy, tl, ty, tr, ty, R, gy, 80, bot];
  for (const p of [...crown, ...pav]) g.poly(p).stroke({ width: 1.2, color: 0xffffff, alpha: 0.55, join: 'round' });
  g.poly(outline).stroke({ width: 3, color: 0xffffff, alpha: 0.95, join: 'round' });
  g.moveTo(L, gy).lineTo(R, gy).stroke({ width: 2, color: 0xffffff, alpha: 0.9 });
  // Regenbogen-Brechung (wandert mit dem Frame)
  const fx = L + 14 + ((frame / frames) * 80);
  g.poly([fx, gy + 4, fx + 10, gy + 4, 80, bot - 10]).fill({ color: hsl(hueShift * 2, 1, 0.75), alpha: 0.55 });
  gloss(g, 66, 48, 12, 4, 0.95);
  // Funkelstern
  const sx = 104, sy = 46, s = 10;
  g.poly([sx, sy - s, sx + 2.5, sy - 2.5, sx + s, sy, sx + 2.5, sy + 2.5, sx, sy + s, sx - 2.5, sy + 2.5, sx - s, sy, sx - 2.5, sy - 2.5]).fill({ color: 0xffffff, alpha: 0.95 });
  const c = new Container();
  c.addChild(g);
  return c;
}

function drawNeon(): Container {
  const g = new Graphics();
  const col = SYMBOL_VISUALS[SYM.NEON].color;
  softCircle(g, C, C, 76, col, 0.55);
  const path = (gg: Graphics) =>
    gg.moveTo(36, 112).bezierCurveTo(30, 52, 74, 36, 80, 78).bezierCurveTo(86, 122, 132, 108, 124, 44);
  path(g).stroke({ width: 30, color: col, alpha: 0.25, cap: 'round', join: 'round' });
  path(g).stroke({ width: 20, color: 0xd8350f, alpha: 1, cap: 'round', join: 'round' });
  path(g).stroke({ width: 12, color: 0xff7a3a, alpha: 1, cap: 'round', join: 'round' });
  path(g).stroke({ width: 5, color: 0xffe2c4, alpha: 1, cap: 'round', join: 'round' });
  // Glas-Reflex
  g.moveTo(40, 100).bezierCurveTo(38, 66, 60, 50, 70, 58).stroke({ width: 2.5, color: 0xffffff, alpha: 0.7, cap: 'round' });
  // Elektroden
  g.roundRect(26, 110, 20, 16, 4).fill(linear([[0, '#d9dde4'], [1, '#6a707c']], 0, 0, 1, 0));
  g.roundRect(114, 30, 20, 16, 4).fill(linear([[0, '#d9dde4'], [1, '#6a707c']], 0, 0, 1, 0));
  g.rect(33, 126, 2, 8).fill(0x9aa0aa);
  g.rect(37, 126, 2, 8).fill(0x9aa0aa);
  g.rect(121, 22, 2, 8).fill(0x9aa0aa);
  g.rect(125, 22, 2, 8).fill(0x9aa0aa);
  const c = new Container();
  c.addChild(g);
  return c;
}

function drawOxygen(): Container {
  const g = new Graphics();
  const col = SYMBOL_VISUALS[SYM.OXYGEN].color;
  softCircle(g, C, C, 72, col, 0.5);
  for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
    g.poly(ellipsePts(C, C, 58, 20, a)).stroke({ width: 2.5, color: 0x9cc6ff, alpha: 0.75 });
  }
  g.circle(C, C, 30).fill(radial([[0, '#cfe4ff'], [0.35, '#4f94ff'], [1, '#0d2f8a']], 0.38, 0.35, 0.75, 0.5, 0.5));
  g.circle(C, C, 30).stroke({ width: 2, color: 0xbad6ff, alpha: 0.8 });
  gloss(g, 70, 69, 11, 7, 0.9);
  const c = new Container();
  c.addChild(g);
  return c;
}

function hexPts(cx: number, cy: number, r: number): number[] {
  const p: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3;
    p.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  return p;
}

function drawCopper(): Container {
  const g = new Graphics();
  const col = SYMBOL_VISUALS[SYM.COPPER].color;
  softCircle(g, C, C, 70, col, 0.45);
  const R = 56;
  g.ellipse(C, 138, 44, 6).fill({ color: 0x000000, alpha: 0.3 });
  g.poly(hexPts(C, C + 4, R)).fill({ color: 0x5a2410 });
  g.poly(hexPts(C, C, R)).fill(linear([[0, '#ffb98a'], [0.45, '#d9733a'], [1, '#7f3412']], 0.2, 0, 0.8, 1));
  // gebürstete Oberfläche: horizontale Linien innerhalb des Sechsecks
  const cos30 = Math.cos(Math.PI / 6);
  for (let y = -R + 6; y < R - 4; y += 3.2) {
    const ay = Math.abs(y);
    const hw = ay <= R / 2 ? R * cos30 : (R * cos30 * (R - ay)) / (R / 2);
    const jitter = ((y * 7919) % 5) / 5;
    g.moveTo(C - hw + 3, C + y).lineTo(C + hw - 3, C + y).stroke({ width: 1, color: jitter > 0.5 ? 0xffffff : 0x4a1a08, alpha: 0.1 + jitter * 0.06 });
  }
  g.poly(hexPts(C, C, R - 12)).stroke({ width: 3, color: 0xffcfa8, alpha: 0.5, join: 'round' });
  g.poly(hexPts(C, C, R - 14)).stroke({ width: 2, color: 0x6a2a0d, alpha: 0.4, join: 'round' });
  g.poly(hexPts(C, C, R)).stroke({ width: 3, color: 0xffd2b0, alpha: 0.85, join: 'round' });
  gloss(g, 62, 50, 18, 6, 0.6);
  const c = new Container();
  c.addChild(g);
  return c;
}

function dropPath(g: Graphics, cx: number, top: number, w: number, h: number): Graphics {
  const b = top + h;
  return g
    .moveTo(cx, top)
    .bezierCurveTo(cx + w * 0.25, top + h * 0.3, cx + w * 0.5, top + h * 0.45, cx + w * 0.5, top + h * 0.68)
    .bezierCurveTo(cx + w * 0.5, top + h * 0.88, cx + w * 0.28, b, cx, b)
    .bezierCurveTo(cx - w * 0.28, b, cx - w * 0.5, top + h * 0.88, cx - w * 0.5, top + h * 0.68)
    .bezierCurveTo(cx - w * 0.5, top + h * 0.45, cx - w * 0.25, top + h * 0.3, cx, top)
    .closePath();
}

function drawMercury(): Container {
  const g = new Graphics();
  softCircle(g, C, C + 6, 70, 0xdfe8f2, 0.35);
  g.ellipse(C, 138, 38, 6).fill({ color: 0x000000, alpha: 0.35 });
  dropPath(g, C, 22, 84, 114).fill(radial([[0, '#ffffff'], [0.25, '#e4e9ef'], [0.65, '#8d96a3'], [1, '#2f3540']], 0.4, 0.55, 0.7, 0.5, 0.6));
  dropPath(g, C, 22, 84, 114).stroke({ width: 2.5, color: 0xffffff, alpha: 0.7 });
  // Spiegelungen
  g.ellipse(64, 96, 9, 20).fill({ color: 0xffffff, alpha: 0.75 });
  g.ellipse(98, 118, 12, 5).fill({ color: 0x1d222b, alpha: 0.35 });
  g.ellipse(102, 86, 5, 9).fill({ color: 0xffffff, alpha: 0.35 });
  const c = new Container();
  c.addChild(g);
  return c;
}

function drawHydrogen(): Container {
  const g = new Graphics();
  const col = SYMBOL_VISUALS[SYM.HYDROGEN].color;
  softCircle(g, C, C, 66, col, 0.35);
  const r = 36;
  g.circle(C, C, r).fill(radial([[0, hexa(0xffffff, 0.05)], [0.7, hexa(col, 0.18)], [0.92, hexa(col, 0.55)], [1, hexa(0xffffff, 0.9)]]));
  g.circle(C, C, r).stroke({ width: 2.5, color: 0xd8fdff, alpha: 0.9 });
  // irisierender Rand
  const arc = (rr: number, a0: number, a1: number) => g.moveTo(C + Math.cos(a0) * rr, C + Math.sin(a0) * rr).arc(C, C, rr, a0, a1);
  arc(r - 4, 0.2, 1.6).stroke({ width: 3, color: 0xff9cf2, alpha: 0.45, cap: 'round' });
  arc(r - 4, 3.6, 4.6).stroke({ width: 3, color: 0xfff59c, alpha: 0.4, cap: 'round' });
  arc(r - 6, 3.4, 4.5).stroke({ width: 4, color: 0xffffff, alpha: 0.85, cap: 'round' });
  gloss(g, 68, 66, 9, 6, 0.95);
  // kleine Begleitblasen
  for (const [x, y, rr] of [[118, 54, 9], [42, 112, 7], [116, 118, 5]] as const) {
    g.circle(x, y, rr).fill({ color: col, alpha: 0.15 });
    g.circle(x, y, rr).stroke({ width: 1.5, color: 0xd8fdff, alpha: 0.85 });
    g.circle(x - rr * 0.35, y - rr * 0.35, rr * 0.28).fill({ color: 0xffffff, alpha: 0.9 });
  }
  const c = new Container();
  c.addChild(g);
  return c;
}

function drawIron(): Container {
  const g = new Graphics();
  softCircle(g, C, C, 66, 0xc0603a, 0.3);
  g.ellipse(C, 136, 46, 7).fill({ color: 0x000000, alpha: 0.4 });
  const top = [80, 32, 126, 56, 80, 80, 34, 56];
  const left = [34, 56, 80, 80, 80, 132, 34, 108];
  const right = [80, 80, 126, 56, 126, 108, 80, 132];
  g.poly(top).fill(linear([[0, '#a4a9b3'], [1, '#6c717b']]));
  g.poly(left).fill(linear([[0, '#5b5f68'], [1, '#2c2e33']]));
  g.poly(right).fill(linear([[0, '#7b808a'], [1, '#41444b']]));
  // Rostflecken
  const rust = [[48, 92, 8], [60, 116, 6], [110, 100, 9], [96, 120, 5], [70, 50, 6], [104, 62, 4]] as const;
  for (const [x, y, r] of rust) g.circle(x, y, r).fill({ color: 0x9b3f1c, alpha: 0.45 });
  // rostrote Kanten
  for (const f of [top, left, right]) g.poly(f).stroke({ width: 4, color: 0xb5502a, alpha: 0.85, join: 'round' });
  g.moveTo(80, 80).lineTo(80, 132).stroke({ width: 2, color: 0xe08a5c, alpha: 0.6 });
  g.moveTo(34, 56).lineTo(80, 32).lineTo(126, 56).stroke({ width: 2, color: 0xe4e8ee, alpha: 0.8 });
  gloss(g, 72, 50, 16, 5, 0.45);
  const c = new Container();
  c.addChild(g);
  return c;
}

function flaskPath(g: Graphics): Graphics {
  return g
    .moveTo(66, 22)
    .lineTo(94, 22)
    .lineTo(94, 58)
    .bezierCurveTo(118, 70, 136, 100, 134, 118)
    .quadraticCurveTo(132, 138, 112, 138)
    .lineTo(48, 138)
    .quadraticCurveTo(28, 138, 26, 118)
    .bezierCurveTo(24, 100, 42, 70, 66, 58)
    .closePath();
}

function drawScatter(frame: number, frames: number): Container {
  const c = new Container();
  const g = new Graphics();
  const col = SYMBOL_VISUALS[SYM.SCATTER].color;
  const h = (frame / frames) * 360;
  softCircle(g, C, C + 10, 78, hsl(h + 300, 1, 0.6), 0.6);
  // Glaskörper
  flaskPath(g).fill({ color: 0xffffff, alpha: 0.12 });
  c.addChild(g);
  // Flüssigkeit (maskiert auf den Kolben)
  const liquid = new Graphics();
  const wave = Math.sin((frame / frames) * Math.PI * 2) * 4;
  liquid
    .moveTo(10, 86 + wave)
    .bezierCurveTo(50, 78 - wave, 100, 94 + wave, 150, 84 - wave)
    .lineTo(150, 150)
    .lineTo(10, 150)
    .closePath()
    .fill(linear([
      [0, hexa(hsl(h, 1, 0.6))],
      [0.33, hexa(hsl(h + 80, 1, 0.6))],
      [0.66, hexa(hsl(h + 170, 1, 0.6))],
      [1, hexa(hsl(h + 260, 1, 0.6))],
    ], 0, 0, 1, 0));
  liquid.rect(10, 82, 140, 70).fill(linear([[0, hexa(0xffffff, 0.35)], [0.4, hexa(0xffffff, 0)], [1, hexa(0x000000, 0.35)]]));
  // Blasen in der Flüssigkeit
  for (let i = 0; i < 7; i++) {
    const bx = 44 + ((i * 37) % 76);
    const by = 130 - (((i * 23 + frame * 9) % 44));
    liquid.circle(bx, by, 2.5 + (i % 3)).fill({ color: 0xffffff, alpha: 0.7 });
  }
  const mask = new Graphics();
  flaskPath(mask).fill(0xffffff);
  liquid.mask = mask;
  c.addChild(mask, liquid);
  const fg = new Graphics();
  // Glanz & Kontur
  flaskPath(fg).stroke({ width: 4, color: 0xffffff, alpha: 0.9, join: 'round' });
  fg.roundRect(60, 16, 40, 10, 4).fill({ color: 0xffffff, alpha: 0.95 });
  fg.roundRect(60, 16, 40, 10, 4).stroke({ width: 2, color: col, alpha: 0.8 });
  fg.moveTo(72, 30).lineTo(72, 56).stroke({ width: 3, color: 0xffffff, alpha: 0.55, cap: 'round' });
  fg.moveTo(42, 104).bezierCurveTo(40, 90, 52, 76, 64, 70).stroke({ width: 4, color: 0xffffff, alpha: 0.55, cap: 'round' });
  c.addChild(fg);
  return c;
}

function drawOrbCore(): Container {
  const g = new Graphics();
  // in Graustufen, damit per Tint eingefärbt werden kann
  softCircle(g, C, C, 78, 0xffffff, 0.6);
  g.circle(C, C, 52).fill(radial([[0, '#ffffff'], [0.3, '#e8e8e8'], [0.75, '#8a8a8a'], [1, '#3a3a3a']], 0.5, 0.45, 0.55, 0.5, 0.5));
  g.circle(C, C, 52).stroke({ width: 3, color: 0xffffff, alpha: 0.9 });
  g.circle(C, C, 46).stroke({ width: 2, color: 0xffffff, alpha: 0.25 });
  gloss(g, 62, 56, 16, 9, 0.8);
  const c = new Container();
  c.addChild(g);
  return c;
}

function drawOrbTendrils(): Container {
  const g = new Graphics();
  // deterministische "Blitz"-Ranken
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 7; k++) {
    const a0 = (k / 7) * Math.PI * 2 + rnd() * 0.4;
    let x = C, y = C;
    g.moveTo(x, y);
    for (let s = 1; s <= 6; s++) {
      const r = (s / 6) * 48;
      const a = a0 + (rnd() - 0.5) * 0.8;
      x = C + Math.cos(a) * r;
      y = C + Math.sin(a) * r;
      g.lineTo(x, y);
    }
    g.stroke({ width: 2, color: 0xffffff, alpha: 0.75, cap: 'round', join: 'round' });
  }
  softCircle(g, C, C, 22, 0xffffff, 0.9);
  const c = new Container();
  c.addChild(g);
  return c;
}

// ───────────────────────── Partikel ─────────────────────────

function particleGfx(kind: 'dot' | 'spark' | 'star' | 'drop' | 'shard' | 'ring' | 'puff' | 'glow'): { c: Container; size: number } {
  const g = new Graphics();
  let size = 32;
  switch (kind) {
    case 'dot':
      softCircle(g, 16, 16, 16, 0xffffff, 1);
      g.circle(16, 16, 4).fill({ color: 0xffffff, alpha: 1 });
      break;
    case 'glow':
      size = 128;
      g.circle(64, 64, 64).fill(radial([[0, hexa(0xffffff, 1)], [0.25, hexa(0xffffff, 0.55)], [0.6, hexa(0xffffff, 0.15)], [1, hexa(0xffffff, 0)]]));
      break;
    case 'spark':
      size = 48;
      g.ellipse(24, 24, 22, 4).fill(radial([[0, hexa(0xffffff, 1)], [0.5, hexa(0xffffff, 0.6)], [1, hexa(0xffffff, 0)]]));
      g.ellipse(24, 24, 10, 1.6).fill({ color: 0xffffff });
      break;
    case 'star': {
      const s = 16, k = 3;
      softCircle(g, 16, 16, 12, 0xffffff, 0.7);
      g.poly([16, 16 - s, 16 + k, 16 - k, 16 + s, 16, 16 + k, 16 + k, 16, 16 + s, 16 - k, 16 + k, 16 - s, 16, 16 - k, 16 - k]).fill(0xffffff);
      break;
    }
    case 'drop':
      g.circle(16, 16, 11).fill(radial([[0, '#ffffff'], [0.5, '#d9dee6'], [1, '#6d7480']], 0.35, 0.3, 0.7, 0.5, 0.5));
      g.circle(12, 12, 3.5).fill({ color: 0xffffff });
      break;
    case 'shard':
      g.poly([4, 26, 16, 2, 28, 22]).fill(0xffffff);
      g.poly([4, 26, 16, 2, 16, 18]).fill({ color: 0x000000, alpha: 0.25 });
      break;
    case 'ring':
      size = 64;
      g.circle(32, 32, 28).stroke({ width: 4, color: 0xffffff, alpha: 1 });
      g.circle(32, 32, 24).stroke({ width: 6, color: 0xffffff, alpha: 0.25 });
      break;
    case 'puff':
      size = 64;
      softCircle(g, 32, 32, 32, 0xffffff, 0.55);
      break;
  }
  const c = new Container();
  c.addChild(g);
  return { c, size };
}

function drawCoin(): Container {
  const g = new Graphics();
  g.circle(32, 32, 30).fill(linear([[0, '#fff2a8'], [0.5, '#ffc21a'], [1, '#b06a06']], 0, 0, 1, 1));
  g.circle(32, 32, 30).stroke({ width: 3, color: 0x8a4a03 });
  g.circle(32, 32, 22).stroke({ width: 2.5, color: 0xfff0a0, alpha: 0.9 });
  // stilisiertes Atom-Prägebild
  for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3]) g.poly(ellipsePts(32, 32, 15, 6, a, 24)).stroke({ width: 1.8, color: 0x9a5a05, alpha: 0.9 });
  g.circle(32, 32, 4).fill(0x9a5a05);
  gloss(g, 24, 20, 10, 5, 0.8);
  const c = new Container();
  c.addChild(g);
  return c;
}

function drawGem(): Container {
  const g = new Graphics();
  g.poly([8, 22, 20, 8, 44, 8, 56, 22, 32, 58]).fill(linear([[0, '#ffffff'], [0.5, '#bff4ff'], [1, '#6fb8ff']]));
  g.poly([8, 22, 56, 22, 32, 58]).fill({ color: 0x6fb8ff, alpha: 0.35 });
  g.poly([20, 8, 32, 22, 44, 8]).fill({ color: 0xffffff, alpha: 0.6 });
  g.poly([8, 22, 20, 8, 44, 8, 56, 22, 32, 58]).stroke({ width: 2, color: 0xffffff, alpha: 0.9, join: 'round' });
  const c = new Container();
  c.addChild(g);
  return c;
}

function drawFrameGlow(): Container {
  const g = new Graphics();
  const w = TEX, r = 30;
  for (let i = 0; i < 8; i++) {
    g.roundRect(4 + i, 4 + i, w - 8 - i * 2, w - 8 - i * 2, r).stroke({ width: 2, color: 0xffffff, alpha: 0.12 + (8 - i) * 0.06 });
  }
  g.roundRect(6, 6, w - 12, w - 12, r).stroke({ width: 4, color: 0xffffff, alpha: 1 });
  const c = new Container();
  c.addChild(g);
  return c;
}

// ───────────────────────── Aufbau ─────────────────────────

export function buildTextures(renderer: Renderer): TextureBank {
  const res = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const bake = (c: Container, size = TEX): Texture => {
    const t = renderer.generateTexture({ target: c, frame: new Rectangle(0, 0, size, size), resolution: res, antialias: true });
    c.destroy({ children: true });
    return t;
  };

  const SHEEN_FRAMES = 14;
  const CARBON_FRAMES = 12;
  const SCATTER_FRAMES = 12;

  const symbols = {} as Record<SymbolId, SymbolTextures>;
  const objectFrames: Record<SymbolId, () => Container[]> = {
    [SYM.GOLD]: () => [drawGold(null), ...Array.from({ length: SHEEN_FRAMES }, (_, i) => drawGold(i / (SHEEN_FRAMES - 1)))],
    [SYM.URANIUM]: () => [drawUranium()],
    [SYM.CARBON]: () => Array.from({ length: CARBON_FRAMES }, (_, i) => drawCarbon(i, CARBON_FRAMES)),
    [SYM.NEON]: () => [drawNeon()],
    [SYM.OXYGEN]: () => [drawOxygen()],
    [SYM.COPPER]: () => [drawCopper()],
    [SYM.MERCURY]: () => [drawMercury()],
    [SYM.HYDROGEN]: () => [drawHydrogen()],
    [SYM.IRON]: () => [drawIron()],
    [SYM.SCATTER]: () => Array.from({ length: SCATTER_FRAMES }, (_, i) => drawScatter(i, SCATTER_FRAMES)),
    [SYM.ORB]: () => [drawOrbCore()],
  };
  for (const key of Object.keys(objectFrames)) {
    const id = Number(key) as SymbolId;
    const v = SYMBOL_VISUALS[id];
    symbols[id] = {
      tile: bake(drawTile(v.color, id === SYM.SCATTER || id === SYM.ORB)),
      frames: objectFrames[id]().map((c) => bake(c)),
    };
  }

  const p = (k: Parameters<typeof particleGfx>[0]) => {
    const { c, size } = particleGfx(k);
    return bake(c, size);
  };

  return {
    symbols,
    glow: p('glow'),
    dot: p('dot'),
    spark: p('spark'),
    star: p('star'),
    drop: p('drop'),
    shard: p('shard'),
    ring: p('ring'),
    puff: p('puff'),
    orbTendrils: bake(drawOrbTendrils()),
    frameGlow: bake(drawFrameGlow()),
    coin: bake(drawCoin(), 64),
    gem: bake(drawGem(), 64),
  };
}
