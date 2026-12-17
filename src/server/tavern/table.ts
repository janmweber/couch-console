// Turn-Manager: Zugreihenfolge ist die Reihenfolge der Tischplätze, zyklisch.

// Sucht ab dem Platz nach `from` den ersten, der `ok` erfüllt. `from` selbst kommt zuletzt dran.
export function nextSeat(
  order: readonly number[],
  from: number,
  ok: (seat: number) => boolean,
): number | undefined {
  const start = order.indexOf(from);
  for (let i = 1; i <= order.length; i++) {
    const seat = order[(start + i) % order.length];
    if (ok(seat)) return seat;
  }
}

// Erster passender Platz ab `from` einschließlich.
export function seatFrom(
  order: readonly number[],
  from: number,
  ok: (seat: number) => boolean,
): number | undefined {
  return ok(from) ? from : nextSeat(order, from, ok);
}
