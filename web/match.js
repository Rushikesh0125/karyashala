// Compares what the actor said with the line in the script.
// Actors paraphrase and speech recognition has its own spellings, so this is forgiving on purpose.

const DIGITS = { 0: 'शून्य', 1: 'एक', 2: 'दो', 3: 'तीन', 4: 'चार', 5: 'पांच' };

export function words(text) {
  return text.normalize('NFD').toLowerCase()
    .replace(/[\u093c\u09bc]/g, '')     // nukta: ग़ and ग count as the same
    .replace(/[\u200b-\u200d]/g, '')    // invisible joiners
    .replace(/['’]/g, '')              // don't and dont
    .replace(/[\u0901\u0902]/g, 'ं')   // chandrabindu and anusvara are used interchangeably
    .replace(/[०-९]/g, (d) => d.charCodeAt(0) - 0x966)
    .replace(/\b[0-5]\b/g, (d) => DIGITS[d])
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .split(/\s+/).filter(Boolean);
}

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    }
    row = next;
  }
  return row[b.length];
}

const same = (a, b) => a === b || distance(a, b) <= Math.floor(Math.max(a.length, b.length) / 3);

// Stricter than same(), or a short word nobody said would be forgiven inside a long one.
const joined = (a, b) => a === b || (a.length === b.length && distance(a, b) <= 1);

/** The first words of a line: enough to jog a memory. Must agree with hint() in voices.py. */
export function hintOf(line) {
  const w = line.split(/\s+/);
  return w.slice(0, w.length > 3 ? 2 : 1).join(' ').replace(/[।.,?!]+$/, '');
}

/** Which words of the line were said, in order. */
export function match(line, said) {
  const want = words(line), got = words(said);
  // Speech recognition also joins and splits words: बसा बाई can come back as बसाबाई.
  const steps = (i, j) => [
    [1, 1, same(want[i], got[j])],
    [2, 1, i + 1 < want.length && joined(want[i] + want[i + 1], got[j])],
    [1, 2, j + 1 < got.length && joined(want[i], got[j] + got[j + 1])],
  ].filter((s) => s[2]);
  const best = Array.from({ length: want.length + 1 }, () => new Array(got.length + 1).fill(0));
  for (let i = want.length - 1; i >= 0; i--) {
    for (let j = got.length - 1; j >= 0; j--) {
      best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], ...steps(i, j).map(([a, b]) => best[i + a][j + b] + a));
    }
  }
  const hit = want.map(() => false);
  for (let i = 0, j = 0; i < want.length && j < got.length;) {
    const step = steps(i, j).find(([a, b]) => best[i][j] === best[i + a][j + b] + a);
    if (step) { hit.fill(true, i, i + step[0]); i += step[0]; j += step[1]; }
    else if (best[i + 1][j] >= best[i][j + 1]) i++;
    else j++;
  }
  const count = hit.filter(Boolean).length;
  const share = want.length ? count / want.length : 1;
  // The line is over once its end was heard, even if a word was swapped along the way.
  // Much longer speech is something else that happens to contain these words.
  const ended = hit.slice(-2).some(Boolean);
  return { hit, share, done: share >= 0.85 || (ended && share >= 0.55 && got.length <= (want.length > 3 ? want.length * 2 : want.length + 1)) };
}
