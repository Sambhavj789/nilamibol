// A made-up auction morning, run through the same dialog a real clerk would use.
import { handle, newSession } from './dialog.js';
import { emptyState, setStatus } from './lots.js';

const LINES = [
  'Ramprasad, tamatar, das crate, teen sau tees, Gupta ko', 'haan',
  'Mohan, pyaz, bees bori, teen sau bees, Raju ko', 'haan',
  'Sunita Devi, aloo, pandrah bori, chhe sau pachas, Anil ko', 'haan',
  'Shivkumar Yadav, tamatar, aath crate, teen sau assi, Salim ko', 'haan',
  'Shivkumar Verma, pyaz, barah bori, do sau assi, Gupta ko', 'haan',
  'Mohan, aloo, das bori, saat sau bees, Salim ko', 'galat',
];

export function demoDay(now = Date.now()) {
  let state = emptyState();
  let session = newSession();
  // Just after midnight "a few minutes ago" is yesterday, and yesterday is not counted.
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  LINES.forEach((text, i) => {
    const at = Math.max(midnight, now - (LINES.length - i) * 60_000);
    ({ state, session } = handle({ state, session, text, now: at }));
  });
  // One lot that was never finished, so the "Check karo" state is visible.
  ({ state, session } = handle({ state, session, text: 'Ramprasad, aloo, chaar bori, Raju ko', now }));
  return setStatus(state, session.currentId, 'check');
}
