// Fenêtre d'écoute : téléchargement du modèle, enregistrement (10 s), recherche, résultats.
import { SIZE, hasModel, deleteModel, download } from './model.js';
import { READINGS } from './readings.js';
const SECONDS = 10, RATE = 16000, MIN_SECONDS = 2;

export function setupListen({ $, el, num, toEastern, keepAwake, verse, open }) {
  const dlg = $('listen');
  let worker = null, idle = 0, waiting = null, rec = null, abort = null;
  let run = 0; // change à chaque étape : une réponse tardive d'une étape annulée est ignorée

  function view(title, { text = '', main = '', onMain = null, meter = false, progress = null, cancel = 'إلغاء' } = {}) {
    $('li-title').textContent = title; $('li-text').textContent = text;
    $('li-main').textContent = main; $('li-main').hidden = !main; $('li-main').onclick = onMain;
    $('li-meter').hidden = !meter; $('li-progress').hidden = progress === null; $('li-cancel').textContent = cancel;
    if (progress === 'busy') $('li-progress').removeAttribute('value'); else $('li-progress').value = progress || 0;
    $('li-results').replaceChildren(); dlg.scrollTop = 0;
    if (main) $('li-main').focus();
  }

  // ---------- Worker ----------
  function dropWorker(message = 'stopped') {
    worker?.terminate(); worker = null;
    const w = waiting; waiting = null; w?.reject(Error(message));
  }
  function wake() {
    clearTimeout(idle);
    if (worker) return;
    worker = new Worker(new URL('./recognizer.js', import.meta.url), { type: 'module' });
    worker.onerror = e => dropWorker(e.message || 'worker');
    worker.onmessage = ({ data }) => {
      if (data.error) return dropWorker(data.error);
      const w = waiting; waiting = null; w?.resolve(data.result);
    };
    worker.postMessage({ init: READINGS.hafs.text });
  }
  function recognize(samples) {
    wake();
    return new Promise((resolve, reject) => { waiting = { resolve, reject }; worker.postMessage({ samples }, [samples.buffer]); });
  }
  // Libère la mémoire du téléphone après deux minutes sans écoute.
  function rest() { clearTimeout(idle); idle = setTimeout(dropWorker, 120000); }

  // ---------- Étapes ----------
  async function start() {
    const id = ++run;
    view('جارٍ التحضير…'); dlg.showModal(); keepAwake(true);
    const ok = await hasModel();
    if (id !== run) return;
    if (ok) return record();
    view('تحميل نموذج التعرف على التلاوة', {
      text: `يلزم تحميل ${toEastern(Math.round(SIZE / 1e6) + 15)} ميغابايت مرة واحدة فقط. بعد ذلك يعمل التعرف دون إنترنت. يُفضل استعمال الواي فاي.`,
      main: 'تحميل', onMain: fetchModel,
    });
  }

  async function fetchModel() {
    const id = ++run; abort = new AbortController();
    view('جارٍ التحميل…', { text: '٠٪', progress: 0 });
    try {
      let shown = 0;
      await download(p => {
        if (id !== run) return;
        $('li-progress').value = p * 100;
        const n = Math.floor(p * 100);
        if (n !== shown) { shown = n; $('li-text').textContent = n > 99 ? 'جارٍ التحقق من الملف…' : toEastern(n) + '٪'; }
      }, abort.signal);
      if (id === run) view('النموذج جاهز', { text: 'قرّب الهاتف من صوت التلاوة ثم ابدأ.', main: 'ابدأ الاستماع', onMain: record });
    } catch (e) {
      console.warn('model', e);
      if (id !== run) return;
      if (e.name === 'QuotaExceededError') view('لا توجد مساحة كافية في الهاتف', { main: 'إعادة المحاولة', onMain: fetchModel });
      else view('انقطع التحميل', { text: 'سيُستأنف التحميل من حيث توقف.', main: 'متابعة التحميل', onMain: fetchModel });
    }
  }

  async function record() {
    const id = ++run;
    view('جارٍ تشغيل الميكروفون…'); wake();
    let stream, ctx;
    const close = () => { stream?.getTracks().forEach(t => t.stop()); if (ctx && ctx.state !== 'closed') ctx.close(); };
    try {
      // Sans réduction de bruit ni d'écho : conçues pour la voix proche, elles abîment une récitation lointaine.
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true, channelCount: 1 } });
      ctx = new AudioContext({ sampleRate: RATE });
      await ctx.audioWorklet.addModule(new URL('./mic-worklet.js', import.meta.url));
      if (ctx.state === 'suspended') await ctx.resume();
    } catch (e) {
      console.warn('mic', e); close();
      if (id === run) view('تعذر استعمال الميكروفون', {
        text: e.name === 'NotAllowedError' ? 'اسمح باستعمال الميكروفون من إعدادات الموقع في المتصفح، ثم أعد المحاولة.' : 'تأكد من أن الميكروفون غير مستعمل في تطبيق آخر.',
        main: 'إعادة المحاولة', onMain: record,
      });
      return;
    }
    if (id !== run) return close();
    const all = new Float32Array(SECONDS * RATE), tap = new AudioWorkletNode(ctx, 'tap');
    let n = 0, left = SECONDS;
    rec = { cancel() { rec = null; close(); } };
    const finish = () => { if (rec) { rec.cancel(); analyse(all.slice(0, n)); } };
    view('أستمع الآن…', { text: 'قرّب الهاتف من صوت التلاوة', meter: true, main: 'توقف وابحث', onMain: finish });
    $('li-count').textContent = toEastern(SECONDS); navigator.vibrate?.(80);
    tap.port.onmessage = ({ data }) => {
      if (!rec) return;
      const k = Math.min(data.length, all.length - n);
      all.set(data.subarray(0, k), n); n += k;
      let e = 0; for (const v of data) e += v * v;
      $('li-ring').style.setProperty('--level', Math.min(1, Math.sqrt(e / data.length) * 6).toFixed(2));
      const s = Math.ceil(SECONDS - n / RATE);
      if (s !== left) { left = s; $('li-count').textContent = toEastern(s); }
      if (n >= all.length) finish();
    };
    ctx.createMediaStreamSource(stream).connect(tap);
    tap.connect(ctx.destination); // sortie muette, nécessaire pour que le son circule
  }

  async function analyse(samples) {
    const id = ++run, again = { main: 'إعادة الاستماع', onMain: record, cancel: 'إغلاق' };
    navigator.vibrate?.([60, 60, 60]);
    if (samples.length < MIN_SECONDS * RATE) return view('التسجيل قصير جدًا', { ...again, text: 'استمع بضع ثوانٍ على الأقل.' });
    view('جارٍ البحث عن الآية…', { progress: 'busy' });
    let r;
    try { r = await recognize(samples); }
    catch (e) { console.warn('recognize', e); if (id === run) view('حدث خطأ أثناء البحث', again); return; }
    finally { rest(); }
    if (id !== run) return;
    console.info('recognized', JSON.stringify(r));
    if (r.confident) { dlg.close(); open(r.results[0]); return; }
    if (!r.results.length) return view('لم أتعرف على الآية', { ...again, text: 'اقترب من مصدر الصوت وحاول مرة أخرى.' });
    view('اختر الآية الصحيحة', again);
    $('li-results').replaceChildren(...r.results.map(x => {
      const v = verse(x);
      const b = el('button', {}, el('div', {}, v.name + ' ', num(x.sura)), el('div', {}, 'الآية ', num(x.aya)), el('span', { className: 'q', textContent: v.text }));
      b.onclick = () => { dlg.close(); open(x); };
      return b;
    }));
    $('li-results').firstChild.focus(); dlg.scrollTop = 0;
  }

  dlg.addEventListener('close', () => {
    run++; rec?.cancel(); abort?.abort(); abort = null;
    if (worker) rest();
    if (!location.hash.slice(1)) keepAwake(false);
  });
  $('li-cancel').onclick = () => dlg.close();
  return { start, hasModel, deleteModel: () => { dropWorker(); return deleteModel(); } };
}
