import { READINGS } from './readings.js';
import { state, save } from './store.js';
import { toEastern, toWestern, skeleton } from './text.js';
import { createPlayer } from './player.js';
import { setupListen } from './listen.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const MIN = 32, MAX = 140;
const COLORS = [['أبيض', '#ffffff'], ['أصفر', '#ffe600'], ['أخضر فاتح', '#7dff8a'], ['أزرق سماوي', '#6ff3ff'], ['برتقالي', '#ffb347']];
const REPEATS = [1, 3, 5, 10];

const reading = READINGS[state.reading] || READINGS.hafs;
const quran = await (await fetch(reading.text)).json();
const keys = quran.suras.map(s => skeleton(s.name));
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
    show(s, a); keepAwake(true);
  } else {
    cur = null; player.stop(); keepAwake(false);
    $('reader').hidden = true; $('home').hidden = false;
    document.title = 'القرآن الكريم';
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
  const b = el('button', { className: 'card' }, el('span', { textContent: label }), el('b', { textContent: `سورة ${suraOf(sura).name}` }), el('div', {}, 'الآية ', num(aya)));
  b.onclick = () => open(sura, aya);
  return b;
}
function renderHome() {
  const cards = [], f = state.favorite, l = state.last;
  if (f) cards.push(card('★ السورة التي أحفظها', f, state.lastBySura[f] || 1));
  if (l && valid(l.sura, l.aya)) cards.push(card('متابعة القراءة', l.sura, l.aya));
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
    const o = el('button', { className: 'open' }, num(n), el('span', { className: 'name', textContent: s.name }));
    o.onclick = () => open(n, 1);
    const st = el('button', { className: 'star', innerHTML: '<svg><use href="#i-star"/></svg>' });
    st.ariaLabel = `سورة ${s.name}: السورة التي أحفظها`; st.ariaPressed = String(fav);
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
  toast(on ? `سورة ${suraOf(n).name} في أعلى الصفحة الرئيسية` : 'أزيلت السورة من أعلى الصفحة الرئيسية');
}
$('q').oninput = renderList;
$('clear').onclick = () => { $('q').value = ''; renderList(); $('q').focus(); };
$('search').onsubmit = e => { e.preventDefault(); const f = findSuras($('q').value); if ($('q').value.trim() && f.length) open(f[0], 1); };

// ---------- Lecture ----------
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
  if (aya === 1 && sura !== 1 && sura !== 9) v.append(el('span', { className: 'basmala', textContent: quran.basmalaVariants[sura] || quran.basmala }));
  v.append(s.ayat[aya - 1]);
  $('pick').replaceChildren(el('span', { textContent: s.name }), ' ', num(sura), el('span', { className: 'aya' }, 'الآية ', num(aya)));
  $('pick').ariaLabel = `سورة ${s.name}، رقم ${toEastern(sura)}، الآية ${toEastern(aya)}. اختر آية أخرى`;
  $('fav').ariaLabel = 'السورة التي أحفظها'; $('fav').ariaPressed = String(state.favorite === sura);
  $('prev').disabled = !step(-1); $('next').disabled = !step(1);
  document.title = `سورة ${s.name} - ${toEastern(aya)}`;
  fit(); $('area').scrollTop = 0; handsOff = 0;
  if (moved) player.moved();
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: `${s.name} - ${toEastern(aya)}`, artist: reading.reciter, artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
}
// replaceState : un seul retour suffit pour revenir à l'accueil.
function go(to) { if (!to) return; history.replaceState(null, '', `#${to.sura}/${to.aya}`); show(to.sura, to.aya); }

// Applique la taille choisie ; la réduit seulement si un mot est plus large que l'écran.
function fit() {
  document.documentElement.style.setProperty('--size', state.size + 'px');
  const v = $('verse'); v.style.fontSize = '';
  for (let i = 0; i < 4 && v.scrollWidth > v.clientWidth + 1; i++)
    v.style.fontSize = Math.floor(parseFloat(getComputedStyle(v).fontSize) * v.clientWidth / v.scrollWidth * .98) + 'px';
}
document.fonts.load('40px "Amiri Quran"', 'ب').then(() => cur && fit());
addEventListener('resize', () => cur && fit());

const player = createPlayer({
  url: () => reading.audio(cur.sura, cur.aya),
  getRepeat: () => state.repeat,
  isContinuous: () => state.continuous,
  next(peek) { const n = cur && step(1, true); if (peek) return n && reading.audio(n.sura, n.aya); go(n); },
  onChange: ({ playing, done }) => {
    $('play').querySelector('use').setAttribute('href', playing ? '#i-pause' : '#i-play');
    $('play').querySelector('span').textContent = playing ? 'إيقاف' : 'استماع';
    renderRepeat(playing ? done + 1 : 0);
  },
  onError: () => toast('تعذر تشغيل التلاوة. تحقق من الاتصال بالإنترنت ثم حاول مرة أخرى.'),
});
function renderRepeat(turn = 0) {
  const n = state.repeat, b = $('repeat');
  const text = n === 1 ? 'مرة واحدة' : turn ? `${toEastern(Math.min(turn, n))} من ${toEastern(n)}` : `${toEastern(n)} مرات`;
  b.replaceChildren('التكرار', el('b', { textContent: text }));
  b.classList.toggle('on', n > 1);
}
function renderCont() { $('cont').ariaPressed = String(state.continuous); $('cont').querySelector('b').textContent = state.continuous ? 'مفعلة' : 'متوقفة'; }
$('repeat').onclick = () => { save({ repeat: REPEATS[(REPEATS.indexOf(state.repeat) + 1) % REPEATS.length] }); renderRepeat(); };
$('cont').onclick = () => { save({ continuous: !state.continuous }); renderCont(); };
$('play').onclick = () => player.toggle();
$('next').onclick = () => go(step(1));
$('prev').onclick = () => go(step(-1));
$('go-home').onclick = () => { location.hash = ''; };
$('fav').onclick = () => { toggleFav(cur.sura); $('fav').ariaPressed = String(state.favorite === cur.sura); };
if ('mediaSession' in navigator) {
  const actions = { play: () => cur && player.play(), pause: () => player.pause(), nexttrack: () => cur && go(step(1)), previoustrack: () => cur && go(step(-1)) };
  for (const a in actions) navigator.mediaSession.setActionHandler(a, actions[a]);
}

// Verset plus long que l'écran : le texte défile avec la récitation (sauf si on vient d'y toucher).
let handsOff = 0;
player.audio.addEventListener('timeupdate', () => {
  const a = $('area'), over = a.scrollHeight - a.clientHeight, { currentTime: t, duration: d } = player.audio;
  if (!player.playing || over < 10 || !d || Date.now() < handsOff) return;
  const y = Math.max(0, Math.min(over, t / d * a.scrollHeight - a.clientHeight * .4));
  if (Math.abs(y - a.scrollTop) > 30) a.scrollTo({ top: y, behavior: 'smooth' });
});

// Choisir un verset : il s'affiche en grand et la récitation se lance.
$('pick').onclick = () => {
  $('grid').replaceChildren(...suraOf(cur.sura).ayat.map((_, i) => {
    const b = el('button', { ariaLabel: `الآية ${toEastern(i + 1)}` }, num(i + 1));
    if (i + 1 === cur.aya) b.setAttribute('aria-current', 'true');
    b.onclick = () => { $('verses').close(); go({ sura: cur.sura, aya: i + 1 }); player.play(true); };
    return b;
  }));
  $('verses').showModal();
  $('grid').querySelector('[aria-current]').scrollIntoView({ block: 'center' });
};

// Gestes : toucher = écouter, glisser = verset suivant/précédent, pincer = taille.
const area = $('area');
let t0 = null, pinch = null, gesture = false;
const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
area.addEventListener('touchstart', e => {
  handsOff = Date.now() + 6000;
  if (e.touches.length === 2) { pinch = { d: dist(e.touches), size: state.size }; t0 = null; gesture = true; }
  else if (e.touches.length === 1) { t0 = { x: e.touches[0].clientX, y: e.touches[0].clientY }; gesture = false; }
}, { passive: true });
area.addEventListener('touchmove', e => {
  if (!pinch || e.touches.length < 2) return;
  e.preventDefault();
  state.size = Math.round(Math.min(MAX, Math.max(MIN, pinch.size * dist(e.touches) / pinch.d)));
  fit();
}, { passive: false });
area.addEventListener('touchend', e => {
  if (pinch) { if (!e.touches.length) { pinch = null; save({}); } return; }
  if (!t0) return;
  const x = e.changedTouches[0].clientX - t0.x, y = e.changedTouches[0].clientY - t0.y;
  t0 = null;
  // Sens du moushaf : la page suivante vient de la gauche, on glisse donc vers la droite.
  if (Math.abs(x) > 60 && Math.abs(x) > Math.abs(y) * 1.5) { gesture = true; go(step(x > 0 ? 1 : -1)); }
});
area.addEventListener('touchcancel', () => { t0 = null; if (pinch) { pinch = null; save({}); } });
area.addEventListener('click', () => { if (gesture) { gesture = false; return; } player.toggle(); });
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
  $('western').querySelector('b').textContent = state.western ? 'مفعل' : 'متوقف';
  document.documentElement.style.setProperty('--text', state.color);
  $('colors').replaceChildren(...COLORS.map(([name, c]) => {
    const b = el('button', {}, el('i'), name);
    b.style.setProperty('--c', c); b.setAttribute('role', 'radio'); b.ariaChecked = String(c === state.color);
    b.onclick = () => { save({ color: c }); renderSettings(); $('colors').querySelector('[aria-checked=true]').focus(); };
    return b;
  }));
}
$('colors').setAttribute('role', 'radiogroup'); $('colors').ariaLabel = 'لون النص';
$('sample').textContent = quran.suras[0].ayat[1];
$('size').oninput = () => { save({ size: +$('size').value }); applySize(); };
$('western').onclick = () => { save({ western: !state.western }); renderSettings(); renderHome(); };
$('open-settings').onclick = async () => {
  renderSettings(); $('settings').showModal(); $('settings').scrollTop = 0;
  $('model-row').hidden = !await listen.hasModel();
};
$('model-del').onclick = async () => { await listen.deleteModel(); $('model-row').hidden = true; toast('حُذف النموذج من الهاتف.'); };

// ---------- Micro (accueil uniquement) ----------
const listen = setupListen({
  $, el, num, toEastern, keepAwake,
  verse: r => ({ name: suraOf(r.sura).name, text: suraOf(r.sura).ayat[r.aya - 1] }),
  open: r => open(r.sura, r.aya),
});
$('mic').onclick = () => listen.start();

// ---------- Démarrage ----------
renderSettings(); renderRepeat(); renderCont(); route();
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
