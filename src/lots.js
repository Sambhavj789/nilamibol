// The day's auction book. Pure functions. Rates are integer paise.
// status: adhoora (incomplete) · suna (read back, waiting) · pakka · check (needs a look) · radd (cancelled)

export const DEMO_FARMERS = ['Ramprasad', 'Sunita Devi', 'Mohan', 'Shivkumar Yadav', 'Shivkumar Verma'];
export const DEMO_BUYERS = ['Salim', 'Gupta', 'Raju', 'Anil'];

export const emptyState = () => ({ version: 1, farmers: [...DEMO_FARMERS], buyers: [...DEMO_BUYERS], lots: [] });

export const STATUS_LABEL = { adhoora: 'Adhoora', suna: 'Sun liya', pakka: 'Pakka', check: 'Check karo', radd: 'Radd' };

export const isComplete = (lot) =>
  Boolean(lot.farmer && lot.crop && lot.qty > 0 && lot.unit && lot.ratePaise > 0 && lot.buyer &&
    lot.farmerOk && lot.buyerOk && lot.rateOk);

export const totalPaise = (lot) => (lot.qty && lot.ratePaise ? Math.round(lot.qty * lot.ratePaise) : 0);

export const rupees = (paise) => (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export const findLot = (state, id) => state.lots.find((l) => l.id === id) ?? null;

export function saveLot(state, lot) {
  const exists = state.lots.some((l) => l.id === lot.id);
  return { ...state, lots: exists ? state.lots.map((l) => (l.id === lot.id ? lot : l)) : [...state.lots, lot] };
}

export const newLot = (state, fields, transcript, at) => ({
  id: `L${state.lots.length + 1}`,
  at,
  farmer: null, crop: null, qty: null, unit: null, ratePaise: null, buyer: null,
  rateOptions: null, farmerOk: false, buyerOk: false, rateOk: false,
  status: 'adhoora',
  transcript,
  hindi: /[\u0900-\u097F]/.test(transcript),
  ...fields,
});

export function setStatus(state, id, status) {
  const lot = findLot(state, id);
  // Only a complete lot can ever become "pakka" and enter the totals.
  if (!lot || (status === 'pakka' && !isComplete(lot))) return state;
  return saveLot(state, { ...lot, status });
}

const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

export const confirmedToday = (state, now) => state.lots.filter((l) => l.status === 'pakka' && sameDay(l.at, now));

export function dueFor(state, role, name, now) {
  const lots = confirmedToday(state, now).filter((l) => l[role] === name);
  return { lots, total: lots.reduce((sum, l) => sum + totalPaise(l), 0) };
}

export function totalsBy(state, role, now) {
  const rows = new Map();
  for (const lot of confirmedToday(state, now)) {
    const row = rows.get(lot[role]) ?? { name: lot[role], count: 0, total: 0 };
    row.count++;
    row.total += totalPaise(lot);
    rows.set(lot[role], row);
  }
  return [...rows.values()].sort((a, b) => b.total - a.total);
}

export function rateRange(state, crop, now, { unit = null, exceptId = null } = {}) {
  const rates = confirmedToday(state, now)
    .filter((l) => l.crop === crop && (!unit || l.unit === unit) && l.id !== exceptId);
  if (!rates.length) return null;
  const values = rates.map((l) => l.ratePaise);
  return { min: Math.min(...values), max: Math.max(...values), units: [...new Set(rates.map((l) => l.unit))] };
}

// A rate far from today's rates for the same crop and unit is usually a mis-hearing.
export function unusualRate(state, lot, now) {
  const range = rateRange(state, lot.crop, now, { unit: lot.unit, exceptId: lot.id });
  const rate = lot.ratePaise;
  if (!range || (rate <= range.max * 3 && rate * 3 >= range.min)) return null;
  const likely = (v) => v <= range.max * 2 && v * 2 >= range.min;
  return { other: [rate / 10, rate * 10].find((v) => Number.isInteger(v) && likely(v)) ?? null };
}

export const slipText = (lot) =>
  `${lot.farmer} ji, aapka ${lot.qty} ${lot.unit} ${lot.crop} ${rupees(lot.ratePaise)} rupaye mein bika. ` +
  `Total ${rupees(totalPaise(lot))} rupaye. Kharidar ${lot.buyer}.`;
