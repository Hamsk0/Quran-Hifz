// Worker : son (16 kHz) -> transcription -> verset. Tout se passe dans le téléphone.
import * as ort from '../vendor/ort.wasm.min.mjs';
import { read } from './model.js';
import { buildIndex, search } from './matcher.js';
import { features, decode } from './speech.js';

let ready;
async function init(textUrl) {
  ort.env.wasm.wasmPaths = new URL('../vendor/', import.meta.url).href;
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  const get = async (f, as) => (await fetch(new URL('../' + f, import.meta.url)))[as]();
  const [text, vocab, mel] = await Promise.all([get(textUrl, 'json'), get('data/vocab.json', 'json'), get('data/mel.bin', 'arrayBuffer')]);
  const session = await ort.InferenceSession.create(await read(), { executionProviders: ['wasm'] });
  return { index: buildIndex(text), vocab, mel: new Float32Array(mel), session };
}

async function recognize(samples) {
  const { index, vocab, mel, session } = await ready;
  const t = performance.now();
  const { data, frames } = features(samples, mel);
  const out = await session.run({
    features: new ort.Tensor('float32', data, [1, 80, frames]),
    lengths: new ort.Tensor('int64', BigInt64Array.of(BigInt(frames)), [1]),
  });
  const lp = out.log_probs, text = decode(lp.data, lp.dims[1], lp.dims[2], vocab);
  for (const k in out) out[k].dispose();
  return { text, ...search(index, text), ms: Math.round(performance.now() - t), threads: ort.env.wasm.numThreads };
}

onmessage = async ({ data }) => {
  try {
    if (data.init) { ready = init(data.init); await ready; }
    else postMessage({ result: await recognize(data.samples) });
  } catch (e) { postMessage({ error: String(e?.message || e) }); }
};
