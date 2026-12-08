import { DAILY_BONUS, START_BALANCE } from '../config/math';

const KEY = 'er.session';

interface Persisted {
  balance: number;
  lastDaily: string | null;
}

export interface Stats {
  spins: number;
  totalBet: number;
  totalWin: number;
  biggestWin: number;
  bonuses: number;
  started: number;
}

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Sitzung: Spielgeld-Guthaben (Cent), Statistik, tägliches Gratis-Guthaben.
 * Alles ist Spielgeld und wird nur lokal im Browser gespeichert.
 */
export class Session {
  balance: number;
  private lastDaily: string | null;
  readonly stats: Stats = { spins: 0, totalBet: 0, totalWin: 0, biggestWin: 0, bonuses: 0, started: Date.now() };

  constructor() {
    let p: Persisted | null = null;
    try {
      p = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    } catch {
      p = null;
    }
    this.balance = p && Number.isFinite(p.balance) ? p.balance : Math.round(START_BALANCE * 100);
    this.lastDaily = p?.lastDaily ?? null;
    // Erster Besuch: Startguthaben reicht, Gratis-Guthaben gibt es ab dem nächsten Tag
    if (!p) this.lastDaily = today();
    this.save();
  }

  save(): void {
    localStorage.setItem(KEY, JSON.stringify({ balance: this.balance, lastDaily: this.lastDaily } satisfies Persisted));
  }

  get dailyAvailable(): boolean {
    return this.lastDaily !== today();
  }

  claimDaily(): number {
    if (!this.dailyAvailable) return 0;
    const cents = Math.round(DAILY_BONUS * 100);
    this.balance += cents;
    this.lastDaily = today();
    this.save();
    return cents;
  }

  reset(): void {
    this.balance = Math.round(START_BALANCE * 100);
    this.save();
  }

  debit(cents: number): void {
    this.balance -= cents;
    this.stats.totalBet += cents;
    this.save();
  }

  credit(cents: number): void {
    this.balance += cents;
    this.stats.totalWin += cents;
    this.stats.biggestWin = Math.max(this.stats.biggestWin, cents);
    this.save();
  }
}
