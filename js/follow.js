// Repère de lecture : un cadre derrière le mot que le récitateur prononce.
// Le texte n'est pas découpé : le cadre est posé derrière, TalkBack lit toujours le verset entier.

// Positions [début, fin] de chaque mot ; les signes d'arrêt isolés ne sont pas des mots.
export const wordsOf = text => [...text.matchAll(/\S+/g)].filter(m => /[ء-ي]/.test(m[0])).map(m => [m.index, m.index + m[0].length]);

// Minutage compact (voir tools/build_times.py) : écarts en centièmes de seconde ;
// un nombre négatif = le récitateur revient en arrière d'autant de mots.
export function timeline(codes) {
  const out = [];
  let i = -1, t = 0;
  for (const c of codes || []) { if (c < 0) i += c; else { t += c; out.push([t / 100, ++i]); } }
  return out;
}

export function createFollow({ audio, box, onMove }) {
  let node = null, words = [], line = [], at = -1, frame = 0, last = Infinity;

  function place() {
    if (at < 0) { box.hidden = true; return; }
    const r = document.createRange();
    r.setStart(node, words[at][0]); r.setEnd(node, words[at][1]);
    const w = r.getBoundingClientRect(), p = box.parentElement.getBoundingClientRect();
    const size = parseFloat(getComputedStyle(box.parentElement).fontSize), h = size * 1.96, pad = size * .06;
    box.style.cssText = `left:${w.left - p.left - pad}px;top:${(w.top + w.bottom) / 2 - p.top - h / 2 + size * .13}px;width:${w.width + 2 * pad}px;height:${h}px`;
    box.hidden = false;
  }
  function update() {
    let n = line.length ? line[0][1] : -1;
    for (const [t, i] of line) { if (t > audio.currentTime || t >= last) break; n = i; }
    if (n === at) return;
    at = n; place();
    if (at >= 0) onMove(box);
  }
  function loop() { update(); frame = requestAnimationFrame(loop); }
  const stop = () => { cancelAnimationFrame(frame); frame = 0; };
  audio.addEventListener('playing', () => { if (!frame) loop(); });
  audio.addEventListener('pause', stop);

  // Passage le plus court qui va du mot « from » au mot « to » (le récitateur relit parfois quelques mots).
  function span(from, to) {
    let best = null;
    line.forEach(([t, i], a) => {
      if (i !== from) return;
      for (let b = a; b < line.length; b++) if (line[b][1] === to) {
        const end = line[b + 1]?.[0] ?? Infinity;
        if (!best || end - t < best.end - best.start) best = { start: from ? Math.max(0, t - .04) : 0, end };
        break;
      }
    });
    return best;
  }
  const centre = i => { const r = document.createRange(); r.setStart(node, words[i][0]); r.setEnd(node, words[i][1]); return r.getBoundingClientRect(); };

  return {
    place, span,
    get count() { return words.length; },
    word: i => node.data.slice(...words[i]),
    // Mot sous le doigt, ou le plus proche sur la même ligne.
    wordAt(x, y) {
      let best = -1, d = Infinity;
      words.forEach((_, i) => {
        const r = centre(i), dx = Math.max(r.left - x, x - r.right, 0), dy = Math.abs((r.top + r.bottom) / 2 - y), k = dx + dy * 3;
        if (k < d) { d = k; best = i; }
      });
      return best;
    },
    // Partie à écouter : le reste du verset est grisé, sans toucher au texte.
    limit(part) {
      last = part ? span(part.from, part.to)?.end ?? Infinity : Infinity;
      if (!window.CSS?.highlights) return;
      CSS.highlights.delete('rest');
      if (!part) return;
      const a = new Range(), b = new Range();
      a.setStart(node, 0); a.setEnd(node, words[part.from][0]); b.setStart(node, words[part.to][1]); b.setEnd(node, node.length);
      CSS.highlights.set('rest', new Highlight(a, b));
    },
    get active() { return line.length > 0; },
    // Nouveau verset à l'écran. Sans minutage complet, pas de repère plutôt qu'un repère faux.
    set(textNode, codes) {
      stop(); at = -1; box.hidden = true; node = textNode; words = wordsOf(textNode.data); line = timeline(codes);
      if (line.some(([, i]) => !words[i])) line = [];
      if (!audio.paused) frame = requestAnimationFrame(loop); // déjà en lecture : le repère reprend tout de suite
    },
    clear() { stop(); at = -1; box.hidden = true; },
  };
}
