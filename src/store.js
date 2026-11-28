// The auction book stays in this browser (localStorage). Nothing is uploaded by the app.
import { emptyState } from './lots.js';

const KEY = 'nilamibol.v1';

export function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    if (data?.version === 1 && [data.farmers, data.buyers, data.lots].every(Array.isArray)) return data;
  } catch {
    // blocked or damaged storage: start fresh
  }
  return emptyState();
}

export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
