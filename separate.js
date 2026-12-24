// Hapus vokal: vokal hampir selalu direkam di tengah (kiri = kanan).
// Tiap frekuensi dibandingkan kiri/kanannya, lalu bagian tengah di rentang suara manusia dibuang.
function separateVocals(L, R, sr, progress) {
  const N = 4096, hop = 1024, half = N / 2, len = L.length;
  const win = new Float32Array(N), cos = new Float32Array(half), sin = new Float32Array(half), rev = new Uint16Array(N);
  for (let i = 0; i < N; i++) { win[i] = Math.sqrt(2 / 3) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); let r = 0; for (let b = 0; b < 12; b++) r |= ((i >> b) & 1) << (11 - b); rev[i] = r; }
  for (let i = 0; i < half; i++) { cos[i] = Math.cos(2 * Math.PI * i / N); sin[i] = Math.sin(2 * Math.PI * i / N); }
  const fft = (re, im, dir) => {
    for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let s = 2; s <= N; s <<= 1) { const h = s >> 1, st = N / s; for (let i = 0; i < N; i += s) for (let j = 0, k = 0; j < h; j++, k += st) {
      const wr = cos[k], wi = -dir * sin[k], a = i + j, b = a + h, xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
      re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; } }
  };
  let side = 0, total = 1e-12;
  for (let i = 0; i < len; i += 7) { side += (L[i] - R[i]) ** 2; total += L[i] ** 2 + R[i] ** 2; }
  const mono = side / total < 0.002;
  const range = new Float32Array(half + 1).map((_, k) => { const f = k * sr / N; return Math.max(0, Math.min(1, (f - 110) / 60)) * Math.max(0, Math.min(1, (13000 - f) / 3000)); });
  const oL = new Float32Array(len), oR = new Float32Array(len), re = new Float32Array(N), im = new Float32Array(N);
  let next = 0;
  for (let p = -N + hop; p < len; p += hop) {
    for (let i = 0; i < N; i++) { const q = p + i, ok = q >= 0 && q < len; re[i] = ok ? L[q] * win[i] : 0; im[i] = ok ? R[q] * win[i] : 0; }
    fft(re, im, 1);
    for (let k = 1; k < half; k++) {
      if (!range[k]) continue;
      const m = N - k, a = re[k], b = im[k], c = re[m], d = im[m];
      const lr = (a + c) / 2, li = (b - d) / 2, rr = (b + d) / 2, ri = (c - a) / 2;
      const sim = 2 * (lr * rr + li * ri) / (lr * lr + li * li + rr * rr + ri * ri + 1e-12);
      if (sim <= 0) continue;
      const g = range[k] * Math.min(1, sim * 1.6), mr = g * (lr + rr) / 2, mi = g * (li + ri) / 2;
      re[k] -= mr - mi; im[k] -= mi + mr; re[m] -= mr + mi; im[m] -= mr - mi;
    }
    fft(re, im, -1);
    for (let i = 0; i < N; i++) { const q = p + i; if (q >= 0 && q < len) { oL[q] += re[i] * win[i] / N; oR[q] += im[i] * win[i] / N; } }
    if (progress && p / len > next) { progress(Math.max(0, p / len)); next += 0.04; }
  }
  return { L: oL, R: oR, mono };
}
if (typeof WorkerGlobalScope !== 'undefined') onmessage = ({ data }) => {
  const r = separateVocals(data.L, data.R, data.sr, x => postMessage({ id: data.id, progress: x }));
  postMessage({ id: data.id, ...r }, [r.L.buffer, r.R.buffer]);
};
if (typeof module !== 'undefined') module.exports = separateVocals;
