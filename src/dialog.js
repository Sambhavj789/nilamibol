// The auction conversation. UI and tests both talk to the app through handle().
import { tokenize } from './text.js';
import { classify, readNumbers, hasDevanagari, isNameToken, titleCase, CROPS, UNITS } from './parser.js';
import { matchName, sameSound } from './names.js';
import {
  newLot, saveLot, findLot, setStatus, isComplete, totalPaise, rupees, dueFor, rateRange, unusualRate,
} from './lots.js';

export const newSession = () => ({ currentId: null, ask: null });

const MAX_RATE = 1_000_000; // rupees per unit; above this it is a mis-hearing
const MAX_QTY = 100_000;
const LIST = { farmer: 'farmers', buyer: 'buyers' };
const WHO = { farmer: 'kisan', buyer: 'kharidar' };

export const readback = (lot) =>
  `${lot.farmer}, ${lot.crop}, ${lot.qty} ${lot.unit}, ${rupees(lot.ratePaise)} rupaye, ${lot.buyer}. ` +
  `Total ${rupees(totalPaise(lot))}.`;

// What is still missing, in the order the clerk would expect to be asked.
function missing(state, lot, now) {
  // A name that matches for certain is shown in its list spelling straight away.
  for (const role of ['farmer', 'buyer']) {
    if (!lot[role] || lot[`${role}Ok`]) continue;
    const { match } = matchName(lot[role], state[LIST[role]], { fromHindi: lot.hindi });
    if (match) {
      lot[role] = match;
      lot[`${role}Ok`] = true;
    }
  }

  if (!lot.farmer) return { field: 'farmer', reply: 'Kisan ka naam?' };
  if (!lot.crop) return { field: 'crop', reply: 'Kaunsi fasal?' };
  if (!lot.qty) return { field: 'quantity', reply: 'Kitna maal? Jaise barah crate.' };
  if (!lot.unit) return { field: 'unit', reply: 'Crate, bori, kilo ya quintal?' };
  if (!lot.ratePaise) {
    const reply = lot.rateOptions ? `Rate ${lot.rateOptions.join(' ya ')}?` : 'Rate kya laga?';
    return { field: 'rate', reply };
  }
  if (!lot.buyer) return { field: 'buyer', reply: 'Kharidar kaun?' };

  for (const role of ['farmer', 'buyer']) {
    if (lot[`${role}Ok`]) continue;
    const found = matchName(lot[role], state[LIST[role]], { fromHindi: lot.hindi });
    if (found.options) {
      // Say a shared first name once, in the list's spelling.
      const [first] = found.options[0].split(' ');
      if (found.options.every((n) => n.startsWith(`${first} `))) lot[role] = first;
      const short = found.options.map((n) => n.replace(`${lot[role]} `, ''));
      return { field: 'which', role, options: found.options, reply: `${lot[role]}: ${short.join(' ya ')}?` };
    } else {
      const hint = found.near ? ` Ya ${found.near}? Naam dobara boliye.` : '';
      return { field: 'new', role, near: found.near, reply: `Naya ${WHO[role]} ${lot[role]} jodna hai?${hint}` };
    }
  }

  if (!lot.rateOk) {
    const odd = unusualRate(state, lot, now);
    if (odd) {
      const other = odd.other ? ` ya ${rupees(odd.other)}` : '';
      return { field: 'rate', check: true, reply: `Rate ${rupees(lot.ratePaise)} hai${other}?` };
    }
    lot.rateOk = true;
  }
  return null;
}

// Saves the lot and either asks the next question or reads the lot back.
function settle(state, session, draft, now) {
  const lot = { ...draft };
  const need = missing(state, lot, now);
  lot.status = need ? 'adhoora' : 'suna';
  const next = saveLot(state, lot);
  return {
    state: next,
    session: { currentId: lot.id, ask: need },
    reply: need ? need.reply : readback(lot),
    readback: !need,
  };
}

// Called when the clerk has moved on to the next lot.
function closePrevious(state, session, heardReadback) {
  const previous = findLot(state, session.currentId);
  if (!previous) return state;
  if (previous.status === 'suna') return setStatus(state, previous.id, heardReadback ? 'pakka' : 'check');
  if (previous.status === 'adhoora') return setStatus(state, previous.id, 'check');
  return state;
}

const validRate = (v) => v > 0 && v <= MAX_RATE;
const validQty = (v) => v > 0 && v <= MAX_QTY;

const nameFrom = (tokens) => {
  const picked = tokens.filter(isNameToken).slice(0, 3).map((t) => t.raw);
  return picked.length ? titleCase(picked.join(' ')) : null;
};

// Writes one spoken value into a lot. Returns null if the words do not contain that field.
function applyField(lot, field, tokens, { appending = false } = {}) {
  const { qty, unit, rates, amounts } = readNumbers(tokens);
  switch (field) {
    case 'rate': {
      const value = appending ? amounts.at(-1)?.value : rates.at(-1) ?? amounts.at(-1)?.value;
      return validRate(value) ? { ...lot, ratePaise: Math.round(value * 100), rateOptions: null, rateOk: false } : null;
    }
    case 'quantity': {
      const value = qty ?? amounts.at(-1)?.value;
      return validQty(value) ? { ...lot, qty: value, unit: unit ?? lot.unit, rateOk: false } : null;
    }
    case 'unit': {
      const word = tokens.find((t) => UNITS.has(t.key));
      return word ? { ...lot, unit: UNITS.get(word.key), rateOk: false } : null;
    }
    case 'crop': {
      const word = tokens.find((t) => CROPS.has(t.key));
      return word ? { ...lot, crop: CROPS.get(word.key), rateOk: false } : null;
    }
    default: {
      const name = nameFrom(tokens);
      return name ? { ...lot, [field]: name, [`${field}Ok`]: false } : null;
    }
  }
}

function chooseOption(ask, tokens) {
  const keys = tokens.map((t) => t.key);
  if (['pehla', 'pahla', 'first'].some((w) => keys.includes(w))) return ask.options[0];
  if (['dusra', 'second'].some((w) => keys.includes(w))) return ask.options[1];
  const hits = ask.options.filter((name) => {
    const own = tokenize(name).map((t) => t.key);
    const shared = ask.options.every((other) => tokenize(other).some((t) => t.key === own[0]));
    return own.slice(shared ? 1 : 0).some((part) => keys.some((key) => sameSound(key, part)));
  });
  return hits.length === 1 ? hits[0] : null;
}

function answerAsk(state, session, lot, tokens, now) {
  const { ask } = session;
  if (ask.field === 'which') {
    const chosen = chooseOption(ask, tokens);
    return chosen ? settle(state, session, { ...lot, [ask.role]: chosen, [`${ask.role}Ok`]: true }, now) : null;
  }
  if (ask.field === 'new') {
    const updated = applyField(lot, ask.role, tokens);
    return updated ? settle(state, session, updated, now) : null;
  }
  const updated = applyField(lot, ask.field, tokens, { appending: true });
  if (!updated) return null;
  // The clerk was asked to confirm an unusual rate, so the answer is final.
  if (ask.check) updated.rateOk = true;
  return settle(state, session, updated, now);
}

function answerQuestion(state, intent, now, fromHindi) {
  if (intent.type === 'rates') {
    const range = rateRange(state, intent.crop, now);
    if (!range) return `Aaj ${intent.crop} ka koi pakka lot nahi hai.`;
    const per = range.units.length === 1 ? ` per ${range.units[0]}` : '';
    return `Aaj ${intent.crop}: kam se kam ${rupees(range.min)}, zyada se zyada ${rupees(range.max)} rupaye${per}.`;
  }
  if (!intent.name) return 'Kiska? Naam ke saath poochiye.';
  const found = matchName(intent.name, state[LIST[intent.role]], { fromHindi });
  if (found.options) return `Kaunsa? ${found.options.join(' ya ')}. Poora naam boliye.`;
  if (!found.match) return `${intent.name} naam ${WHO[intent.role]} list mein nahi hai.`;
  const { lots, total } = dueFor(state, intent.role, found.match, now);
  if (!lots.length) return `${found.match} ka aaj koi pakka lot nahi hai.`;
  const verb = intent.role === 'farmer' ? 'dena hai' : 'lena hai';
  const detail = lots.slice(-4).map((l) => `${l.qty} ${l.unit} ${l.crop}`).join(', ');
  return `${found.match}: ${lots.length} lot (${detail}). Total ${rupees(total)} rupaye ${verb}.`;
}

export function handle({ state, session, text, now = Date.now(), heardReadback = true }) {
  const same = (reply) => ({ state, session, reply });
  const intent = classify(text);
  const lot = findLot(state, session.currentId);
  let open = lot && lot.status !== 'radd' ? lot : null;
  if (open && hasDevanagari(text)) open = { ...open, hindi: true };

  switch (intent.type) {
    case 'empty':
      return same('Dobara boliye.');

    case 'due':
    case 'rates':
      return same(answerQuestion(state, intent, now, hasDevanagari(text)));

    case 'lot': {
      const closed = closePrevious(state, session, heardReadback);
      const { rate, ...fields } = intent.lot;
      const draft = newLot(closed, {
        ...fields,
        qty: validQty(fields.qty) ? fields.qty : null,
        ratePaise: validRate(rate) ? Math.round(rate * 100) : null,
      }, text, now);
      return settle(closed, newSession(), draft, now);
    }

    case 'cancel': {
      if (!open) return same('Radd karne ke liye koi lot nahi hai.');
      return {
        state: setStatus(state, open.id, 'radd'),
        session: { currentId: open.id, ask: null },
        reply: `Radd kiya: ${open.farmer ?? 'adhoora'} lot.`,
      };
    }

    case 'yes': {
      if (open && session.ask?.field === 'new') {
        const { role } = session.ask;
        const next = { ...state, [LIST[role]]: [...state[LIST[role]], open[role]] };
        return settle(next, session, { ...open, [`${role}Ok`]: true }, now);
      }
      if (session.ask) return same(session.ask.reply);
      if (open && isComplete(open)) {
        return {
          state: setStatus(state, open.id, 'pakka'),
          session: { currentId: open.id, ask: null },
          reply: `Pakka. ${open.farmer}, ${rupees(totalPaise(open))} rupaye.`,
        };
      }
      return same('Pakka karne ke liye koi lot nahi hai.');
    }

    case 'no': {
      if (open && session.ask?.field === 'new') {
        const { role } = session.ask;
        return settle(state, session, { ...open, [role]: null }, now);
      }
      return same('Radd karna hai to "galat" boliye. Sudhaar ke liye, jaise, "rate chaar sau".');
    }

    case 'correct': {
      if (!open) return same('Pehle lot boliye.');
      const updated = applyField(open, intent.field, intent.tokens);
      if (!updated) return same('Samajh nahi aaya. Dobara boliye.');
      return settle(state, { currentId: open.id, ask: null }, updated, now);
    }

    default: {
      if (open && session.ask) {
        const answered = answerAsk(state, session, open, intent.tokens, now);
        if (answered) return answered;
        return same(`Dobara boliye. ${session.ask.reply}`);
      }
      return same('Dobara boliye. Kisan, fasal, maal, rate, aur kharidar "ko".');
    }
  }
}

// For the buttons in the list: open an unfinished lot again and ask what is missing.
export function resume(state, session, id, now = Date.now()) {
  const lot = findLot(state, id);
  if (!lot || lot.status === 'radd') return { state, session, reply: 'Ye lot radd hai.' };
  return settle(state, { currentId: id, ask: null }, lot, now);
}
