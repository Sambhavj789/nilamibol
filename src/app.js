// Screen wiring only. Auction logic lives in dialog.js and lots.js.
// Spoken or typed text reaches the page through textContent, never innerHTML.
import { handle, resume, newSession } from './dialog.js';
import {
  emptyState, findLot, setStatus, totalPaise, totalsBy, confirmedToday, rupees, slipText, isComplete, STATUS_LABEL,
} from './lots.js';
import { demoDay } from './demo.js';
import { createHoldListener, canListen, speak, stopSpeaking } from './voice.js';
import { load, save } from './store.js';

const $ = (id) => document.getElementById(id);

let state = load();
let session = newSession();
// True once the clerk has heard the latest read-back to the end.
let heard = true;
let heardAtPress = true;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function say(reply) {
  $('reply').textContent = reply;
  if (!$('sound').checked) {
    heard = true;
    return;
  }
  heard = false;
  speak(reply, () => { heard = true; });
}

function apply(result) {
  ({ state, session } = result);
  if (!save(state)) $('notice').textContent = 'Dhyan dein: browser data save nahi kar raha.';
  render();
  say(result.reply);
}

function send(text, heardReadback) {
  $('transcript').textContent = text ? `Suna: ${text}` : '';
  apply(handle({ state, session, text, heardReadback }));
}

const listener = createHoldListener({
  onInterim: (text) => { $('transcript').textContent = `Suna: ${text}`; },
  onResult: (text) => send(text, heardAtPress),
  onError: (message) => { $('notice').textContent = `${message} Neeche likh sakte hain.`; },
  onState: (on) => {
    $('bolo').classList.toggle('live', on);
    $('bolo-label').textContent = on ? 'Sun raha hoon' : 'Bolo';
  },
});

function press() {
  heardAtPress = heard;
  stopSpeaking(); // never listen while the app is talking
  listener?.press($('lang').value);
}
const release = () => listener?.release();

// What the slip showed last time, so only the line that just changed is written in again.
let shown = { id: null, values: [], status: null };

// The question the app is asking, mapped to the slip line it is about.
const ASKED_LINE = { farmer: 0, crop: 1, quantity: 2, unit: 2, rate: 3, buyer: 4 };

function slipLines(lot) {
  return [
    ['Kisan', lot?.farmer],
    ['Fasal', lot?.crop],
    ['Maal', lot?.qty ? `${lot.qty} ${lot.unit ?? '?'}` : null],
    ['Rate', lot?.ratePaise ? `₹${rupees(lot.ratePaise)}` : null],
    ['Kharidar', lot?.buyer],
  ];
}

function renderCurrent() {
  const lot = findLot(state, session.currentId);
  const lines = slipLines(lot);
  const sameLot = !!lot && lot.id === shown.id;
  const ask = lot?.status === 'adhoora' ? session.ask : null;
  const asked = ask ? ASKED_LINE[ask.role ?? ask.field] : undefined;

  $('fields').replaceChildren(...lines.map(([label, value], i) => {
    const row = el('div');
    row.append(el('dt', '', label), el('dd', value ? '' : 'blank', value ?? ''));
    row.classList.toggle('fresh', !!lot && !!value && (!sameLot || shown.values[i] !== value));
    row.classList.toggle('asked', i === asked);
    row.style.setProperty('--i', sameLot ? 0 : i);
    return row;
  }));
  $('total').textContent = lot && totalPaise(lot) ? `₹${rupees(totalPaise(lot))}` : '—';

  const stamp = $('status-chip');
  const changed = !sameLot || shown.status !== lot?.status;
  stamp.hidden = !lot;
  stamp.textContent = lot ? STATUS_LABEL[lot.status] : '';
  stamp.className = lot ? `stamp ${lot.status}${changed ? ' thump' : ''}` : 'stamp';
  $('slip').className = lot ? `slip ${lot.status}` : 'slip';

  $('hint').hidden = !!lot;
  $('answers').hidden = !lot || lot.status === 'radd';
  $('yes').disabled = lot?.status === 'pakka';
  shown = { id: lot?.id ?? null, values: lines.map(([, value]) => value), status: lot?.status ?? null };
}

function renderTally() {
  const lots = confirmedToday(state, Date.now());
  $('tally-total').textContent = `₹${rupees(lots.reduce((sum, l) => sum + totalPaise(l), 0))}`;
  $('tally-count').textContent = `${lots.length} pakke lot`;
}

function shareSlip(text) {
  if (navigator.share) navigator.share({ text }).catch(() => {});
  else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}

function button(label, onClick) {
  const node = el('button', 'small', label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

function lotRow(lot) {
  const row = el('li', `lot ${lot.status}`);
  const head = el('div', 'lot-head');
  head.append(
    el('strong', '', `${lot.farmer ?? '?'} → ${lot.buyer ?? '?'}`),
    el('span', `chip ${lot.status}`, STATUS_LABEL[lot.status]),
  );
  const detail = `${lot.qty ?? '?'} ${lot.unit ?? ''} ${lot.crop ?? '?'} × ₹${lot.ratePaise ? rupees(lot.ratePaise) : '?'}` +
    ` = ${totalPaise(lot) ? `₹${rupees(totalPaise(lot))}` : '?'}`;
  const actions = el('div', 'lot-actions');
  const mark = (status) => () => {
    state = setStatus(state, lot.id, status);
    save(state);
    render();
  };
  if (lot.status === 'pakka') {
    actions.append(
      button('▶ Parchi suniye', () => { stopSpeaking(); speak(slipText(lot)); $('reply').textContent = slipText(lot); }),
      button('Bhejiye', () => shareSlip(slipText(lot))),
    );
  } else if (lot.status !== 'radd') {
    actions.append(
      isComplete(lot)
        ? button('Pakka karo', mark('pakka'))
        : button('Poora karo', () => { apply(resume(state, session, lot.id)); window.scrollTo(0, 0); }),
    );
  }
  if (lot.status !== 'radd') actions.append(button('Radd', mark('radd')));
  row.append(head, el('div', 'lot-detail', detail), el('div', 'lot-said', `“${lot.transcript}”`), actions);
  return row;
}

function renderLots() {
  const rows = [...state.lots].reverse().map(lotRow);
  $('lots').replaceChildren(...(rows.length ? rows : [el('li', 'empty', 'Aaj abhi koi lot nahi.')]));
  for (const [role, id] of [['farmer', 'by-farmer'], ['buyer', 'by-buyer']]) {
    const totals = totalsBy(state, role, Date.now()).map((r) => {
      const row = el('li', 'total-row');
      row.append(el('span', '', `${r.name} · ${r.count} lot`), el('strong', '', `₹${rupees(r.total)}`));
      return row;
    });
    $(id).replaceChildren(...(totals.length ? totals : [el('li', 'empty', 'Koi pakka lot nahi.')]));
  }
}

function render() {
  renderCurrent();
  renderLots();
  renderTally();
}

function fillNames() {
  $('farmers').value = state.farmers.join('\n');
  $('buyers').value = state.buyers.join('\n');
}

const namesFrom = (id) => [...new Set($(id).value.split('\n').map((n) => n.trim()).filter(Boolean))];

function reset(next, message) {
  state = next;
  session = newSession();
  save(state);
  fillNames();
  render();
  $('transcript').textContent = '';
  $('reply').textContent = message;
}

const bolo = $('bolo');
bolo.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  bolo.setPointerCapture(event.pointerId);
  press();
});
bolo.addEventListener('pointerup', release);
bolo.addEventListener('pointercancel', release);
bolo.addEventListener('contextmenu', (event) => event.preventDefault());
bolo.addEventListener('keydown', (event) => {
  if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
    event.preventDefault();
    press();
  }
});
bolo.addEventListener('keyup', (event) => {
  if (event.key === ' ' || event.key === 'Enter') release();
});

$('typed').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = $('typed-input');
  const text = input.value.trim();
  if (!text) return;
  const wasHeard = heard;
  stopSpeaking();
  send(text, wasHeard);
  input.value = '';
});
$('yes').addEventListener('click', () => send('haan', heard));
$('no').addEventListener('click', () => send('galat', heard));
for (const chip of document.querySelectorAll('[data-say]')) {
  chip.addEventListener('click', () => send(chip.dataset.say, heard));
}

for (const tab of document.querySelectorAll('[data-tab]')) {
  tab.addEventListener('click', () => {
    for (const other of document.querySelectorAll('[data-tab]')) {
      other.setAttribute('aria-selected', String(other === tab));
      $(other.dataset.tab).hidden = other !== tab;
    }
  });
}

$('save-names').addEventListener('click', () => {
  state = { ...state, farmers: namesFrom('farmers'), buyers: namesFrom('buyers') };
  save(state);
  $('reply').textContent = 'Aaj ki list save ho gayi.';
});
$('demo').addEventListener('click', () => {
  if (state.lots.length && !confirm('Aaj ke lots hata kar demo din bharein?')) return;
  reset(demoDay(), 'Demo din bhar diya. Poochiye: "Salim se kitna lena hai".');
});
$('clear').addEventListener('click', () => {
  if (confirm('Saare lots aur naam mita dein? Ye wapas nahi aayega.')) reset(emptyState(), 'Naya din shuru.');
});

function showVoiceState() {
  const problem = !canListen()
    ? 'Is browser mein voice available nahi hai. Chrome use kijiye ya neeche likhiye.'
    : !navigator.onLine
      ? 'Internet nahi hai, voice available nahi. Neeche likhiye.'
      : '';
  $('notice').textContent = problem;
  bolo.disabled = !!problem;
}
window.addEventListener('online', showVoiceState);
window.addEventListener('offline', showVoiceState);

showVoiceState();
fillNames();
render();
