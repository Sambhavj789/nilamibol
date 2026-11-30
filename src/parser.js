// Turns one spoken sentence from the auction into data. It never fills a gap with a guess:
// anything it cannot find stays null, and the dialog asks for it.
import { tokenize, fold } from './text.js';
import { findAmounts, isNumberToken, isRupeeWord } from './numbers.js';

const words = (list) => list.split(/\s+/).filter(Boolean).map(fold);

const aliasMap = (groups) => {
  const map = new Map();
  for (const [name, list] of Object.entries(groups)) for (const word of words(list)) map.set(word, name);
  return map;
};

export const CROPS = aliasMap({
  tamatar: 'tamatar tamater tomato tomatar tometo',
  aloo: 'aloo alu potato potaito',
  pyaz: 'pyaz pyaaz pyaj pyas kanda onion aniyan',
  gobhi: 'gobhi gobi cauliflower',
  baingan: 'baingan bengan brinjal',
  mirch: 'mirch mirchi chilli chili',
});

export const UNITS = aliasMap({
  // The last row is what Chrome's recogniser actually returns for "crate".
  crate: 'crate crates kret krets cret karet kairet kairets kairat carat karat grade great gret kah create creat',
  bori: 'bori boriya boriyan bora bag bags baig katta katte kattha',
  kilo: 'kilo kg kilos kilogram',
  quintal: 'quintal kvintal kuintal kuntal',
});

const STOP = new Set(words(`
  ko ne se ka ke ki aur hai hain tha thi rupaye rate bhav bhaav mein me par per bika bika biki becha liya
  kharidar buyer farmer kisan lot nahi nahin haan han galat radd cancel sorry matlab phir fir bhi to ab aaj
  ret bayar khariddar pharmar phasal kvantiti oke yas kainsal kainsil sori rupae rupya rupye
  wala maal fasal crop quantity are arre accha achha suno chalo wait kitna kitni kitne dena lena kya raha
  rahi laga lagaa total pakka yes no ok theek sahi karo kar do dena lene dene hua gaya ji jee bhai sahab
`));

const FIELD_WORDS = new Map([
  ...words('rate ret bhav bhaav daam').map((w) => [w, 'rate']),
  ...words('buyer bayar kharidar khareedar khariddar').map((w) => [w, 'buyer']),
  ...words('kisan farmer pharmar').map((w) => [w, 'farmer']),
  ...words('crop fasal phasal').map((w) => [w, 'crop']),
  ...words('quantity kvantiti matra').map((w) => [w, 'quantity']),
]);

const YES = new Set(words('haan han ha yes yas oke sahi theek thik ok okay pakka'));
const NO = new Set(words('nahi nahin no na'));
const CANCEL = new Set(words('galat radd cancel kainsal kainsil'));
const CORRECTOR = new Set(words('nahi nahin sorry matlab'));

export const isNameToken = (t) =>
  !!t && /^[a-z]+$/.test(t.raw) && t.raw.length > 1 &&
  !STOP.has(t.key) && !CROPS.has(t.key) && !UNITS.has(t.key) && !isNumberToken(t) && !isRupeeWord(t);

export const titleCase = (s) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

// A run of name words that ends just before `end`.
function nameBefore(tokens, end) {
  let start = end;
  // "salim bhai ko": skip the honorific between the name and "ko"
  while (start > 0 && ['ji', 'jee', 'bhai', 'sahab'].includes(tokens[start - 1].key)) start--;
  const stop = start;
  while (start > 0 && stop - start < 3 && isNameToken(tokens[start - 1])) start--;
  return start === stop ? null : { start, end: stop, name: titleCase(tokens.slice(start, stop).map((t) => t.raw).join(' ')) };
}

function firstName(tokens, skip = null) {
  for (let i = 0; i < tokens.length; i++) {
    if (!isNameToken(tokens[i]) || (skip && i >= skip.start && i < skip.end)) continue;
    let end = i;
    while (end < tokens.length && end - i < 3 && isNameToken(tokens[end]) && !(skip && end === skip.start)) end++;
    return titleCase(tokens.slice(i, end).map((t) => t.raw).join(' '));
  }
  return null;
}

// "dhai sau... nahi, teen sau": whatever is said after the last correction wins.
function afterCorrection(tokens, found) {
  if (found.length < 2) return found;
  for (let i = found.length - 1; i > 0; i--) {
    const between = tokens.slice(found[i - 1].end, found[i].start);
    if (between.some((t) => CORRECTOR.has(t.key))) return found.slice(i);
  }
  return found;
}

export function readNumbers(tokens) {
  const amounts = findAmounts(tokens);
  const quantities = amounts.filter((a, i) => {
    if (!UNITS.has(tokens[a.end]?.key)) return false;
    // In "barah crate saade teen sau" only the number directly before a unit is a quantity.
    return !(i > 0 && a.hasRupee);
  });
  // "... 350 rupaye crate" or "350 per crate" after a quantity is still the rate.
  const usedQuantities = quantities.length > 1 && !hasCorrection(tokens, quantities) ? quantities.slice(0, 1) : quantities;
  const rates = amounts.filter((a) => !usedQuantities.includes(a));
  const quantity = afterCorrection(tokens, usedQuantities).at(-1);
  const rateValues = [...new Set(afterCorrection(tokens, rates).map((a) => a.value))];
  return {
    qty: quantity ? quantity.value : null,
    unit: quantity ? UNITS.get(tokens[quantity.end].key) : null,
    rates: rateValues,
    amounts,
  };
}

function hasCorrection(tokens, found) {
  return found.slice(1).some((a, i) => tokens.slice(found[i].end, a.start).some((t) => CORRECTOR.has(t.key)));
}

export function parseLot(text) {
  const tokens = tokenize(text).filter((t) => t.key !== '|');
  const { qty, unit, rates } = readNumbers(tokens);
  const cropToken = tokens.findLast((t) => CROPS.has(t.key));
  const ko = tokens.findLastIndex((t) => t.key === 'ko');
  const buyer = ko > 0 ? nameBefore(tokens, ko) : null;
  return {
    farmer: firstName(tokens, buyer),
    crop: cropToken ? CROPS.get(cropToken.key) : null,
    qty,
    unit,
    rate: rates.length === 1 ? rates[0] : null,
    rateOptions: rates.length > 1 ? rates : null,
    buyer: buyer?.name ?? null,
  };
}

export const hasDevanagari = (text) => /[ऀ-ॿ]/.test(text);

export function classify(text) {
  const tokens = tokenize(text).filter((t) => t.key !== '|');
  const keys = tokens.map((t) => t.key);
  const has = (list) => words(list).some((w) => keys.includes(w));
  if (!keys.length) return { type: 'empty' };
  const { qty, unit, rates, amounts } = readNumbers(tokens);

  if (has('kitna kitni kitne') && has('dena lena dene lene baaki')) {
    const role = has('lena lene') ? 'buyer' : 'farmer';
    const marker = tokens.findIndex((t) => ['ka', 'ki', 'se', 'ko'].includes(t.key));
    const name = marker > 0 ? nameBefore(tokens, marker)?.name : firstName(tokens);
    return { type: 'due', role, name: name ?? null };
  }
  if (!amounts.length && has('bhav bhaav rate') && has('kya kitna aaj raha')) {
    const crop = tokens.find((t) => CROPS.has(t.key));
    if (crop) return { type: 'rates', crop: CROPS.get(crop.key) };
  }

  const field = FIELD_WORDS.get(keys[0]);
  if (field && tokens.length > 1) return { type: 'correct', field, tokens: tokens.slice(1) };

  const lot = parseLot(text);
  const looksLikeLot =
    (lot.crop && (amounts.length || lot.buyer)) || (lot.buyer && lot.farmer && amounts.length);
  if (looksLikeLot) return { type: 'lot', lot };

  if (!amounts.length && keys.length <= 4) {
    if (keys.some((k) => CANCEL.has(k))) return { type: 'cancel' };
    if (NO.has(keys[0])) return { type: 'no' };
    if (YES.has(keys[0])) return { type: 'yes' };
  }
  // "10 crate" on its own corrects the quantity.
  if (qty !== null && !rates.length && !tokens.some(isNameToken)) return { type: 'correct', field: 'quantity', tokens };

  return { type: 'answer', tokens, qty, unit, rates };
}
