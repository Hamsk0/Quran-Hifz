// Retrouve un passage du Coran à partir d'une transcription imparfaite.
// Alignement local (Smith-Waterman) de la transcription sur tout le texte, sans tashkil ni espaces.
import { skeleton } from './text.js';

const CODE = c => c.charCodeAt(0) - 0x620;
const HIT = 2, MISS = -2, GAP = -2;

export function buildIndex(quran) {
  const codes = [], verseOf = [], verses = [];
  quran.suras.forEach((s, si) => s.ayat.forEach((t, ai) => {
    const k = skeleton(t).replace(/ /g, '');
    const id = verses.length;
    verses.push({ sura: si + 1, aya: ai + 1, start: codes.length, len: k.length });
    for (const c of k) { codes.push(CODE(c)); verseOf.push(id); }
  }));
  return { codes: Uint8Array.from(codes), verseOf: Uint16Array.from(verseOf), verses };
}

export function search(index, transcript, count = 3) {
  const q = Uint8Array.from(skeleton(transcript).replace(/ /g, ''), CODE);
  const none = { confident: false, results: [], length: q.length };
  if (q.length < 6) return none;
  const { codes, verseOf, verses } = index, N = codes.length, M = q.length;
  // Une colonne par lettre du Coran ; H = score, S = début du passage aligné.
  const H = new Int16Array(M + 1), S = new Int32Array(M + 1);
  const best = new Map(); // verset de fin -> meilleur alignement
  for (let j = 0; j < N; j++) {
    const c = codes[j];
    let diagH = 0, diagS = j, colBest = 0, colStart = j;
    for (let i = 1; i <= M; i++) {
      const upH = H[i], upS = S[i];
      let h = diagH + (q[i - 1] === c ? HIT : MISS), s = diagH > 0 ? diagS : j;
      if (upH + GAP > h) { h = upH + GAP; s = upS; }
      if (H[i - 1] + GAP > h) { h = H[i - 1] + GAP; s = S[i - 1]; }
      if (h <= 0) { h = 0; s = j + 1; }
      diagH = upH; diagS = upS; H[i] = h; S[i] = s;
      if (h > colBest) { colBest = h; colStart = s; }
    }
    if (colBest >= 12) {
      const v = verseOf[j], b = best.get(v);
      if (!b || colBest > b.score) best.set(v, { score: colBest, start: colStart, end: j });
    }
  }
  // Garder les meilleurs passages, sans deux fois le même endroit.
  const picked = [];
  for (const r of [...best.values()].sort((a, b) => b.score - a.score)) {
    if (picked.some(p => r.start <= p.end && r.end >= p.start)) continue;
    picked.push(r);
    if (picked.length > count) break;
  }
  const results = picked.map(r => {
    // Verset récité en dernier ; s'il est à peine commencé (quelques lettres), on garde le précédent.
    let v = verseOf[r.end];
    const got = r.end - Math.max(r.start, verses[v].start) + 1;
    if (v > 0 && r.start < verses[v].start && got < Math.min(8, verses[v].len * 0.6)) v--;
    return { sura: verses[v].sura, aya: verses[v].aya, ratio: r.score / (HIT * M), score: r.score };
  });
  if (!results.length) return none;
  const [a, b] = results;
  const margin = b ? (a.score - b.score) / a.score : 1;
  const confident = a.score >= 36 && a.ratio >= 0.5 && margin >= 0.2;
  return { confident, results: results.slice(0, count).filter(r => r.score >= 16), length: M, margin };
}
