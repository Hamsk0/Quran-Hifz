// Réglages et positions, sauvegardés sur le téléphone.
const KEY = 'quran-hifz';
const defaults = { reading: 'hafs', size: 72, color: '#ffffff', western: true, repeat: 1, continuous: false, favorite: null, last: null, inReader: false, part: null, lastBySura: {} };
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
export const state = { ...defaults, ...saved };
export function save(changes) {
  Object.assign(state, changes);
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
}
