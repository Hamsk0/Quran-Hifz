// Spectrogramme log-mel identique à celui de NVIDIA NeMo (n_fft 512, fenêtre 400, pas 160), et décodage CTC.
const N = 512, HOP = 160, MELS = 80, BINS = 257;
const win = new Float64Array(N);
for (let i = 0; i < 400; i++) win[i + 56] = .5 - .5 * Math.cos(2 * Math.PI * i / 399);
const cos = new Float64Array(N / 2), sin = new Float64Array(N / 2), rev = new Uint16Array(N);
for (let i = 0; i < N / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / N); sin[i] = -Math.sin(2 * Math.PI * i / N); }
for (let i = 0; i < N; i++) for (let b = 0; b < 9; b++) if (i >> b & 1) rev[i] |= 256 >> b;

function fft(re, im) { // entrée déjà rangée dans l'ordre « rev »
  for (let size = 2; size <= N; size *= 2) {
    const half = size / 2, k = N / size;
    for (let i = 0; i < N; i += size) for (let j = 0; j < half; j++) {
      const a = i + j, b = a + half, c = cos[j * k], d = sin[j * k];
      const r = re[b] * c - im[b] * d, m = re[b] * d + im[b] * c;
      re[b] = re[a] - r; im[b] = im[a] - m; re[a] += r; im[a] += m;
    }
  }
}

export function features(x, mel) {
  const L = x.length, T = Math.floor(L / HOP), out = new Float32Array(MELS * T);
  const re = new Float64Array(N), im = new Float64Array(N), pow = new Float64Array(BINS);
  const at = i => i < 0 || i >= L ? 0 : i ? x[i] - .97 * x[i - 1] : x[0];
  for (let t = 0; t < T; t++) {
    const o = t * HOP - N / 2;
    im.fill(0);
    for (let i = 0; i < N; i++) re[rev[i]] = at(o + i) * win[i];
    fft(re, im);
    for (let f = 0; f < BINS; f++) pow[f] = re[f] * re[f] + im[f] * im[f];
    for (let m = 0; m < MELS; m++) {
      let e = 0;
      for (let f = 0, p = m * BINS; f < BINS; f++) e += mel[p + f] * pow[f];
      out[m * T + t] = Math.log(e + 2 ** -24);
    }
  }
  // Normalisation par bande : efface aussi la « couleur » constante du micro et de la salle.
  for (let m = 0; m < MELS; m++) {
    const row = out.subarray(m * T, m * T + T);
    let a = 0, v = 0;
    for (const e of row) a += e;
    a /= T;
    for (const e of row) v += (e - a) ** 2;
    v = Math.sqrt(v / (T - 1)) + 1e-5;
    for (let t = 0; t < T; t++) row[t] = (row[t] - a) / v;
  }
  return { data: out, frames: T };
}

export function decode(lp, T, V, vocab) {
  let last = -1, s = '';
  for (let t = 0; t < T; t++) {
    let k = 0;
    for (let v = 1; v < V; v++) if (lp[t * V + v] > lp[t * V + k]) k = v;
    if (k !== last && k < vocab.length) s += vocab[k];
    last = k;
  }
  return s;
}
