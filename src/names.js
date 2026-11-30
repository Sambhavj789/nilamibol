// Matches a spoken name against today's list of farmers or buyers.
import { tokenize } from './text.js';

const parts = (name) => tokenize(name).map((t) => t.key).filter((k) => k !== '|');
const squash = (name) => parts(name).join('');
// Hindi transliteration sometimes keeps an extra "a" ("raamaprasaad" for Ramprasad).
// "वर्मा" reads "varma" where the list says "Verma".
const skeleton = (name) => {
  const s = squash(name).replace(/er/g, 'ar');
  return s.slice(0, 1) + s.slice(1).replace(/a/g, '');
};

export const sameSound = (a, b) => skeleton(a) === skeleton(b);

function oneEditApart(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  // two neighbouring letters swapped: "Mohna" / "Mohan"
  if (a.length === b.length && a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)) return true;
  const skipA = a.length >= b.length ? 1 : 0;
  const skipB = b.length >= a.length ? 1 : 0;
  return a.slice(i + skipA) === b.slice(i + skipB);
}

// Returns { match } or { options: [...] } or { unknown: true, near }.
export function matchName(spoken, list, { fromHindi = false } = {}) {
  const exact = list.filter((n) => squash(n) === squash(spoken));
  if (exact.length === 1) return { match: exact[0] };

  const wanted = parts(spoken);
  // Recognisers split one name in two ("Shiv Kumar" for the list's "Shivkumar Yadav").
  const opensWith = (n) => parts(n).some((_, i) => parts(n).slice(0, i + 1).join('') === squash(spoken));
  const partial = list.filter((n) => wanted.every((w) => parts(n).includes(w)) || opensWith(n));
  if (partial.length === 1) return { match: partial[0] };
  if (partial.length > 1) return { options: partial };

  if (fromHindi) {
    const loose = list.filter((n) => skeleton(n) === skeleton(spoken));
    if (loose.length === 1) return { match: loose[0] };
  }
  // A one-letter difference is only suggested, never silently accepted.
  return { unknown: true, near: list.find((n) => oneEditApart(squash(n), squash(spoken))) ?? null };
}
