// Lecture audio en ligne, verset par verset, avec répétition et lecture continue.
export function createPlayer({ url, getRepeat, isContinuous, next, onChange, onError }) {
  const audio = new Audio();
  audio.crossOrigin = 'anonymous';
  audio.preload = 'auto';
  let done = 0, wanted = false, src = '', ahead = null;
  const change = () => onChange({ playing: wanted, done });

  function load(restart) {
    const u = url();
    if (u !== src) { src = u; audio.src = u; done = 0; }
    else if (restart) { audio.currentTime = 0; done = 0; }
  }
  async function play(restart = false) {
    wanted = true;
    if (audio.error) src = '';
    load(restart);
    change();
    try { await audio.play(); } catch (e) { if (e.name !== 'AbortError') fail(); }
  }
  function pause() { wanted = false; audio.pause(); change(); }
  function fail() { if (!wanted) return; wanted = false; src = ''; change(); onError(); }

  audio.addEventListener('error', () => { if (src) fail(); });
  // Pause imposée par le système (appel téléphonique, autre appli) : le bouton doit le montrer.
  audio.addEventListener('pause', () => { if (wanted && !audio.ended && audio.readyState > 2 && !audio.seeking) { wanted = false; change(); } });
  audio.addEventListener('playing', () => {
    const n = isContinuous() && next(true);
    if (n) { ahead = new Audio(); ahead.crossOrigin = 'anonymous'; ahead.preload = 'auto'; ahead.src = n; }
  });
  audio.addEventListener('ended', () => {
    if (++done < getRepeat()) { audio.currentTime = 0; audio.play().catch(fail); change(); return; }
    done = 0;
    if (isContinuous() && next(true)) { next(); play(); } else { wanted = false; change(); }
  });
  return {
    audio, play, pause,
    toggle: () => wanted ? pause() : play(audio.ended),
    get playing() { return wanted; },
    // L'écran a changé de verset : on suit si la lecture était en cours.
    moved() { if (wanted) play(); else { audio.pause(); done = 0; change(); } },
    stop() { wanted = false; audio.pause(); done = 0; change(); },
  };
}
