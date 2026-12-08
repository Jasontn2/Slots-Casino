import { gsap } from 'gsap';
import { BET_LEVELS, BONUS_BUY_COST_X, COLS, DAILY_BONUS, DEFAULT_BET_INDEX, FREE_SPINS_TRIGGER, RETRIGGER_SCATTERS, ROWS, SYM } from '../config/math';
import { SlotEngine, idx } from '../core/engine';
import type { RoundResult, SpinOutcome } from '../core/types';
import { AudioManager, haptic } from '../audio/AudioManager';
import { BOARD_H, BOARD_W } from '../render/Board';
import { Overlays } from '../render/Overlays';
import type { Scene } from '../render/Scene';
import { wait } from '../render/tween';
import { Hud, formatCredits } from '../ui/Hud';
import { confirmBonusBuy, modalOpen, openDailyBonus, openInfo, openSettings, openStats } from '../ui/Modals';
import { Session } from './Session';

const TURBO_SCALE = 1.9;
const SLAM_SCALE = 4.5;

/**
 * Spielablauf: holt das komplette Rundenergebnis von der Engine und spielt es auf der Szene ab.
 * Die Darstellung entscheidet nichts – sie inszeniert nur das vorab berechnete Ergebnis.
 */
export class Game {
  private readonly engine = new SlotEngine();
  private readonly session = new Session();
  private betIndex = DEFAULT_BET_INDEX;
  private busy = false;
  private turbo = false;
  private slam = false;
  private autoplayLeft: number | null = null;
  private symbolImages: Record<number, string> = {};

  constructor(
    private readonly scene: Scene,
    private readonly hud: Hud,
    private readonly audio: AudioManager,
  ) {
    scene.setFormatter(formatCredits);
    hud.setBalance(this.session.balance);
    hud.setBet(this.bet, this.buyCost);
    hud.setWin(0);
    hud.setMuted(audio.settings.muted);
    // Startfeld: ein echter, gewinnloser Basis-Spin als Deko (aus separatem RNG, beeinflusst nichts)
    const deco = new SlotEngine();
    let start: SpinOutcome;
    do start = deco.spin('base');
    while (start.steps.length > 0 || start.scatterCount > 2);
    scene.board.setGrid(start.initialGrid);
    this.wireBoardHooks();
    this.refresh();
  }

  setSymbolImages(images: Record<number, string>): void {
    this.symbolImages = images;
  }

  get bet(): number {
    return BET_LEVELS[this.betIndex];
  }

  get betCents(): number {
    return Math.round(this.bet * 100);
  }

  get buyCost(): number {
    return this.betCents * BONUS_BUY_COST_X;
  }

  // ───────────── Board-Ereignisse → Sound/Haptik ─────────────

  private landedScatters = 0;
  private scatterNeeded = FREE_SPINS_TRIGGER;

  private wireBoardHooks(): void {
    this.scene.board.hooks = {
      onLand: (col, row, symbol) => {
        if (symbol === SYM.SCATTER) {
          this.landedScatters++;
          this.audio.play('scatterLand', { rate: Math.pow(2, (this.landedScatters - 1) / 12) });
          this.scene.meter.setLevel(this.landedScatters, this.scatterNeeded);
          haptic(20);
          if (this.landedScatters >= this.scatterNeeded) this.scene.mascot.setMood('excited', 2);
        } else if (row === ROWS - 1) {
          this.audio.play('land', { rate: 0.85 + col * 0.07, volume: 0.6 });
        }
      },
      onPop: (symbols, chain) => {
        for (const s of symbols) this.audio.pop(s, chain);
        haptic(12 + chain * 4);
      },
    };
  }

  // ───────────── Steuerung ─────────────

  private applySpeed(): void {
    gsap.globalTimeline.timeScale(this.slam ? SLAM_SCALE : this.turbo ? TURBO_SCALE : 1);
  }

  changeBet(delta: number): void {
    if (this.busy) return;
    this.betIndex = Math.max(0, Math.min(BET_LEVELS.length - 1, this.betIndex + delta));
    this.audio.play('click');
    this.hud.setBet(this.bet, this.buyCost);
    this.refresh();
  }

  toggleTurbo(): void {
    this.turbo = !this.turbo;
    this.audio.play('click');
    this.hud.setTurbo(this.turbo);
    this.applySpeed();
  }

  resetBalance(): void {
    if (this.busy) return;
    this.session.reset();
    this.audio.play('coin');
    this.hud.setBalance(this.session.balance);
    this.hud.flashBalance();
    this.refresh();
  }

  startAutoplay(n: number): void {
    if (this.autoplayLeft !== null) return;
    this.autoplayLeft = n;
    this.hud.setAutoplay(n);
    if (!this.busy) void this.nextAuto();
  }

  stopAutoplay(): void {
    this.autoplayLeft = null;
    this.hud.setAutoplay(null);
  }

  private async nextAuto(): Promise<void> {
    if (this.autoplayLeft === null) return;
    if (this.autoplayLeft <= 0 || this.session.balance < this.betCents) {
      this.stopAutoplay();
      return;
    }
    this.autoplayLeft--;
    this.hud.setAutoplay(this.autoplayLeft);
    await this.startRound('spin');
  }

  toggleMute(): void {
    this.audio.setMuted(!this.audio.settings.muted);
    this.hud.setMuted(this.audio.settings.muted);
  }

  showInfo(): void {
    this.audio.play('click');
    openInfo(this.symbolImages, this.betCents);
  }

  showStats(): void {
    this.audio.play('click');
    openStats(() => this.session.stats, () => this.session.balance);
  }

  showSettings(): void {
    this.audio.play('click');
    openSettings(this.audio.settings, (m, s, muted) => {
      this.audio.setVolumes(m, s);
      this.audio.setMuted(muted);
      this.hud.setMuted(muted);
    });
  }

  /** Tippen aufs Spielfeld: Overlay weiterschalten bzw. Hochzählen überspringen. */
  tap(): void {
    if (this.scene.overlays.tap()) return;
    this.scene.skipRollup();
  }

  /** Spin-Button / Leertaste */
  spinPressed(): void {
    if (modalOpen()) return;
    if (this.scene.overlays.tap()) return;
    if (this.busy) {
      // Slam Stop: alles Weitere läuft im Zeitraffer, Hochzählen springt ans Ende
      if (!this.slam) {
        this.slam = true;
        this.applySpeed();
      }
      this.scene.skipRollup();
      return;
    }
    if (this.autoplayLeft !== null) {
      this.stopAutoplay();
      return;
    }
    void this.startRound('spin');
  }

  bonusBuyPressed(): void {
    if (this.busy) return;
    this.audio.play('click');
    if (this.session.balance < this.buyCost) return;
    confirmBonusBuy(this.buyCost, () => void this.startRound('buy'));
  }

  checkDailyBonus(): void {
    if (!this.session.dailyAvailable) return;
    const amount = Math.round(DAILY_BONUS * 100);
    openDailyBonus(amount, () => {
      const got = this.session.claimDaily();
      if (got <= 0) return;
      this.audio.play('coin');
      this.audio.play('win');
      haptic([30, 40, 30]);
      this.animateBalance(this.session.balance - got, this.session.balance);
      this.scene.mascot.cheer(2);
      this.scene.overlays.sparkle();
      this.refresh();
    });
  }

  private animateBalance(from: number, to: number): void {
    const o = { v: from };
    gsap.to(o, { v: to, duration: 1.4, ease: 'power2.out', onUpdate: () => this.hud.setBalance(Math.round(o.v)) });
    this.hud.flashBalance();
  }

  private refresh(): void {
    const canSpin = this.session.balance >= this.betCents;
    this.hud.showReset(this.session.balance < Math.round(BET_LEVELS[0] * 100));
    this.hud.setBusy(this.busy, this.session.balance >= this.buyCost);
    this.hud.setSpinEnabled(this.busy || canSpin);
  }

  // ───────────── Runde ─────────────

  private async startRound(kind: 'spin' | 'buy'): Promise<void> {
    if (this.busy) return;
    const betCents = this.betCents;
    const cost = kind === 'buy' ? this.buyCost : betCents;
    if (this.session.balance < cost) {
      this.stopAutoplay();
      this.refresh();
      return;
    }
    this.busy = true;
    this.session.debit(cost);
    this.session.stats.spins++;
    this.hud.setBalance(this.session.balance);
    this.hud.setWin(0);
    this.refresh();
    this.audio.play('spin');
    haptic(10);

    const round = kind === 'buy' ? this.engine.buyBonus() : this.engine.playRound();
    if (round.freeSpins) this.session.stats.bonuses++;
    const winCents = Math.round(round.totalWin * betCents);
    try {
      await this.playRound(round, betCents, cost);
    } catch (err) {
      console.error(err);
    } finally {
      this.session.credit(winCents);
      this.hud.setBalance(this.session.balance);
      this.hud.setWin(winCents, winCents < cost);
      this.busy = false;
      this.slam = false;
      this.applySpeed();
      this.refresh();
    }
    if (this.autoplayLeft !== null) {
      await wait(this.turbo ? 0.15 : 0.35);
      void this.nextAuto();
    }
  }

  private async playRound(round: RoundResult, betCents: number, cost: number): Promise<void> {
    const scene = this.scene;
    scene.resetWin();
    scene.setInfo(round.kind === 'buy' ? 'BONUS GEKAUFT – DER REAKTOR STARTET …' : '');
    this.scatterNeeded = FREE_SPINS_TRIGGER;
    await this.playSpin(round.base, betCents, 0);
    const baseCents = Math.round(round.basePaid * betCents);

    if (round.freeSpins && round.freeSpins.spins.length > 0) {
      await this.playFreeSpins(round, betCents);
      return;
    }
    scene.setInfo('');
    await this.celebrate(baseCents, betCents, cost, round.capped);
  }

  /** Feiern proportional zur Gewinnhöhe; Gewinne unter dem Einsatz werden neutral angezeigt. */
  private async celebrate(winCents: number, betCents: number, cost: number, capped: boolean): Promise<void> {
    const scene = this.scene;
    scene.meter.drain();
    if (winCents <= 0) return;
    if (winCents < cost) {
      scene.setWinTone(true);
      scene.mascot.setMood('neutral', 1.2);
      return;
    }
    const tier = Overlays.tierFor(winCents, betCents);
    if (tier < 0 && !capped) {
      const x = winCents / betCents;
      this.audio.play(x >= 3 ? 'win' : 'smallWin');
      scene.mascot.cheer(x >= 5 ? 2 : 1);
      haptic(x >= 5 ? [20, 30, 20] : 20);
      if (x >= 5) scene.fx.burst('sparks', scene.winText.x, scene.winText.y, 0xffe36b, 0xffffff, 1.5);
      return;
    }
    scene.mascot.cheer(3);
    haptic([60, 40, 80, 40, 120]);
    this.slam = false;
    this.applySpeed();
    await scene.overlays.presentWin({ cents: winCents, betCents, format: formatCredits, maxWin: capped });
  }

  /**
   * Spielt einen einzelnen Spin ab: Feld fällt raus, neues Feld fällt spaltenweise ein, Kaskaden, Orbs.
   * Gibt den angezeigten Spin-Gewinn (Cent) zurück.
   */
  private async playSpin(o: SpinOutcome, betCents: number, paidCapX?: number): Promise<number> {
    const scene = this.scene;
    const board = scene.board;
    this.landedScatters = 0;
    scene.meter.setLevel(0, this.scatterNeeded);
    await board.dropOut();

    // Spalten fallen von links nach rechts ein. Anticipation: fehlt nur noch ein Scatter,
    // fallen die restlichen Spalten verlangsamt ein (Glow, Riser, leichter Zoom).
    const needed = this.scatterNeeded;
    let scatters = 0;
    let anticipating = false;
    let riser: number | null = null;
    const pending: Promise<void>[] = [];
    for (let c = 0; c < COLS; c++) {
      const cells = Array.from({ length: ROWS }, (_, r) => o.initialGrid[idx(c, r)]);
      const anticipate = scatters >= needed - 1;
      if (anticipate) {
        await Promise.all(pending);
        if (!anticipating) {
          anticipating = true;
          riser = this.audio.play('riser');
          scene.mascot.setMood('nervous');
          void scene.zoomTo(board.x + BOARD_W / 2, board.y + BOARD_H / 2, 1.05, 0.6);
        }
        this.audio.play('heartbeat', { volume: 0.8 });
        board.setColumnGlow(c, true);
        await board.dropColumn(c, cells, true);
        board.setColumnGlow(c, false);
      } else {
        pending.push(board.dropColumn(c, cells));
        await wait(0.07);
      }
      scatters += cells.filter((x) => x.s === SYM.SCATTER).length;
    }
    await Promise.all(pending);
    if (anticipating) {
      this.audio.stop('riser', riser);
      void scene.resetZoom(0.5);
      if (scatters < needed) scene.mascot.setMood('idle');
    }

    // Kaskaden
    let shown = 0;
    let chain = 0;
    for (const step of o.steps) {
      chain++;
      await board.pulseWins(step.removed);
      scene.showChain(chain);
      if (chain >= 2) scene.mascot.setMood('happy', 1.5);
      shown += Math.round(step.stepWin * betCents);
      void scene.rollWinTo(shown, betCents, () => this.audio.play('tick', { volume: 0.5 }));
      await board.explode(step.removed, chain);
      await board.collapse(step);
      // durch Nachfallen gelandete Scatter
      const sc = board.scatterIndices().length;
      if (sc !== this.landedScatters) {
        this.landedScatters = sc;
        scene.meter.setLevel(sc, needed);
      }
    }
    if (chain > 0) scene.hideChain();

    if (o.scatterWin > 0) {
      board.highlightSymbols(SYM.SCATTER, true);
      this.audio.play('scatterLand', { rate: 1.5 });
      shown += Math.round(o.scatterWin * betCents);
      await scene.rollWinTo(shown, betCents);
    }

    if (o.multiplierApplied) {
      // Orbs fliegen in den Summenmultiplikator, danach wird der Kaskadengewinn multipliziert
      const tumbleCents = Math.round(o.tumbleWin * betCents);
      await scene.rollWinTo(tumbleCents, betCents);
      let acc = o.multiplierBefore;
      await scene.flyOrbs(
        o.orbs,
        () => this.audio.play('orbFly'),
        (v) => {
          acc += v;
          scene.fsPanel.setMultiplier(acc, true);
          this.audio.play('orbHit', { rate: 1 + Math.min(0.5, acc / 200) });
          scene.shake(5, 0.2);
          haptic(25);
        },
      );
      scene.setWinLabel(`${formatCredits(tumbleCents)} × ${o.multiplierAfter}`);
      gsap.fromTo(scene.winText.scale, { x: 1.4, y: 1.4 }, { x: 1, y: 1, duration: 0.5, ease: 'back.out(3)' });
      this.audio.play('multiply');
      scene.shake(10, 0.35);
      scene.mascot.cheer(2);
      await wait(0.9);
      let total = Math.round(o.spinWin * betCents);
      if (paidCapX !== undefined) total = Math.min(total, Math.round(paidCapX * betCents));
      scene.resetWin();
      scene.setWinTone(false);
      await scene.rollWinTo(total, betCents, () => this.audio.play('tick', { volume: 0.5 }));
      shown = total;
    }
    return shown;
  }

  private async playFreeSpins(round: RoundResult, betCents: number): Promise<void> {
    const scene = this.scene;
    const board = scene.board;
    const fs = round.freeSpins!;
    const baseCents = Math.round(round.basePaid * betCents);

    // ── Übergang: Blitz, Zoom auf die Kolben, Kettenreaktion ──
    this.slam = false;
    this.applySpeed();
    scene.mascot.cheer(3);
    board.highlightSymbols(SYM.SCATTER, true);
    if (baseCents > 0) await scene.rollWinTo(baseCents, betCents);
    await wait(0.6);
    this.audio.play('flash');
    void scene.overlays.flash(0.5, 0.85);
    const scat = round.base.scatterPositions;
    const pts = scat.map((i) => scene.cellPoint(i));
    const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
    const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
    await scene.zoomTo(cx, cy, 1.25, 0.8);
    for (let k = 0; k < scat.length; k++) {
      board.blast(scat[k], 2 + k * 0.4);
      this.audio.play('boom', { rate: Math.pow(2, k / 12), volume: 0.8 });
      scene.shake(10 + k * 3, 0.3);
      haptic(40);
      await wait(0.22);
    }
    this.audio.play('flash');
    void scene.overlays.flash(0.8, 1);
    await scene.resetZoom(0.4);
    scene.meter.drain();

    // ── Intro ──
    this.audio.setMusic('free');
    scene.setFreeMode(true);
    scene.fsPanel.setSpins(0, fs.initialAwarded);
    scene.fsPanel.setMultiplier(0);
    this.audio.play('fsIntro');
    await scene.overlays.freeSpinsIntro(fs.initialAwarded);

    // ── Freispiele ──
    let total = fs.initialAwarded;
    this.scatterNeeded = RETRIGGER_SCATTERS;
    for (const entry of fs.spins) {
      scene.fsPanel.setSpins(entry.number, total, true);
      scene.setInfo(`FREISPIEL-GEWINN: ${formatCredits(Math.round(entry.cumulative * betCents - entry.paid * betCents))}`);
      scene.resetWin();
      this.audio.play('spin', { volume: 0.7 });
      await this.playSpin(entry.outcome, betCents, entry.paid);
      const spinCents = Math.round(entry.paid * betCents);
      scene.setInfo(`FREISPIEL-GEWINN: ${formatCredits(Math.round(entry.cumulative * betCents))}`);
      if (spinCents >= betCents * 5) {
        scene.mascot.cheer(spinCents >= betCents * 20 ? 2 : 1);
        this.audio.play('win', { volume: 0.7 });
      }
      if (entry.outcome.freeSpinsAwarded > 0) {
        total = entry.totalAfter;
        this.audio.play('retrigger');
        board.highlightSymbols(SYM.SCATTER, true);
        scene.shake(8, 0.4);
        haptic([30, 30, 30]);
        await scene.overlays.banner(`+${entry.outcome.freeSpinsAwarded} FREISPIELE`, 'Retrigger!');
        scene.fsPanel.setSpins(entry.number, total, true);
      }
      scene.meter.drain();
      await wait(0.35);
    }

    // ── Abschluss ──
    const totalCents = Math.round(round.totalWin * betCents);
    this.slam = false;
    this.applySpeed();
    this.audio.play('fsEnd');
    await wait(0.4);
    await scene.overlays.presentWin({
      cents: totalCents,
      betCents,
      format: formatCredits,
      header: 'FREISPIELE BEENDET',
      always: true,
      maxWin: round.capped,
    });
    scene.setFreeMode(false);
    this.audio.setMusic('base');
    scene.setInfo('');
    scene.resetWin();
    await scene.rollWinTo(totalCents, betCents);
    if (totalCents >= betCents) scene.mascot.cheer(2);
    this.scatterNeeded = FREE_SPINS_TRIGGER;
  }
}
