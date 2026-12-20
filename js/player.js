// Lecture audio en ligne, verset par verset, avec répétition et lecture continue.
// getPart() : { start, end } en secondes pour n'écouter qu'une partie du verset, sinon null.
const PAUSE = 700; // respiration entre deux répétitions d'une partie (ms)
export function createPlayer({ url, getRepeat, getPart, isContinuous, next, onChange, onError }) {
  const audio = new Audio();
  audio.crossOrigin = 'anonymous';
  audio.preload = 'auto';
  let done = 0, wanted = false, over = false, src = '', ahead = null, gap = 0, clock = 0, cutting = false;
  const change = () => onChange({ playing: wanted, done, over });
  const halt = () => { clearTimeout(gap); gap = 0; };

  function toStart() { over = false; audio.volume = 1; audio.currentTime = getPart()?.start || 0; }
  function load(restart) {
    const u = url(), p = getPart();
    if (u !== src) { src = u; audio.src = u; done = 0; toStart(); return; }
    if (restart) done = 0;
    if (restart || over || audio.ended || (p && (audio.currentTime < p.start - .1 || audio.currentTime >= p.end - .05))) toStart();
  }
  async function start() { try { await audio.play(); } catch (e) { if (e.name !== 'AbortError') fail(); } }
  function play(restart = false) {
    wanted = true; halt();
    if (audio.error) src = '';
    load(restart);
    change();
    return start();
  }
  function pause() { wanted = false; halt(); audio.pause(); change(); }
  function fail() { if (!wanted) return; wanted = false; halt(); src = ''; change(); onError(); }

  // Fin du verset, ou de la partie choisie : on répète, on continue ou on s'arrête.
  function lap() {
    if (++done < getRepeat()) {
      if (getPart()) gap = setTimeout(() => { gap = 0; if (wanted) { toStart(); start(); } }, PAUSE);
      else { audio.currentTime = 0; start(); }
      change(); return;
    }
    done = 0;
    if (isContinuous() && next(true)) { next(); play(); } else { wanted = false; over = true; change(); }
  }
  // Arrêt précis au mot choisi, avec une très courte baisse du son. Un minuteur marche aussi écran éteint.
  function watch() {
    const p = getPart();
    if (!p || !wanted || gap || audio.paused) { if (audio.volume < 1) audio.volume = 1; return; }
    const left = p.end - audio.currentTime;
    audio.volume = Math.max(0, Math.min(1, left / .08));
    if (left <= .01) { cutting = true; audio.pause(); lap(); }
  }

  audio.addEventListener('error', () => { if (src) fail(); });
  // Pause imposée par le système (appel téléphonique, autre appli) : le bouton doit le montrer.
  audio.addEventListener('pause', () => {
    clearInterval(clock); clock = 0;
    if (cutting) { cutting = false; return; }
    if (wanted && !audio.ended && audio.readyState > 2 && !audio.seeking) { wanted = false; change(); }
  });
  audio.addEventListener('playing', () => {
    if (!clock) clock = setInterval(watch, 25);
    const n = isContinuous() && next(true);
    if (n) { ahead = new Audio(); ahead.crossOrigin = 'anonymous'; ahead.preload = 'auto'; ahead.src = n; }
  });
  audio.addEventListener('ended', lap);
  return {
    audio, play, pause,
    toggle: () => wanted ? pause() : play(),
    get playing() { return wanted; },
    // L'écran a changé de verset : on suit si la lecture était en cours.
    moved() { if (wanted) play(); else { audio.pause(); done = 0; change(); } },
    stop() { wanted = false; halt(); audio.pause(); done = 0; change(); },
  };
}
