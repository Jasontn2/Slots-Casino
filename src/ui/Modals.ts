import { BONUS_BUY_COST_X, DISPLAY_RTP, FREE_SPINS_AWARD, MAX_WIN_X, ORB_VALUES, PAYTABLE, RETRIGGER_AWARD, RETRIGGER_SCATTERS, SYM } from '../config/math';
import { SYMBOL_VISUALS } from '../config/symbols';
import type { Stats } from '../game/Session';
import { formatCredits } from './Hud';

interface ModalButton {
  label: string;
  kind?: 'primary' | 'ghost';
  onClick?: () => void;
}

let openCount = 0;

/** Ist gerade ein Dialog offen? (Leertaste soll dann nicht drehen) */
export function modalOpen(): boolean {
  return openCount > 0;
}

export function openModal(title: string, body: string | HTMLElement, buttons: ModalButton[] = [{ label: 'Schließen', kind: 'primary' }], cls = ''): { close: () => void; el: HTMLElement } {
  const back = document.createElement('div');
  back.className = 'modal-back';
  const box = document.createElement('div');
  box.className = `modal ${cls}`;
  box.innerHTML = `<div class="modal-head"><h2>${title}</h2><button class="modal-x" aria-label="Schließen">×</button></div><div class="modal-body"></div><div class="modal-foot"></div>`;
  const bodyEl = box.querySelector('.modal-body') as HTMLElement;
  if (typeof body === 'string') bodyEl.innerHTML = body;
  else bodyEl.appendChild(body);
  const foot = box.querySelector('.modal-foot') as HTMLElement;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    openCount--;
    back.classList.add('closing');
    setTimeout(() => back.remove(), 200);
  };
  for (const b of buttons) {
    const btn = document.createElement('button');
    btn.className = `hud-btn modal-btn ${b.kind ?? 'ghost'}`;
    btn.textContent = b.label;
    btn.addEventListener('click', () => {
      close();
      b.onClick?.();
    });
    foot.appendChild(btn);
  }
  box.querySelector('.modal-x')!.addEventListener('click', close);
  back.addEventListener('pointerdown', (e) => {
    if (e.target === back) close();
  });
  back.appendChild(box);
  document.body.appendChild(back);
  openCount++;
  return { close, el: box };
}

/** Info-Screen: Auszahlungstabelle mit Symbolgrafiken (ohne Text auf den Symbolen), Regeln, RTP. */
export function openInfo(images: Record<number, string>, betCents: number): void {
  const fmt = (x: number) => formatCredits(Math.round(x * betCents));
  const rows = PAYTABLE.map((p, s) => {
    const high = SYMBOL_VISUALS[s as keyof typeof SYMBOL_VISUALS].high;
    return `<div class="pay-card ${high ? 'high' : ''}">
      <img src="${images[s]}" alt="${SYMBOL_VISUALS[s as keyof typeof SYMBOL_VISUALS].name}" />
      <div class="pay-vals">
        <div><span>12+</span><b>${fmt(p[2])}</b></div>
        <div><span>10–11</span><b>${fmt(p[1])}</b></div>
        <div><span>8–9</span><b>${fmt(p[0])}</b></div>
      </div></div>`;
  }).join('');
  const orbList = ORB_VALUES.map((o) => `${o.value}×`).join(' · ');
  openModal(
    'Spielinfo',
    `
    <p class="muted">Werte für den aktuellen Einsatz von <b>${formatCredits(betCents)}</b>.</p>
    <h3>Auszahlungstabelle</h3>
    <div class="pay-grid">${rows}</div>
    <h3>Spezialsymbole</h3>
    <div class="special-row">
      <img src="${images[SYM.SCATTER]}" alt="Reaktor-Kolben" />
      <div><b>Reaktor-Kolben (Scatter)</b><br/>4+ irgendwo = <b>${FREE_SPINS_AWARD} Freispiele</b>.<br/>
      Zahlt zusätzlich: 4 = ${fmt(3)} · 5 = ${fmt(5)} · 6+ = ${fmt(100)}</div>
    </div>
    <div class="special-row">
      <img src="${images[SYM.ORB]}" alt="Katalysator-Orb" />
      <div><b>Katalysator-Orb (nur in den Freispielen)</b><br/>Werte: ${orbList}.<br/>
      Endet eine Kaskadenkette mit Gewinn, werden alle Orbs zum <b>Summenmultiplikator</b> addiert.
      Der Summenmultiplikator gilt für den Gewinn dieses Freispiels und wächst über die ganze Runde.</div>
    </div>
    <h3>Regeln</h3>
    <ul>
      <li>Spielfeld 6 × 5. Gewonnen wird mit <b>8 oder mehr gleichen Symbolen irgendwo</b> auf dem Feld.</li>
      <li><b>Tumble:</b> Gewinnsymbole verschwinden, die übrigen fallen nach, neue fallen von oben ein – solange neue Gewinne entstehen. Alle Gewinne einer Kette werden addiert.</li>
      <li>In den Freispielen bringen <b>${RETRIGGER_SCATTERS}+ Kolben</b> weitere <b>+${RETRIGGER_AWARD} Freispiele</b>.</li>
      <li><b>Bonus Buy:</b> Freispiele direkt für ${BONUS_BUY_COST_X}× Einsatz (${fmt(BONUS_BUY_COST_X)}). Der auslösende Spin stammt aus derselben Verteilung wie im normalen Spiel.</li>
      <li>Maximalgewinn: <b>${MAX_WIN_X.toLocaleString('de-CH')}× Einsatz</b> pro Runde. Wird er erreicht, endet die Runde.</li>
      <li>Leertaste/Spin während eines Spins beschleunigt alle Animationen (Slam Stop). Tippen überspringt das Hochzählen.</li>
      <li>Alle Ergebnisse stammen ausschließlich aus dem Zufallsgenerator und stehen vor der Animation fest.</li>
    </ul>
    <h3>Mathematik</h3>
    <p>Theoretischer RTP: <b>${DISPLAY_RTP.toFixed(2)} %</b> (Simulation mit 40 Mio. Spins). Bonus Buy: ca. 93,6 %.
    Volatilität: mittel bis hoch. Freispiele im Schnitt etwa 1 von 375 Spins.</p>
    <p class="disclaimer">Nur Spielgeld – kein echtes Glücksspiel. Guthaben hat keinen Geldwert und kann weder gekauft noch ausgezahlt werden.</p>`,
    undefined,
    'wide',
  );
}

export function openStats(getStats: () => Stats, balance: () => number): void {
  const body = document.createElement('div');
  const render = () => {
    const s = getStats();
    const secs = Math.floor((Date.now() - s.started) / 1000);
    const t = `${Math.floor(secs / 3600)}:${String(Math.floor((secs % 3600) / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
    const rtp = s.totalBet > 0 ? ((s.totalWin / s.totalBet) * 100).toFixed(1) + ' %' : '–';
    body.innerHTML = `<table class="stats">
      <tr><td>Gespielte Spins</td><td>${s.spins.toLocaleString('de-CH')}</td></tr>
      <tr><td>Gesamteinsatz</td><td>${formatCredits(s.totalBet)}</td></tr>
      <tr><td>Gesamtgewinn</td><td>${formatCredits(s.totalWin)}</td></tr>
      <tr><td>Ergebnis</td><td class="${s.totalWin - s.totalBet >= 0 ? 'pos' : 'neg'}">${formatCredits(s.totalWin - s.totalBet)}</td></tr>
      <tr><td>Größter Gewinn</td><td>${formatCredits(s.biggestWin)}</td></tr>
      <tr><td>Freispielrunden</td><td>${s.bonuses}</td></tr>
      <tr><td>Sitzungs-RTP</td><td>${rtp}</td></tr>
      <tr><td>Sitzungsdauer</td><td>${t}</td></tr>
      <tr><td>Guthaben</td><td>${formatCredits(balance())}</td></tr>
    </table>
    <p class="muted small">Kurzfristige Ergebnisse schwanken stark; der theoretische RTP gilt nur über sehr viele Spins.</p>`;
  };
  render();
  const timer = setInterval(render, 1000);
  const m = openModal('Statistik', body, [{ label: 'Schließen', kind: 'primary', onClick: () => clearInterval(timer) }]);
  const obs = new MutationObserver(() => {
    if (!document.body.contains(m.el)) {
      clearInterval(timer);
      obs.disconnect();
    }
  });
  obs.observe(document.body, { childList: true });
}

export function openSettings(cur: { music: number; sfx: number; muted: boolean }, onChange: (music: number, sfx: number, muted: boolean) => void): void {
  const body = document.createElement('div');
  body.innerHTML = `
    <label class="slider"><span>Musik</span><input type="range" min="0" max="100" value="${Math.round(cur.music * 100)}" data-s="music" /></label>
    <label class="slider"><span>Effekte</span><input type="range" min="0" max="100" value="${Math.round(cur.sfx * 100)}" data-s="sfx" /></label>
    <label class="check"><input type="checkbox" data-s="muted" ${cur.muted ? 'checked' : ''}/> <span>Ton aus</span></label>
    <p class="muted small">Tastatur: <b>Leertaste</b> = Drehen / Slam Stop · Tippen auf das Spielfeld überspringt das Hochzählen.</p>`;
  const q = (k: string) => body.querySelector(`[data-s="${k}"]`) as HTMLInputElement;
  const fire = () => onChange(Number(q('music').value) / 100, Number(q('sfx').value) / 100, q('muted').checked);
  body.querySelectorAll('input').forEach((i) => i.addEventListener('input', fire));
  openModal('Einstellungen', body);
}

export function confirmBonusBuy(costCents: number, onConfirm: () => void): void {
  openModal(
    'Bonus kaufen?',
    `<div class="buy-confirm">
      <div class="buy-flask">⚗️</div>
      <p>${FREE_SPINS_AWARD} Freispiele für <b>${formatCredits(costCents)}</b> Spielgeld kaufen?</p>
      <p class="muted small">Entspricht ${BONUS_BUY_COST_X}× deinem aktuellen Einsatz. Der Gewinn ist nicht garantiert und kann kleiner als der Preis sein.</p>
    </div>`,
    [
      { label: 'Abbrechen', kind: 'ghost' },
      { label: 'Kaufen', kind: 'primary', onClick: onConfirm },
    ],
  );
}

export function openDailyBonus(amountCents: number, onClaim: () => void): void {
  const coins = Array.from({ length: 14 }, (_, i) => `<i style="--d:${(i * 0.13).toFixed(2)}s;--x:${(Math.sin(i * 2.3) * 120).toFixed(0)}px"></i>`).join('');
  openModal(
    'Willkommen zurück!',
    `<div class="daily">
      <div class="daily-coins">${coins}</div>
      <div class="daily-amount">+${formatCredits(amountCents)}</div>
      <p>Dein tägliches Gratis-Guthaben (Spielgeld) liegt bereit.</p>
    </div>`,
    [{ label: 'Einsammeln', kind: 'primary', onClick: onClaim }],
    'daily-modal',
  );
}
