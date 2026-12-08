import './hud.css';

export function formatCredits(cents: number): string {
  return (cents / 100).toLocaleString('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export interface HudHandlers {
  spin(): void;
  betDown(): void;
  betUp(): void;
  reset(): void;
  autoplay(count: number): void;
  stopAutoplay(): void;
  turbo(): void;
  bonusBuy(): void;
  info(): void;
  stats(): void;
  settings(): void;
  mute(): void;
}

const SPIN_ICON = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M50 32a18 18 0 1 1-6-13.4" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M47 8v14H33" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICONS = {
  info: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 11v6M12 7.2v.1" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>`,
  stats: `<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg>`,
  settings: `<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h2M10 17h10" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="16" cy="7" r="2.4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8" cy="17" r="2.4" fill="none" stroke="currentColor" stroke-width="2"/></svg>`,
  sound: `<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`,
  muted: `<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  turbo: `<svg viewBox="0 0 24 24"><path d="M13 2L4 14h7l-1 8 9-12h-7z" fill="currentColor"/></svg>`,
  auto: `<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 9l5 3-5 3z" fill="currentColor"/></svg>`,
  flask: `<svg viewBox="0 0 24 24"><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/><path d="M7 15h10l2 4H5z" fill="currentColor" opacity=".7"/></svg>`,
};

/** Steuerleiste unten (DOM, damit Touch-Ziele groß und Texte scharf bleiben). */
export class Hud {
  readonly root: HTMLElement;
  private readonly el: Record<string, HTMLElement> = {};
  private autoMenuOpen = false;

  constructor(root: HTMLElement, h: HudHandlers) {
    this.root = root;
    root.innerHTML = `
      <div class="hud-grid">
        <div class="hud-box area-balance"><div class="hud-label">Guthaben</div><div class="hud-value" data-k="balance">0.00</div></div>
        <div class="hud-box bet-box area-bet">
          <button class="round-btn" data-k="betDown" aria-label="Einsatz verringern">−</button>
          <div><div class="hud-label">Einsatz</div><div class="hud-value" data-k="bet">1.00</div></div>
          <button class="round-btn" data-k="betUp" aria-label="Einsatz erhöhen">+</button>
        </div>
        <div class="area-auto auto-wrap">
          <button class="tool-btn" data-k="auto" aria-label="Autoplay">${ICONS.auto}<span>AUTO</span></button>
          <div class="auto-menu hidden" data-k="autoMenu">
            <div class="hud-label">Autoplay</div>
            ${[10, 25, 50, 100].map((n) => `<button class="hud-btn" data-auto="${n}">${n}</button>`).join('')}
          </div>
        </div>
        <button class="spin-btn area-spin" data-k="spin" aria-label="Drehen (Leertaste)">${SPIN_ICON}<span class="auto-count hidden" data-k="autoCount"></span></button>
        <button class="tool-btn area-turbo" data-k="turbo" aria-label="Turbo">${ICONS.turbo}<span>TURBO</span></button>
        <div class="hud-box area-win"><div class="hud-label">Gewinn</div><div class="hud-value win" data-k="win">0.00</div></div>
        <button class="buy-btn area-buy" data-k="buy">${ICONS.flask}<span><b>BONUS</b><small data-k="buyCost">100.00</small></span></button>
      </div>
      <button class="hud-btn reset hidden" data-k="reset">GUTHABEN AUFFÜLLEN</button>
      <div class="footer-note">Nur Spielgeld – kein echtes Glücksspiel.</div>`;
    root.querySelectorAll<HTMLElement>('[data-k]').forEach((e) => (this.el[e.dataset.k!] = e));

    const corner = document.createElement('div');
    corner.className = 'corner-menu';
    corner.innerHTML = `
      <button class="icon-btn" data-c="info" aria-label="Info & Auszahlungen">${ICONS.info}</button>
      <button class="icon-btn" data-c="stats" aria-label="Statistik">${ICONS.stats}</button>
      <button class="icon-btn" data-c="settings" aria-label="Einstellungen">${ICONS.settings}</button>
      <button class="icon-btn" data-c="mute" aria-label="Ton an/aus">${ICONS.sound}</button>`;
    document.body.appendChild(corner);
    const c = (k: string) => corner.querySelector(`[data-c="${k}"]`) as HTMLElement;
    this.el.muteBtn = c('mute');
    c('info').addEventListener('click', () => h.info());
    c('stats').addEventListener('click', () => h.stats());
    c('settings').addEventListener('click', () => h.settings());
    c('mute').addEventListener('click', () => h.mute());

    this.el.spin.addEventListener('click', () => h.spin());
    this.el.betDown.addEventListener('click', () => h.betDown());
    this.el.betUp.addEventListener('click', () => h.betUp());
    this.el.reset.addEventListener('click', () => h.reset());
    this.el.turbo.addEventListener('click', () => h.turbo());
    this.el.buy.addEventListener('click', () => h.bonusBuy());
    this.el.auto.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.el.auto.classList.contains('active')) {
        h.stopAutoplay();
        return;
      }
      this.toggleAutoMenu(!this.autoMenuOpen);
    });
    root.querySelectorAll<HTMLElement>('[data-auto]').forEach((b) =>
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleAutoMenu(false);
        h.autoplay(Number(b.dataset.auto));
      }),
    );
    document.addEventListener('pointerdown', (e) => {
      if (this.autoMenuOpen && !this.el.autoMenu.contains(e.target as Node)) this.toggleAutoMenu(false);
    });
  }

  private toggleAutoMenu(open: boolean): void {
    this.autoMenuOpen = open;
    this.el.autoMenu.classList.toggle('hidden', !open);
  }

  get height(): number {
    return this.root.offsetHeight;
  }

  setBalance(cents: number): void {
    this.el.balance.textContent = formatCredits(cents);
  }

  setBet(bet: number, buyCostCents: number): void {
    this.el.bet.textContent = bet.toLocaleString('de-CH', { minimumFractionDigits: 2 });
    this.el.buyCost.textContent = formatCredits(buyCostCents);
  }

  setWin(cents: number, neutral = false): void {
    this.el.win.textContent = formatCredits(cents);
    this.el.win.classList.toggle('neutral', neutral);
  }

  setBusy(busy: boolean, canBuy: boolean): void {
    this.el.spin.classList.toggle('spinning', busy);
    (this.el.betDown as HTMLButtonElement).disabled = busy;
    (this.el.betUp as HTMLButtonElement).disabled = busy;
    (this.el.buy as HTMLButtonElement).disabled = busy || !canBuy;
  }

  setSpinEnabled(on: boolean): void {
    (this.el.spin as HTMLButtonElement).disabled = !on;
  }

  setAutoplay(remaining: number | null): void {
    const on = remaining !== null;
    this.el.auto.classList.toggle('active', on);
    this.el.autoCount.classList.toggle('hidden', !on);
    this.el.spin.classList.toggle('auto', on);
    this.el.autoCount.textContent = on ? String(remaining) : '';
    this.el.auto.querySelector('span')!.textContent = on ? 'STOPP' : 'AUTO';
  }

  setTurbo(on: boolean): void {
    this.el.turbo.classList.toggle('active', on);
  }

  setMuted(m: boolean): void {
    this.el.muteBtn.innerHTML = m ? ICONS.muted : ICONS.sound;
    this.el.muteBtn.classList.toggle('active', m);
  }

  showReset(show: boolean): void {
    this.el.reset.classList.toggle('hidden', !show);
  }

  /** Kurzes Aufleuchten des Guthabens (z. B. beim täglichen Bonus) */
  flashBalance(): void {
    const e = this.el.balance;
    e.classList.remove('flash');
    void e.offsetWidth;
    e.classList.add('flash');
  }
}
