import { key, neutralize } from "../../shared/platformer.ts";

export function direction(x: number, y: number) {
  if (Math.hypot(x, y) < 0.22) return 0;
  let bits = 0;
  if (Math.abs(x) > Math.abs(y) * 0.45) bits |= x < 0 ? key.left : key.right;
  if (Math.abs(y) > Math.abs(x) * 0.45) bits |= y < 0 ? key.up : key.down;
  return bits;
}

export class Inputs {
  private contacts = new Map<number | string, number>();
  private mask = 0;
  private send: (mask: number) => void;

  constructor(send: (mask: number) => void) {
    this.send = send;
  }

  update(id: number | string, bits: number) {
    if (bits) this.contacts.set(id, bits);
    else this.contacts.delete(id);
    let next = 0;
    for (const value of this.contacts.values()) next |= value;
    next = neutralize(next);
    if (this.mask === next) return;
    this.mask = next;
    this.send(next);
  }

  clear() {
    this.contacts.clear();
    this.update("reset", 0);
  }
}
