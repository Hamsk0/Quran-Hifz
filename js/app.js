import { READINGS } from './readings.js';
import { state, save } from './store.js';
import { toEastern, toWestern, skeleton, latin, forFont } from './text.js';
import { createPlayer } from './player.js';
import { createFollow } from './follow.js';
import { setupListen } from './listen.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const MIN = 32, MAX = 140;
const COLORS = [['Blanc', '#ffffff'], ['Jaune', '#ffe600'], ['Vert clair', '#7dff8a'], ['Bleu ciel', '#6ff3ff'], ['Orange', '#ffb347']];
const REPEATS = [1, 3, 5, 10];

const reading = READINGS[state.reading] || READINGS.hafs;
const quran = await (await fetch(reading.text)).json();
const keys = quran.suras.map(s => skeleton(s.name)), latinKeys = quran.suras.map(s => latin(s.latin));
let cur = null; // { sura, aya } sur l'écran de lecture

// ---------- Outils ----------
function num(n) {
  const s = el('span', { className: 'num' }, el('span', { textContent: toEastern(n) }));
  if (state.western) { const w = el('small', { textContent: n }); w.ariaHidden = 'true'; s.append(w); }
  return s;
}
const suraOf = n => quran.suras[n - 1];
const valid = (s, a) => suraOf(s) && a >= 1 && a <= suraOf(s).ayat.length;
let toastTimer;
function toast(text) {
  $('toast').textContent = text; $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').hidden = true, 7000);
}
$('toast').onclick = () => $('toast').hidden = true;
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());

// ---------- Navigation (le bouton retour d'Android ramène à l'accueil) ----------
const open = (sura, aya = 1) => { location.hash = `${sura}/${aya}`; };
function route() {
  const [s, a] = location.hash.slice(1).split('/').map(Number);
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  if (valid(s, a)) {
    $('home').hidden = true; $('reader').hidden = false;
    $('q').value = '';
    show(s, a); keepAwake(true); save({ inReader: true });
  } else {
    cur = null; player.stop(); keepAwake(false); save({ inReader: false });
    $('reader').hidden = true; $('home').hidden = false;
    document.title = 'الْقُرْآنُ الْكَرِيمُ';
    renderHome();
  }
}
let lock = null;
async function keepAwake(on) {
  try {
    if (on && !lock) { lock = await navigator.wakeLock.request('screen'); lock.onrelease = () => lock = null; }
    else if (!on && lock) await lock.release();
  } catch {}
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && cur) keepAwake(true); });

// ---------- Accueil ----------
function card(label, sura, aya) {
  const b = el('button', { className: 'card' }, el('span', { textContent: label, lang: 'fr', dir: 'ltr' }), el('b', { textContent: `سُورَةُ ${suraOf(sura).title}` }), el('div', { lang: 'fr', dir: 'ltr' }, 'Verset ', num(aya)));
  b.onclick = () => open(sura, aya);
  return b;
}
function renderHome() {
  const cards = [], f = state.favorite, l = state.last;
  if (f) cards.push(card('★ Sourate que j’apprends', f, state.lastBySura[f] || 1));
  if (l && valid(l.sura, l.aya)) cards.push(card('Continuer la lecture', l.sura, l.aya));
  $('cards').replaceChildren(...cards);
  renderList();
}
function findSuras(text) {
  const all = quran.suras.map((_, i) => i + 1), t = toWestern(text).trim();
  if (!t) return all;
  const d = t.match(/\d+/);
  if (d) {
    const n = +d[0];
    return all.filter(i => String(i).startsWith(n)).sort((a, b) => (b === n) - (a === n) || a - b);
  }
  if (/[a-z]/i.test(t)) {
    // Nom écrit en lettres latines : « baqara », « Yacine », « al moulk »…
    const k = latin(t), bones = x => x.replace(/[aeiou]/g, ''), b = bones(k);
    if (!k) return all;
    const rank = n => n === k ? 0 : n.startsWith(k) ? 1 : n.includes(k) ? 3 : b.length < 2 ? 9 : bones(n) === b ? 2 : bones(n).startsWith(b) ? 4 : 9;
    return latinKeys.map((n, i) => [rank(n), i + 1]).filter(x => x[0] < 9).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(x => x[1]);
  }
  const k = skeleton(t).replace(/^سوره?\s*/, '');
  if (!k) return /^سور/.test(skeleton(t)) ? all : [];
  const rank = name => name === k || name === 'ال' + k ? 0
    : name.startsWith(k) || name.startsWith('ال' + k) ? 1
    : name.replace(/ /g, '').includes(k.replace(/ /g, '')) ? 2 : 9;
  return keys.map((n, i) => [rank(n), i + 1]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[1]);
}
function renderList() {
  const q = $('q').value, found = findSuras(q);
  $('clear').hidden = !q; $('cards').hidden = !!q.trim(); $('empty').hidden = !!found.length;
  $('list').replaceChildren(...found.map(n => {
    const s = suraOf(n), fav = state.favorite === n;
    const o = el('button', { className: 'open' }, num(n), el('span', { className: 'name' }, el('small', { textContent: 'سُورَةُ ' }), s.title));
    o.onclick = () => open(n, 1);
    const st = el('button', { className: 'star', innerHTML: '<svg><use href="#i-star"/></svg>' });
    st.ariaLabel = `Sourate ${s.latin} : sourate que j’apprends`; st.lang = 'fr'; st.ariaPressed = String(fav);
    st.onclick = () => {
      toggleFav(n); const top = st.getBoundingClientRect().top;
      renderHome();
      const again = $('list').children[found.indexOf(n)].querySelector('.star');
      again.focus({ preventScroll: true }); scrollBy(0, again.getBoundingClientRect().top - top);
    };
    return el('li', {}, o, st);
  }));
}
function toggleFav(n) {
  const on = state.favorite !== n;
  save({ favorite: on ? n : null });
  toast(on ? `La sourate ${suraOf(n).latin} est maintenant en haut de l’accueil.` : 'La sourate n’est plus en haut de l’accueil.');
}
$('q').oninput = renderList;
const hint = () => { $('q').placeholder = innerWidth < 420 ? 'N° ou nom' : 'Numéro ou nom de la sourate'; };
hint(); addEventListener('resize', hint);
$('clear').onclick = () => { $('q').value = ''; renderList(); $('q').focus(); };
$('search').onsubmit = e => { e.preventDefault(); const f = findSuras($('q').value); if ($('q').value.trim() && f.length) open(f[0], 1); };

// ---------- Lecture ----------
let whereTimer;
function step(d, withinSura = false) {
  let { sura, aya } = cur; aya += d;
  if (!valid(sura, aya)) {
    if (withinSura || !suraOf(sura + d)) return null;
    sura += d; aya = d > 0 ? 1 : suraOf(sura).ayat.length;
  }
  return { sura, aya };
}
function show(sura, aya) {
  const moved = !cur || cur.sura !== sura || cur.aya !== aya;
  cur = { sura, aya };
  const s = suraOf(sura);
  save({ last: cur, lastBySura: { ...state.lastBySura, [sura]: aya } });
  const v = $('verse'); v.replaceChildren();
  if (aya === 1 && sura !== 1 && sura !== 9) v.append(el('span', { className: 'basmala', textContent: forFont(quran.basmalaVariants[sura] || quran.basmala) }));
  const text = new Text(forFont(s.ayat[aya - 1]));
  v.append(text, here); follow.set(text, times?.[sura - 1][aya - 1]);
  const d = state.western ? String : toEastern;
  $('where').replaceChildren(el('span', { textContent: `S:${d(sura)}` }), el('span', { textContent: `V:${d(aya)}` }));
  $('where').classList.add('on');
  clearTimeout(whereTimer); whereTimer = setTimeout(() => $('where').classList.remove('on'), 3000);
  $('say').textContent = `سُورَةُ ${s.title}، الْآيَةُ ${toEastern(aya)}`;
  $('prev').disabled = !step(-1); $('next').disabled = !step(1);
  document.title = `سُورَةُ ${s.title} - ${toEastern(aya)}`;
  if (state.part && (state.part.sura !== sura || state.part.aya !== aya || state.part.to >= follow.count)) save({ part: null });
  follow.limit(state.part);
  fit(); $('area').scrollTop = 0; handsOff = 0;
  if (moved) player.moved();
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: `${s.title} - ${toEastern(aya)}`, artist: reading.reciter, artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
}
// replaceState : un seul retour suffit pour revenir à l'accueil.
function go(to) { if (!to) return; history.replaceState(null, '', `#${to.sura}/${to.aya}`); show(to.sura, to.aya); }

// Applique la taille choisie ; la réduit seulement si un mot est plus large que l'écran.
function fit() {
  document.documentElement.style.setProperty('--size', state.size + 'px');
  const v = $('verse'); v.style.fontSize = ''; here.hidden = true;
  for (let i = 0; i < 4 && v.scrollWidth > v.clientWidth + 1; i++)
    v.style.fontSize = Math.floor(parseFloat(getComputedStyle(v).fontSize) * v.clientWidth / v.scrollWidth * .98) + 'px';
  follow.place();
}
document.fonts.load('40px "Amiri Quran"', 'ب').then(() => cur && fit());
addEventListener('resize', () => cur && fit());

const player = createPlayer({
  url: () => reading.audio(cur.sura, cur.aya),
  getRepeat: () => state.repeat,
  getPart: () => cur && state.part && follow.span(state.part.from, state.part.to),
  isContinuous: () => state.continuous && !state.part,
  next(peek) { const n = cur && step(1, true); if (peek) return n && reading.audio(n.sura, n.aya); go(n); },
  onChange: ({ playing, done, over }) => {
    $('play').textContent = playing ? 'Pause' : 'Écouter';
    renderRepeat(playing ? done + 1 : 0);
    if (over) follow.clear();
  },
  onError: () => toast('Lecture impossible. Vérifie la connexion internet, puis réessaie.'),
});
// Options : seulement après un appui prolongé.
let turn = 0;
function renderRepeat(now = turn) {
  turn = now;
  const n = state.repeat;
  $('repeat-title').textContent = turn && n > 1 ? `Répétition : ${toEastern(Math.min(turn, n))} sur ${toEastern(n)}` : 'Répétition';
  [...$('repeats').children].forEach((b, i) => b.ariaChecked = String(REPEATS[i] === n));
}
$('repeats').append(...REPEATS.map(n => {
  const b = el('button', { textContent: '×' + toEastern(n), ariaLabel: n === 1 ? 'مَرَّةً وَاحِدَةً' : `${toEastern(n)} مَرَّاتٍ`, onclick() { save({ repeat: n }); renderRepeat(); } });
  b.setAttribute('role', 'radio');
  return b;
}));
function renderCont() { $('cont').ariaChecked = String(state.continuous); $('cont').querySelector('b').textContent = state.continuous ? 'Oui' : 'Non'; }
$('cont').onclick = () => { save({ continuous: !state.continuous }); renderCont(); };
function renderFav() { $('fav').textContent = state.favorite === cur.sura ? 'Je n’apprends plus cette sourate' : 'J’apprends cette sourate'; }
// Apprendre un long verset par parties : l'appui prolongé désigne un mot, où la lecture s'arrête ou commence.
let heldWord = -1;
function renderPart() {
  const on = heldWord >= 0 && follow.active && follow.count > 1;
  $('until').hidden = $('from').hidden = !on; $('whole').hidden = !state.part;
  if (on) for (const id of ['until', 'from']) $(id).querySelector('b').textContent = follow.word(heldWord);
}
function setPart(from, to) {
  const all = from <= 0 && to >= follow.count - 1;
  save({ part: all ? null : { ...cur, from, to } });
  follow.limit(state.part); $('options').close(); handsOff = 0; player.play(true);
}
$('until').onclick = () => setPart(state.part && state.part.from <= heldWord ? state.part.from : 0, heldWord);
$('from').onclick = () => setPart(heldWord, state.part && state.part.to >= heldWord ? state.part.to : follow.count - 1);
$('whole').onclick = () => setPart(0, Infinity);
function openOptions(point) {
  if (!cur || document.querySelector('dialog[open]')) return;
  heldWord = point ? follow.wordAt(point.x, point.y) : -1;
  renderPart(); renderRepeat(); renderFav(); $('options').showModal(); $('options').scrollTop = 0;
}
$('more').onclick = () => openOptions();
$('play').onclick = () => player.toggle();
$('next').onclick = () => go(step(1));
$('prev').onclick = () => go(step(-1));
$('go-home').onclick = () => { location.hash = ''; };
$('fav').onclick = () => { toggleFav(cur.sura); renderFav(); };
if ('mediaSession' in navigator) {
  const actions = { play: () => cur && player.play(), pause: () => player.pause(), nexttrack: () => cur && go(step(1)), previoustrack: () => cur && go(step(-1)) };
  for (const a in actions) navigator.mediaSession.setActionHandler(a, actions[a]);
}

// Verset plus long que l'écran : le texte défile avec la récitation (sauf si on vient d'y toucher).
let handsOff = 0;
function scrollToY(y) {
  const a = $('area'), to = Math.max(0, Math.min(a.scrollHeight - a.clientHeight, y));
  if (Date.now() >= handsOff && Math.abs(to - a.scrollTop) > 30) a.scrollTo({ top: to, behavior: 'smooth' });
}
// Le repère suit le mot récité, et la ligne lue reste à l'écran.
const here = el('i', { id: 'here', hidden: true });
const follow = createFollow({ audio: player.audio, box: here, onMove: b => {
  const a = $('area');
  scrollToY(a.scrollTop + b.getBoundingClientRect().top - a.getBoundingClientRect().top - (a.clientHeight - b.offsetHeight) * .4);
} });
let times = null;
fetch(reading.times).then(r => r.ok ? r.json() : null).then(t => { times = t; if (t && cur) { follow.set([...$('verse').childNodes].find(n => n.nodeType === 3), t[cur.sura - 1][cur.aya - 1]); follow.limit(state.part); } }).catch(() => {});
player.audio.addEventListener('timeupdate', () => {
  const a = $('area'), over = a.scrollHeight - a.clientHeight, { currentTime: t, duration: d } = player.audio;
  if (player.playing && !follow.active && over > 10 && d) scrollToY(t / d * a.scrollHeight - a.clientHeight * .4);
});

// Choisir un verset : il s'affiche en grand et la récitation se lance.
$('pick').onclick = () => {
  $('options').close();
  $('grid').replaceChildren(...suraOf(cur.sura).ayat.map((_, i) => {
    const b = el('button', { ariaLabel: `Verset ${i + 1}` }, num(i + 1));
    if (i + 1 === cur.aya) b.setAttribute('aria-current', 'true');
    b.onclick = () => { $('verses').close(); go({ sura: cur.sura, aya: i + 1 }); player.play(true); };
    return b;
  }));
  $('verses').showModal();
  $('grid').querySelector('[aria-current]').scrollIntoView({ block: 'center' });
};

// Gestes : toucher = écouter, glisser = verset suivant/précédent, pincer = taille, appui prolongé = options.
const area = $('area');
let t0 = null, pinch = null, gesture = false, held = false, holdTimer;
function hold(point) { clearTimeout(holdTimer); if (held) return; held = gesture = true; t0 = null; navigator.vibrate?.(40); openOptions(point); }
const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
area.addEventListener('touchstart', e => {
  handsOff = Date.now() + 6000; clearTimeout(holdTimer); held = false;
  if (e.touches.length === 2) { pinch = { d: dist(e.touches), size: state.size }; t0 = null; gesture = true; }
  else if (e.touches.length === 1) { t0 = { x: e.touches[0].clientX, y: e.touches[0].clientY }; gesture = false; const point = t0; holdTimer = setTimeout(() => hold(point), 600); }
}, { passive: true });
area.addEventListener('touchmove', e => {
  if (t0 && Math.hypot(e.touches[0].clientX - t0.x, e.touches[0].clientY - t0.y) > 12) clearTimeout(holdTimer);
  if (!pinch || e.touches.length < 2) return;
  e.preventDefault();
  state.size = Math.round(Math.min(MAX, Math.max(MIN, pinch.size * dist(e.touches) / pinch.d)));
  fit();
}, { passive: false });
area.addEventListener('touchend', e => {
  clearTimeout(holdTimer);
  if (held) { if (e.cancelable) e.preventDefault(); return; } // relâcher le doigt ne doit rien toucher dans les options
  if (pinch) { if (!e.touches.length) { pinch = null; save({}); } return; }
  if (!t0) return;
  const x = e.changedTouches[0].clientX - t0.x, y = e.changedTouches[0].clientY - t0.y;
  t0 = null;
  // Sens du moushaf : la page suivante vient de la gauche, on glisse donc vers la droite.
  if (Math.abs(x) > 60 && Math.abs(x) > Math.abs(y) * 1.5) { gesture = true; go(step(x > 0 ? 1 : -1)); }
});
area.addEventListener('contextmenu', e => { e.preventDefault(); if (!pinch) hold({ x: e.clientX, y: e.clientY }); });
area.addEventListener('mousedown', () => { held = false; });
area.addEventListener('touchcancel', () => { clearTimeout(holdTimer); t0 = null; if (pinch) { pinch = null; save({}); } });
area.addEventListener('click', () => { if (gesture) { gesture = false; return; } handsOff = 0; player.toggle(); });
addEventListener('keydown', e => {
  if (!cur || document.querySelector('dialog[open]')) return;
  if (e.key === 'ArrowLeft') go(step(1));
  if (e.key === 'ArrowRight') go(step(-1));
});

// ---------- Réglages ----------
function applySize() {
  document.documentElement.style.setProperty('--size', state.size + 'px');
  $('size').setAttribute('aria-valuetext', toEastern(state.size));
}
function renderSettings() {
  $('size').value = state.size; applySize();
  $('western').ariaChecked = String(state.western);
  $('western').querySelector('b').textContent = state.western ? 'Oui' : 'Non';
  document.documentElement.style.setProperty('--text', state.color);
  $('colors').replaceChildren(...COLORS.map(([name, c]) => {
    const b = el('button', {}, el('i'), name);
    b.style.setProperty('--c', c); b.setAttribute('role', 'radio'); b.ariaChecked = String(c === state.color);
    b.onclick = () => { save({ color: c }); renderSettings(); $('colors').querySelector('[aria-checked=true]').focus(); };
    return b;
  }));
}
$('colors').setAttribute('role', 'radiogroup'); $('colors').ariaLabel = 'Couleur du texte';
$('sample').textContent = forFont(quran.suras[0].ayat[1]);
$('size').oninput = () => { save({ size: +$('size').value }); applySize(); };
$('western').onclick = () => { save({ western: !state.western }); renderSettings(); renderHome(); };
$('open-settings').onclick = async () => {
  renderSettings(); $('settings').showModal(); $('settings').scrollTop = 0;
  $('model-row').hidden = !await listen.hasModel();
};
$('model-del').onclick = async () => { await listen.deleteModel(); $('model-row').hidden = true; toast('Le modèle est supprimé du téléphone.'); };

// ---------- Micro (accueil uniquement) ----------
const listen = setupListen({
  $, el, num, keepAwake,
  verse: r => ({ name: suraOf(r.sura).title, text: forFont(suraOf(r.sura).ayat[r.aya - 1]) }),
  open: r => open(r.sura, r.aya),
});
$('mic').onclick = () => listen.start();

// ---------- Démarrage ----------
renderSettings(); renderRepeat(); renderCont();
// L'appli a été fermée pendant la lecture : on rouvre le même verset.
if (!location.hash && state.inReader && state.last && valid(state.last.sura, state.last.aya)) {
  history.replaceState(null, '', `#${state.last.sura}/${state.last.aya}`);
  // Le bouton retour doit mener à l'accueil. Chrome ignore une étape ajoutée sans geste : on l'ajoute au premier toucher.
  const addHome = () => {
    for (const t of ['touchend', 'click', 'keydown']) removeEventListener(t, addHome, true);
    if (!cur) return;
    history.replaceState(null, '', './'); history.pushState(null, '', `#${cur.sura}/${cur.aya}`);
  };
  for (const t of ['touchend', 'click', 'keydown']) addEventListener(t, addHome, true);
}
route();
addEventListener('hashchange', route);

if ('serviceWorker' in navigator) {
  // Le service worker ajoute les en-têtes qui permettent au modèle d'utiliser plusieurs cœurs :
  // un seul rechargement discret est nécessaire à la toute première visite.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!crossOriginIsolated && !cur && !document.querySelector('dialog[open]') && !$('q').value && !sessionStorage.coi) {
      sessionStorage.coi = 1; location.reload();
    }
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
}
