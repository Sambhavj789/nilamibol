// Transcripts copied from Chrome's recogniser (hi-IN and en-IN), fed synthetic Hindi speech.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLot } from '../src/parser.js';
import { matchName } from '../src/names.js';

const lot = (text) => {
  const { farmer, crop, qty, unit, rate, buyer } = parseLot(text);
  return [farmer, crop, qty, unit, rate, buyer];
};

test('crate heard as carat, grade or kah is still a crate', () => {
  for (const heard of ['Ram Prasad tamatar 12 carat 350 Salim ko', 'Ram Prasad tamatar 12 grade 350 Salim ko', 'Ram Prasad tamatar 12 create 350 Salim ko']) {
    assert.deepEqual(lot(heard), ['Ram Prasad', 'tamatar', 12, 'crate', 350, 'Salim']);
  }
  // The buyer's spelling ("Saleem") is matched to the day's list later, by the dialog.
  assert.deepEqual(lot('रामप्रसाद टमाटर 12 काह 350 सलीम को').slice(1, 5), ['tamatar', 12, 'crate', 350]);
});

test('pyaz heard as pyaas is a crop, not part of the farmer name', () => {
  assert.deepEqual(lot('Mohan Pyas 15 bori Raju ko'), ['Mohan', 'pyaz', 15, 'bori', null, 'Raju']);
});

test('"saade teen sau" written as a time or as "saari" reads 350', () => {
  for (const heard of ['3:30 सौ', '3:30 Sau', '3:30 सो रुपए', 'साड़ी 300', 'साढे 300']) {
    assert.equal(lot(`रामप्रसाद टमाटर 12 क्रेट ${heard} सलीम को`)[4], 350, heard);
  }
});

test('a bare "3:30" is not guessed as a rate', () => {
  assert.equal(lot('राम प्रसाद टमाटर 12 काह 3:30 सलीम को')[4], null);
});

test('"Shiv Kumar" heard as two words still asks which Shivkumar', () => {
  const list = ['Shivkumar Yadav', 'Shivkumar Verma', 'Mohan'];
  assert.deepEqual(matchName('Shiv Kumar', list), { options: ['Shivkumar Yadav', 'Shivkumar Verma'] });
});
