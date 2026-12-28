// Keeps a public copy of the app from using up its owner's Sarvam credit or storage.
// Amounts are paise, worked out from Sarvam's price list and rounded up. Only totals are kept, never what anyone said.

const DAY = 86_400_000, IST = 19_800_000;
export const LIMITS = { day: 10_000, visitor: 3_000, shares: 25, bytes: 900_000_000 };
const TODAY = "Today's free use of Karyashala has run out. It starts again at midnight, India time. The sample scenes still work.";
const YOURS = 'You have reached the limit for one day. It starts again at midnight, India time. The sample scenes still work.';

export class Meter {
  /** `state` is a plain object, so it can be saved as it is. */
  constructor(state = {}, limits = LIMITS) {
    this.s = { day: 0, total: 0, who: {}, jobs: {}, takes: {}, ...state };
    this.limits = limits;
  }
  /** Forgets yesterday's visitors. */
  tidy(now) {
    const day = Math.floor((now + IST) / DAY);
    if (day !== this.s.day) Object.assign(this.s, { day, total: 0, who: {}, jobs: {} });
    for (const [id, t] of Object.entries(this.s.takes)) if (t.until < now) delete this.s.takes[id];
  }
  visitor(who) { return this.s.who[who] ??= { spent: 0, shares: 0 }; }

  /** Returns a refusal to show, or null when it's fine to go ahead. */
  spend(who, paise, now) {
    this.tidy(now);
    if (this.s.total + paise > this.limits.day) return TODAY;
    if ((this.s.who[who]?.spent ?? 0) + paise > this.limits.visitor) return YOURS;
    this.visitor(who).spent += paise;
    this.s.total += paise;
    return null;
  }
  /** Remembers what was set aside for a job whose real price is known only when it ends. */
  hold(who, job, paise) { this.s.jobs[job] = { who, paise }; }
  settle(job, paise) {
    const held = this.s.jobs[job];
    if (!held) return;
    delete this.s.jobs[job];
    const less = held.paise - paise;
    this.s.total -= less;
    this.visitor(held.who).spent -= less;
  }

  /** Makes room for a recording that will be kept until `until`. */
  room(who, take, bytes, until, now) {
    this.tidy(now);
    const used = Object.values(this.s.takes).reduce((n, t) => n + t.bytes, 0);
    if (used + bytes > this.limits.bytes) return 'There is no space for more shared recordings right now. Save yours to your device and try again tomorrow.';
    if ((this.s.who[who]?.shares ?? 0) >= this.limits.shares) return 'You have shared as many recordings as you can in one day.';
    this.visitor(who).shares++;
    (this.s.takes[take] ??= { bytes: 0, until }).bytes += bytes;
    return null;
  }
  free(take) { delete this.s.takes[take]; }
}
