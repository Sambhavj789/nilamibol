// Reads spoken amounts (and mandi style "three fifty"): "500", "paanch sau", "dhai hazaar", "saade teen sau", "five hundred", "2k".
import { fold } from './text.js';

// Keys are in folded spelling (see fold() in text.js).
const HINDI = {
  ek: 1, do: 2, tin: 3, char: 4, panch: 5, che: 6, chhe: 6, chah: 6, chhah: 6, sat: 7, ath: 8, nau: 9,
  das: 10, gyarah: 11, gyara: 11, barah: 12, bara: 12, terah: 13, tera: 13, chaudah: 14, chauda: 14,
  pandrah: 15, pandra: 15, solah: 16, sola: 16, satrah: 17, atharah: 18, unnis: 19, bis: 20, pachis: 25,
  tis: 30, paintis: 35, chalis: 40, paintalis: 45, pachas: 50, pachpan: 55, sath: 60, painsath: 65,
  sattar: 70, pachhattar: 75, pachattar: 75, assi: 80, pachasi: 85, nabbe: 90, pachanve: 95,
};
// English is matched on the raw spelling because fold() would change "three" and "fourteen".
const ENGLISH = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const MULTIPLIERS = { sau: 100, hundred: 100, hazar: 1000, hajar: 1000, thousand: 1000, thousa: 1000, lakh: 100000, lac: 100000 };
const BASES = { dedh: 1.5, derh: 1.5, dhai: 2.5, adhai: 2.5, arhai: 2.5 };
// "sari" is how the recogniser often writes "saade" ("साड़ी 300"); read as 300 it would be a wrong rate.
const OFFSETS = { sava: 0.25, sade: 0.5, sadhe: 0.5, sarhe: 0.5, sari: 0.5, paune: -0.25 };

// These are also ordinary Hindi words ("likh do", "ke saath"), so alone they are not amounts.
const AMBIGUOUS = new Set(['do', 'ek', 'sat', 'sath', 'tera', 'bara', 'one']);

const RUPEE = new Set(['rupaye', 'rupae', 'rupye', 'rupay', 'rupya', 'rupaya', 'rupaiya', 'rupaiye', 'rupe', 'rupee', 'rupees', 'rupis', 'rs', 'inr'].map(fold));
const UNITS = new Set(
  ['crate', 'crates', 'kret', 'krets', 'cret', 'karet', 'kairet', 'kairets', 'kairat', 'carat', 'karat', 'grade', 'great', 'gret', 'kah', 'create', 'creat', 'katta', 'katte', 'kattha', 'baig', 'kuntal', 'quintal', 'kvintal', 'kuintal', 'bora', 'boriya', 'boriyan', 'bag', 'bags', 'kilogram', 'kilo', 'kg', 'gram', 'gm', 'litre', 'liter', 'packet', 'pocket', 'piece', 'pis', 'pcs', 'dozen', 'darjan', 'bori', 'box', 'dabba', 'peti', 'bottle', 'meter', 'baje', 'tarikh', 'din', 'mahine'].map(fold),
);

export const isRupeeWord = (token) => !!token && RUPEE.has(token.key);

export function isNumberToken(token) {
  if (!token) return false;
  const { raw, key } = token;
  return (
    /^\d+(\.\d+)?k?$/.test(raw) ||
    Object.hasOwn(ENGLISH, raw) ||
    Object.hasOwn(HINDI, key) ||
    Object.hasOwn(MULTIPLIERS, raw) ||
    Object.hasOwn(MULTIPLIERS, key) ||
    Object.hasOwn(BASES, key) ||
    Object.hasOwn(OFFSETS, key)
  );
}

const lookup = (table, token) => {
  if (Object.hasOwn(table, token.raw)) return table[token.raw];
  if (Object.hasOwn(table, token.key)) return table[token.key];
  return undefined;
};

function readGroup(tokens, start) {
  let total = 0;
  let current = 0;
  let offset = 0;
  let sawDigit = false;
  let sawMultiplier = false;
  let englishDigit = false;
  let i = start;

  for (; i < tokens.length; i++) {
    const t = tokens[i];
    const digits = /^(\d+(?:\.\d+)?)(k?)$/.exec(t.raw);
    if (digits) {
      if (current || sawDigit) break; // "500 200" is two numbers
      current = Number(digits[1]);
      sawDigit = true;
      if (digits[2]) {
        total += current * 1000;
        current = 0;
        sawMultiplier = true;
      }
      continue;
    }
    const mult = lookup(MULTIPLIERS, t);
    if (mult) {
      const base = (current || (offset ? 1 : total && mult === 100 ? 0 : 1)) + offset;
      if (mult === 100) current = base * 100;
      else {
        total += base * mult;
        current = 0;
      }
      offset = 0;
      sawMultiplier = true;
      continue;
    }
    if (Object.hasOwn(OFFSETS, t.key)) {
      if (current) break;
      offset = OFFSETS[t.key];
      continue;
    }
    if (Object.hasOwn(BASES, t.key)) {
      if (current) break;
      current = BASES[t.key];
      continue;
    }
    const english = lookup(ENGLISH, t);
    const value = english ?? lookup(HINDI, t);
    if (value !== undefined) {
      if (englishDigit && !sawMultiplier && english >= 20) {
        current = current * 100 + english;
        englishDigit = false;
        continue;
      }
      englishDigit = english !== undefined && english < 10 && current === 0 && !total;
      const tens = current % 100;
      const canAdd = current === 0 || tens === 0 || (tens >= 20 && tens % 10 === 0 && value < 10);
      if (!canAdd) break;
      // "teen sau chaar sau" is two rates, not 304 hundred.
      const after = tokens[i + 1] && lookup(MULTIPLIERS, tokens[i + 1]);
      if (current >= 100 && after === 100) break;
      current += value;
      continue;
    }
    break;
  }

  const end = i;
  if (end === start) return null;
  let value = total + current;
  // "sava do rupaye" has an offset but no multiplier.
  // "saade 300" may be how "saade teen sau" gets written: that is 350, not 300.5.
  const scale = !sawDigit || current % 100 ? 1 : current % 1000 ? 100 : 1000;
  if (offset && current) value += offset * scale;
  if (!value) return null;

  const single = end - start === 1;
  const hasRupee = isRupeeWord(tokens[end]) || isRupeeWord(tokens[start - 1]);
  if (single && !sawDigit && !sawMultiplier && !hasRupee && !(tokens[end] && UNITS.has(tokens[end].key)) && AMBIGUOUS.has(tokens[start].key)) return null;

  const isQuantity = !!tokens[end] && UNITS.has(tokens[end].key);
  return { value: Math.round(value * 100) / 100, start, end, hasRupee, isQuantity };
}

export function findAmounts(tokens) {
  const found = [];
  let i = 0;
  while (i < tokens.length) {
    const group = readGroup(tokens, i);
    if (group) {
      found.push(group);
      i = group.end;
    } else i++;
  }
  return found;
}

// One clear amount, or null so that the app asks instead of guessing money.
export function pickAmount(amounts) {
  const money = amounts.filter((a) => a.hasRupee || !a.isQuantity);
  if (money.length === 1) return money[0].value;
  const withRupee = money.filter((a) => a.hasRupee);
  if (withRupee.length === 1) return withRupee[0].value;
  return null;
}
