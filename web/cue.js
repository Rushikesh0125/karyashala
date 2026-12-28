// Decides what the wings do while it is the actor's turn. Pure logic: no sound, no clock of its own.
//
//   silence -> hint (first two words) -> full line -> the other actor covers and the scene goes on
//
// `wait` is the line's own allowance for a dramatic pause, so a held moment is not treated as a lost line.

export const AFTER_HINT = 3, AFTER_FULL = 5;

export function createCue({ wait, now }) {
  let quietSince = now, step = 0, started = false;
  return {
    get helped() { return step; },
    /** The actor called for the line. First its opening words, then all of it, as often as they ask. */
    ask(t) { quietSince = t; step = step === 0 && !started ? 1 : 2; return step === 1 ? 'hint' : 'full'; },
    /** Call often. `speaking`: is the actor making sound. `busy`: a whisper is playing or words are being checked. */
    tick(t, { speaking, busy }) {
      if (speaking || busy) { quietSince = t; started ||= speaking; return null; }
      const limit = step === 0 ? wait : step === 1 ? AFTER_HINT : AFTER_FULL;
      if (t - quietSince < limit) return null;
      quietSince = t;
      // Someone who is stuck halfway needs the rest of the line, not its first words again.
      step = step === 0 && started ? 2 : step + 1;
      return step === 1 ? 'hint' : step === 2 ? 'full' : 'cover';
    },
  };
}
