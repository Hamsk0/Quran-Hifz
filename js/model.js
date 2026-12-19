// Modèle de reconnaissance : téléchargé une fois, en morceaux (reprise possible), gardé sur le téléphone.
const REV = '8610befc93003013c54570f3c0b5319111dc0d35';
const MODEL_URL = `https://huggingface.co/mrmuminov/quran-fastconformer-ctc-ar/resolve/${REV}/onnx/model_int8.onnx`;
export const SIZE = 173847393;
const SHA256 = 'acfecea696b8ab2e99cf40cd7463bc3a4e323a4771dd7e54db372d076d51a97c';
const CHUNK = 16 * 1024 * 1024, PARTS = Math.ceil(SIZE / CHUNK);
const CACHE = 'listen-model-v1'; // même nom dans sw.js
// Moteur d'exécution : gardé avec le modèle, car inutile sans lui.
const RUNTIME = ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'].map(f => new URL('../vendor/' + f, import.meta.url).href);
const key = i => new URL(`../__model__/${REV}/${i}`, import.meta.url).href;

export const hasModel = async () => !!await (await caches.open(CACHE)).match(key('ok'));
export const deleteModel = () => caches.delete(CACHE);

export async function download(onProgress, signal) {
  const c = await caches.open(CACHE);
  navigator.storage?.persist?.();
  for (const u of RUNTIME) if (!await c.match(u)) {
    const r = await fetch(u, { signal });
    if (!r.ok) throw Error('runtime');
    await c.put(u, r);
  }
  for (let i = 0; i < PARTS; i++) {
    const from = i * CHUNK, to = Math.min(SIZE, from + CHUNK);
    if (!await c.match(key(i))) {
      const r = await fetch(MODEL_URL, { headers: { Range: `bytes=${from}-${to - 1}` }, signal, cache: 'no-store' });
      if (r.status !== 206) throw Error('http ' + r.status);
      const buf = new Uint8Array(to - from), reader = r.body.getReader();
      let n = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (n + value.length > buf.length) throw Error('size');
        buf.set(value, n); n += value.length;
        onProgress((from + n) / SIZE);
      }
      if (n !== buf.length) throw Error('incomplete');
      await c.put(key(i), new Response(buf));
    }
    onProgress(to / SIZE);
  }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await read()));
  if ([...digest].map(b => b.toString(16).padStart(2, '0')).join('') !== SHA256) { await deleteModel(); throw Error('hash'); }
  signal?.throwIfAborted();
  await c.put(key('ok'), new Response('1'));
}

export async function read() {
  const c = await caches.open(CACHE), out = new Uint8Array(SIZE);
  for (let i = 0; i < PARTS; i++) {
    const r = await c.match(key(i));
    if (!r) throw Error('missing part');
    out.set(new Uint8Array(await r.arrayBuffer()), i * CHUNK);
  }
  return out;
}
