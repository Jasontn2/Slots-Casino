/**
 * Monte-Carlo-Simulation der Spielmathematik.
 *
 *   npm run simulate                          # 10 Mio. Spins, Zufalls-Seed
 *   npm run simulate -- --spins 1000000 --seed 42 --buys 50000
 */
import { BONUS_BUY_COST_X, MAX_WIN_X } from '../src/config/math';
import { SlotEngine } from '../src/core/engine';

function arg(name: string, fallback: number): number {
  const i = process.argv.indexOf(`--${name}`);
  if (i >= 0 && process.argv[i + 1]) return Number(process.argv[i + 1]);
  return fallback;
}

const SPINS = arg('spins', 10_000_000);
const BUYS = arg('buys', 100_000);
const SEED = arg('seed', (Date.now() & 0x7fffffff) >>> 0);

const BUCKETS: [string, number, number][] = [
  ['0x', 0, 0],
  ['< 1x', 0, 1],
  ['1x – 2x', 1, 2],
  ['2x – 5x', 2, 5],
  ['5x – 10x', 5, 10],
  ['10x – 25x  (BIG)', 10, 25],
  ['25x – 50x  (MEGA)', 25, 50],
  ['50x – 100x (EPIC)', 50, 100],
  ['100x – 1000x (ELEMENTAL)', 100, 1000],
  ['1000x – 5000x', 1000, MAX_WIN_X],
  ['5000x (Max Win)', MAX_WIN_X, Infinity],
];

function bucketOf(x: number): number {
  if (x === 0) return 0;
  if (x >= MAX_WIN_X) return BUCKETS.length - 1;
  for (let b = 1; b < BUCKETS.length; b++) if (x > BUCKETS[b][1] - 1e-12 && x < BUCKETS[b][2]) return b;
  return 1;
}

const pct = (v: number) => `${(v * 100).toFixed(3)} %`;
const fmt = (v: number) => v.toLocaleString('de-CH', { maximumFractionDigits: 2 });

function main() {
  const engine = new SlotEngine(SEED);
  let baseWin = 0;
  let bonusWin = 0;
  let hits = 0;
  let triggers = 0;
  let maxWin = 0;
  let maxBonus = 0;
  let sumSq = 0;
  let capped = 0;
  let retriggers = 0;
  let fsSpins = 0;
  const dist = new Array<number>(BUCKETS.length).fill(0);
  const t0 = performance.now();
  const progressEvery = Math.max(1, Math.floor(SPINS / 20));

  for (let i = 1; i <= SPINS; i++) {
    const r = engine.playRound();
    baseWin += r.basePaid;
    const w = r.totalWin;
    if (r.freeSpins) {
      triggers++;
      bonusWin += w - r.basePaid;
      retriggers += r.freeSpins.retriggers;
      fsSpins += r.freeSpins.spins.length;
      if (w > maxBonus) maxBonus = w;
    }
    if (w > 0) hits++;
    if (w > maxWin) maxWin = w;
    if (r.capped) capped++;
    sumSq += w * w;
    dist[bucketOf(w)]++;
    if (i % progressEvery === 0) {
      const rtp = (baseWin + bonusWin) / i;
      process.stdout.write(`\r  ${((i / SPINS) * 100).toFixed(0).padStart(3)} %  RTP bisher ${pct(rtp)}   `);
    }
  }
  const secs = (performance.now() - t0) / 1000;
  process.stdout.write('\r' + ' '.repeat(60) + '\r');

  const total = baseWin + bonusWin;
  const rtp = total / SPINS;
  const variance = sumSq / SPINS - rtp * rtp;
  const sd = Math.sqrt(variance);
  // 95%-Konfidenzintervall für den RTP-Schätzer
  const ci = (1.96 * sd) / Math.sqrt(SPINS);

  console.log('');
  console.log('════════════════ ELEMENTAL RUSH – Simulation ════════════════');
  console.log(`  Seed                 ${SEED}`);
  console.log(`  Spins                ${fmt(SPINS)}   (${fmt(SPINS / secs)} Spins/s, ${secs.toFixed(1)} s)`);
  console.log('');
  console.log(`  RTP gesamt           ${pct(rtp)}   (95%-KI ± ${(ci * 100).toFixed(2)} %)`);
  console.log(`    davon Basisspiel   ${pct(baseWin / SPINS)}`);
  console.log(`    davon Freispiele   ${pct(bonusWin / SPINS)}`);
  console.log(`  Trefferquote         ${pct(hits / SPINS)}   (1 von ${(SPINS / hits).toFixed(2)})`);
  console.log(`  Freispiele           1 von ${(SPINS / Math.max(1, triggers)).toFixed(1)} Spins  (${fmt(triggers)}×)`);
  console.log(`  Ø Freispiele/Bonus   ${(fsSpins / Math.max(1, triggers)).toFixed(2)}   Retrigger/Bonus ${(retriggers / Math.max(1, triggers)).toFixed(3)}`);
  console.log(`  Ø Bonusgewinn        ${(bonusWin / Math.max(1, triggers)).toFixed(2)}x`);
  console.log(`  Größter Gewinn       ${fmt(maxWin)}x   (größter Bonus ${fmt(maxBonus)}x)`);
  console.log(`  Max-Win erreicht     ${capped}×`);
  console.log(`  Standardabweichung   ${sd.toFixed(2)}  (Volatilitätsindex ${(1.645 * sd).toFixed(1)})`);
  console.log('');
  console.log('  Gewinnverteilung (x Einsatz, ganze Runde)');
  for (let b = 0; b < BUCKETS.length; b++) {
    const n = dist[b];
    const share = n / SPINS;
    const oneIn = n > 0 ? `1 von ${fmt(SPINS / n)}` : '–';
    const bar = '█'.repeat(Math.min(40, Math.round(Math.sqrt(share) * 60)));
    console.log(`    ${BUCKETS[b][0].padEnd(26)} ${pct(share).padStart(10)}  ${oneIn.padEnd(18)} ${bar}`);
  }

  if (BUYS > 0) {
    const buyEngine = new SlotEngine((SEED ^ 0x5bd1e995) >>> 0);
    let buyWin = 0;
    let buyMax = 0;
    let buySq = 0;
    for (let i = 0; i < BUYS; i++) {
      const r = buyEngine.buyBonus();
      buyWin += r.totalWin;
      buySq += r.totalWin * r.totalWin;
      if (r.totalWin > buyMax) buyMax = r.totalWin;
    }
    const mean = buyWin / BUYS;
    const bsd = Math.sqrt(buySq / BUYS - mean * mean);
    console.log('');
    console.log(`  Bonus Buy (${fmt(BUYS)} Käufe à ${BONUS_BUY_COST_X}x)`);
    console.log(`    RTP                ${pct(mean / BONUS_BUY_COST_X)}   (95%-KI ± ${((1.96 * bsd) / Math.sqrt(BUYS) / BONUS_BUY_COST_X * 100).toFixed(2)} %)`);
    console.log(`    Ø Gewinn           ${mean.toFixed(2)}x   größter ${fmt(buyMax)}x`);
  }
  console.log('═════════════════════════════════════════════════════════════');
}

main();
