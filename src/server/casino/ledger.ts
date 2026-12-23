import { minStake, owed, type CasinoAward, type CasinoResult, type CasinoSummary } from "../../shared/casino/types.ts";

export type Account = {
  readonly seat: number;
  chips: number;
  inPlay: number;
  readonly startingCredit: number;
  extraCreditTaken: number;
  creditCount: number;
  roundsPlayed: number;
  biggestWin: number;
  totalWagered: number;
};

export const totalCredit = (a: Account) => a.startingCredit + a.extraCreditTaken;
export const net = (a: Account) => a.chips - totalCredit(a);

// Einzige Stelle, die Konten ändert. Einsätze werden gebunden, nicht abgebucht: `chips` springt erst bei `settle`,
// und ein Abbruch braucht keine Rückbuchung.
export class Ledger {
  readonly #accounts = new Map<number, Account>();
  readonly #credit: number;

  constructor(credit: number) {
    this.#credit = credit;
  }

  // Nach Platznummer sortiert.
  get accounts(): readonly Readonly<Account>[] {
    return [...this.#accounts.values()].sort((a, b) => a.seat - b.seat);
  }

  has(seat: number) {
    return this.#accounts.has(seat);
  }

  // Je Platz genau ein Konto, auch für Nachzügler mit vollem Startkredit.
  open(seat: number) {
    if (this.#accounts.has(seat)) return false;
    this.#accounts.set(seat, {
      seat,
      chips: this.#credit,
      inPlay: 0,
      startingCredit: this.#credit,
      extraCreditTaken: 0,
      creditCount: 0,
      roundsPlayed: 0,
      biggestWin: 0,
      totalWagered: 0,
    });
    return true;
  }

  chips(seat: number) {
    return this.#accounts.get(seat)?.chips ?? 0;
  }

  free(seat: number) {
    const account = this.#accounts.get(seat);
    return account ? account.chips - account.inPlay : 0;
  }

  bind(seat: number, amount: number) {
    const account = this.#accounts.get(seat);
    if (!account || !Number.isSafeInteger(amount) || amount <= 0 || amount > this.free(seat)) return false;
    account.inPlay += amount;
    return true;
  }

  // Nachkredit nur für Pleitiers ohne laufenden Einsatz. Ein Doppeltipp scheitert deshalb am neuen Guthaben.
  canCredit(seat: number) {
    const account = this.#accounts.get(seat);
    return !!account && !account.inPlay && account.chips < minStake;
  }

  // Der Zins erhöht nur die Schuld, der Saldo sinkt also sofort um ihn.
  credit(seat: number, amount: number, interest: number) {
    const account = this.#accounts.get(seat);
    if (!account || !this.canCredit(seat)) return false;
    account.chips += amount;
    account.extraCreditTaken += owed(amount, interest);
    account.creditCount++;
    return true;
  }

  release() {
    for (const account of this.#accounts.values()) account.inPlay = 0;
  }

  // Bucht das Rundenende für alle gebundenen Einsätze. Die Auszahlung enthält den Einsatz.
  settle(payouts: ReadonlyMap<number, number>): CasinoResult[] {
    return this.accounts
      .filter((a) => a.inPlay > 0)
      .map(({ seat }) => {
        const account = this.#accounts.get(seat)!;
        const stake = account.inPlay;
        const payout = payouts.get(seat) ?? 0;
        account.chips += payout - stake;
        account.inPlay = 0;
        account.roundsPlayed++;
        account.totalWagered += stake;
        account.biggestWin = Math.max(account.biggestWin, payout - stake);
        return { seat, stake, payout };
      });
  }

  // Kassensturz: gleicher Saldo heißt gleicher Rang (1, 1, 3), innerhalb davon nach Platznummer.
  summary(): CasinoSummary {
    const sorted = [...this.accounts].sort((a, b) => net(b) - net(a) || a.seat - b.seat);
    return {
      ranks: sorted.map((a) => ({ seat: a.seat, rank: 1 + sorted.filter((other) => net(other) > net(a)).length })),
      house: sorted.reduce((sum, a) => sum - net(a), 0),
      awards: this.awards(),
    };
  }

  // Titel des Abends, bei Gleichstand für alle Betroffenen. Ohne gespielte Runde gibt es keine.
  private awards(): CasinoAward[] {
    const list = this.accounts;
    if (!list.some((a) => a.roundsPlayed)) return [];
    const best = (kind: CasinoAward["kind"], score: (a: Account) => number): CasinoAward => {
      const value = Math.max(...list.map(score));
      return { kind, seats: list.filter((a) => score(a) === value).map((a) => a.seat), value };
    };
    return [
      ...(list.length > 1 ? [best("roller", net)] : []),
      ...[best("debt", (a) => a.extraCreditTaken), best("lucky", (a) => a.biggestWin)].filter((a) => a.value > 0),
    ];
  }
}
