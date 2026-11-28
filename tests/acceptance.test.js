// The acceptance tests written in the prototype brief, plus the failure cases it promises to handle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, newSession, resume } from '../src/dialog.js';
import { emptyState, totalPaise, dueFor, findLot } from '../src/lots.js';
import { demoDay } from '../src/demo.js';
import { parseLot } from '../src/parser.js';

const NOW = new Date(2026, 10, 29, 7, 0).getTime();

function clerk(start = emptyState()) {
  let state = start;
  let session = newSession();
  const api = {
    say(text, options = {}) {
      const result = handle({ state, session, text, now: NOW, ...options });
      ({ state, session } = result);
      return result.reply;
    },
    resume(id) {
      ({ state, session } = resume(state, session, id, NOW));
    },
    get lot() { return findLot(state, session.currentId); },
    get state() { return state; },
    get ask() { return session.ask; },
    total: () => totalPaise(findLot(state, session.currentId)) / 100,
    due: (role, name) => dueFor(state, role, name, NOW).total / 100,
  };
  return api;
}

test('brief 1: one sentence gives five fields and the total', () => {
  const c = clerk();
  const reply = c.say('Ramprasad, tamatar, barah crate, saade teen sau, Salim ko');
  const { farmer, crop, qty, unit, ratePaise, buyer } = c.lot;
  assert.deepEqual([farmer, crop, qty, unit, ratePaise, buyer], ['Ramprasad', 'tamatar', 12, 'crate', 35000, 'Salim']);
  assert.equal(c.total(), 4200);
  assert.match(reply, /Total 4,200/);
});

test('brief 2: "rate chaar sau" changes only the rate', () => {
  const c = clerk();
  c.say('Ramprasad, tamatar, barah crate, saade teen sau, Salim ko');
  c.say('rate chaar sau');
  assert.equal(c.total(), 4800);
  assert.equal(c.lot.farmer, 'Ramprasad');
});

test('brief 3: aloo lot totals 14000', () => {
  const c = clerk();
  c.say('Sunita Devi, aloo, bees bori, saat sau, Gupta ko');
  assert.equal(c.total(), 14000);
});

test('brief 4: self-correction uses the last rate', () => {
  const c = clerk();
  c.say('Mohan, pyaz, pandrah bori, dhai sau nahi teen sau, Raju ko');
  assert.equal(c.lot.ratePaise, 30000);
  assert.equal(c.total(), 4500);
});

test('brief 5: asks only for the missing rate', () => {
  const c = clerk();
  assert.equal(c.say('Mohan, pyaz, pandrah bori, Raju ko'), 'Rate kya laga?');
  c.say('teen sau');
  assert.equal(c.total(), 4500);
});

test('brief 6: "galat" removes the lot from totals but keeps it', () => {
  const c = clerk();
  c.say('Ramprasad, tamatar, barah crate, saade teen sau, Salim ko');
  c.say('haan');
  assert.equal(c.due('farmer', 'Ramprasad'), 4200);
  c.say('galat');
  assert.equal(c.due('farmer', 'Ramprasad'), 0);
  assert.equal(c.state.lots.length, 1);
  assert.equal(c.lot.status, 'radd');
});

test('the same sentence in Devanagari', () => {
  const c = clerk();
  c.say('रामप्रसाद, टमाटर, बारह क्रेट, साढ़े तीन सौ, सलीम को');
  assert.deepEqual([c.lot.farmer, c.lot.buyer, c.lot.status], ['Ramprasad', 'Salim', 'suna']);
  assert.equal(c.total(), 4200);
});

test('a whole morning as the Hindi recogniser writes it', () => {
  const c = clerk();
  c.say('रामप्रसाद टमाटर 12 कैरेट साढ़े तीन सौ सलीम को');
  assert.equal(c.total(), 4200);
  c.say('रेट चार सौ');
  assert.equal(c.total(), 4800);
  c.say('हां');
  assert.equal(c.lot.status, 'pakka');
  c.say('शिवकुमार टमाटर दस क्रेट तीन सौ सलीम को');
  assert.equal(c.ask.reply, 'Shivkumar: Yadav ya Verma?');
  c.say('वर्मा');
  assert.deepEqual([c.lot.farmer, c.lot.status], ['Shivkumar Verma', 'suna']);
  c.say('बायर राजू');
  assert.equal(c.lot.buyer, 'Raju');
  c.say('मोहन प्याज 10 कट्टा ढाई सौ राजू को');
  assert.deepEqual([c.lot.qty, c.lot.unit, c.total()], [10, 'bori', 2500]);
  c.say('कैंसल');
  assert.equal(c.lot.status, 'radd');
  assert.match(c.say('रामप्रसाद का कितना देना है'), /Total 4,800 rupaye/);
});

test('a sure name is shown in list spelling while another field is asked', () => {
  const c = clerk();
  c.say('रामप्रसाद टमाटर साढ़े तीन सौ सलीम को');
  assert.deepEqual([c.lot.farmer, c.lot.buyer], ['Ramprasad', 'Salim']);
});

test('a half word before digits scales with them', () => {
  const rate = (said) => parseLot(`Mohan pyaz das bori ${said} Raju ko`).rate;
  assert.deepEqual(['saade 300', 'paune 200', 'sava 100', 'saade teen sau'].map(rate), [350, 175, 125, 350]);
});

test('next lot confirms the previous one only if its read-back was heard', () => {
  const c = clerk();
  c.say('Ramprasad, tamatar, barah crate, saade teen sau, Salim ko');
  c.say('Mohan, pyaz, das bori, teen sau, Raju ko', { heardReadback: true });
  c.say('Sunita Devi, aloo, do bori, saat sau, Gupta ko', { heardReadback: false });
  assert.deepEqual(c.state.lots.map((l) => l.status), ['pakka', 'check', 'suna']);
});

test('an incomplete lot is never counted', () => {
  const c = clerk();
  c.say('Mohan, pyaz, pandrah bori, Raju ko');
  c.say('Ramprasad, tamatar, barah crate, saade teen sau, Salim ko');
  assert.equal(c.state.lots[0].status, 'check');
  assert.equal(c.due('farmer', 'Mohan'), 0);
  assert.match(c.say('haan'), /Pakka/);
  c.resume('L1');
  c.say('teen sau');
  c.say('haan');
  assert.equal(c.due('farmer', 'Mohan'), 4500);
});

test('two different rates are asked, not guessed', () => {
  const c = clerk();
  assert.equal(c.say('Mohan pyaz das bori teen sau chaar sau Raju ko'), 'Rate 300 ya 400?');
  c.say('chaar sau');
  assert.equal(c.lot.ratePaise, 40000);
});

test('close names: asks Yadav or Verma', () => {
  const c = clerk();
  assert.equal(c.say('Shivkumar, tamatar, das crate, teen sau, Salim ko'), 'Shivkumar: Yadav ya Verma?');
  c.say('Verma');
  assert.equal(c.lot.farmer, 'Shivkumar Verma');
  assert.equal(c.lot.status, 'suna');
});

test('a new name is added only after "haan"', () => {
  const c = clerk();
  assert.match(c.say('Dinesh, tamatar, das crate, teen sau, Salim ko'), /Naya kisan Dinesh jodna hai/);
  assert.ok(!c.state.farmers.includes('Dinesh'));
  c.say('haan');
  assert.ok(c.state.farmers.includes('Dinesh'));
  assert.equal(c.lot.status, 'suna');
});

test('a near name is suggested, never silently used', () => {
  const c = clerk();
  assert.match(c.say('Mohna, tamatar, das crate, teen sau, Salim ko'), /Ya Mohan\?/);
  c.say('Mohan');
  assert.equal(c.lot.farmer, 'Mohan');
});

test('a rate far outside today is checked', () => {
  const c = clerk(demoDay(NOW));
  assert.equal(c.say('Ramprasad, tamatar, barah crate, 3500, Salim ko'), 'Rate 3,500 hai ya 350?');
  c.say('350');
  assert.equal(c.total(), 4200);
});

test('questions by voice use only confirmed lots', () => {
  const c = clerk();
  for (const line of ['Ramprasad, tamatar, barah crate, saade teen sau, Salim ko', 'haan',
    'Mohan, tamatar, das crate, teen sau, Salim ko', 'haan']) c.say(line);
  assert.match(c.say('Ramprasad ka kitna dena hai'), /Total 4,200 rupaye dena hai/);
  assert.match(c.say('Salim se kitna lena hai'), /Total 7,200 rupaye lena hai/);
  assert.match(c.say('aaj tamatar ka bhav kya raha'), /kam se kam 300, zyada se zyada 350/);
});

test('corrections for buyer and quantity', () => {
  const c = clerk();
  c.say('Ramprasad, tamatar, barah crate, saade teen sau, Salim ko');
  c.say('buyer Raju');
  c.say('10 crate');
  assert.equal(c.lot.buyer, 'Raju');
  assert.equal(c.total(), 3500);
});

test('noise gives "Dobara boliye" and writes nothing', () => {
  const c = clerk();
  assert.match(c.say(''), /Dobara boliye/);
  assert.match(c.say('hello hello'), /Dobara boliye/);
  assert.equal(c.state.lots.length, 0);
});

test('other ways of saying it', () => {
  const read = (text) => {
    const l = parseLot(text);
    return [l.farmer, l.crop, l.qty, l.unit, l.rate, l.buyer];
  };
  assert.deepEqual(read('Mohan onion twelve crate three fifty Salim ko'), ['Mohan', 'pyaz', 12, 'crate', 350, 'Salim']);
  assert.deepEqual(read('Salim ko, tamatar do quintal, paune do sau, Mohan ka'), ['Mohan', 'tamatar', 2, 'quintal', 175, 'Salim']);
  assert.deepEqual(read('Ramprasad aloo 5 bori 650 rupaye bori Anil bhai ko'), ['Ramprasad', 'aloo', 5, 'bori', 650, 'Anil']);
});

test('demo day loaded just after midnight still counts as today', () => {
  const justAfterMidnight = new Date(2026, 10, 29, 0, 2).getTime();
  assert.equal(dueFor(demoDay(justAfterMidnight), 'buyer', 'Gupta', justAfterMidnight).total, 666000);
});

test('demo day has every status the screen can show', () => {
  const statuses = new Set(demoDay(NOW).lots.map((l) => l.status));
  assert.deepEqual([...statuses].sort(), ['check', 'pakka', 'radd']);
});
