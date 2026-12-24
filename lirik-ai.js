// Membuat lirik dari suara vokal dengan Whisper. Berjalan di Web Worker, seluruhnya di komputer pengguna.
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
const RATE = 16000;
const MODELS = { base: 'onnx-community/whisper-base_timestamped', small: 'onnx-community/whisper-small_timestamped' };
let pipe, loaded = '';

async function load(size) {
  const { pipeline, env } = await import(LIB); env.allowLocalModels = false;
  let gpu = null; try { gpu = await navigator.gpu?.requestAdapter(); } catch {}
  const files = {}, progress_callback = p => {
    if (p.status !== 'progress' || !p.file) return; files[p.file] = [p.loaded || 0, p.total || 0];
    const v = Object.values(files); postMessage({ step: 'unduh', done: v.reduce((a, x) => a + x[0], 0), total: v.reduce((a, x) => a + x[1], 0) });
  };
  const start = (device, dtype) => pipeline('automatic-speech-recognition', MODELS[size], { device, dtype, progress_callback });
  if (gpu) try { pipe = await start('webgpu', { encoder_model: gpu.features.has('shader-f16') && size === 'small' ? 'fp16' : 'fp32', decoder_model_merged: 'q4' }); loaded = size + '/webgpu'; return; } catch (e) { console.warn('WebGPU gagal, memakai CPU:', e); }
  pipe = await start('wasm', 'q8'); loaded = size + '/wasm';
}

/** Memotong lagu jadi bagian 20-28 detik pada titik paling sunyi. Bagian tanpa vokal dilewati, karena Whisper suka mengarang di sana. */
export function cut(audio) {
  const f = RATE / 50, n = Math.floor(audio.length / f), e = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = i * f; j < (i + 1) * f; j++) s += audio[j] * audio[j]; e[i] = Math.sqrt(s / f); }
  const loud = [...e].sort((a, b) => a - b)[Math.floor(n * 0.95)] || 0, th = Math.max(loud * 0.12, 1e-4), out = [];
  for (let a = 0; a < n;) {
    let b = Math.min(n, a + 1400);
    if (b < n) { let best = Infinity, at = b; for (let i = a + 1000; i < b - 5; i++) { let s = 0; for (let k = -5; k < 5; k++) s += e[i + k]; if (s < best) { best = s; at = i; } } b = at; }
    let first = -1, last = -1, act = 0; for (let i = a; i < b; i++) if (e[i] > th) { if (first < 0) first = i; last = i; act++; }
    if (act > 25) out.push([Math.max(a, first - 15) * f, Math.min(b, last + 25) * f]);
    a = b;
  }
  return out;
}

/** Menyusun kata bertanda waktu menjadi baris lirik. */
export function toLines(words) {
  const lines = []; let cur = [], prev = 0, same = 0, lastWord = '';
  const flush = () => { if (cur.length) lines.push(cur); cur = []; };
  for (const w of words) {
    const s = w.text.replace(/\s+/g, ' ').trim(); if (!s || /^[[(♪*]|[♪]/.test(s)) continue;
    const low = s.toLowerCase(); same = low === lastWord ? same + 1 : 0; lastWord = low; if (same > 5) continue;
    const t = Math.max(prev, w.t), e = Math.max(t + 0.08, w.e ?? t + 0.4), len = cur.reduce((a, x) => a + x.s.length, 0);
    if (cur.length && (t - prev > 0.7 || len + s.length > 34 || (len > 14 && /[.,!?]\s*$/.test(cur.at(-1).s)))) flush();
    cur.push({ s: s + ' ', t, e }); prev = e;
  }
  flush();
  const junk = /terima kasih (telah|sudah) menonton|jangan lupa (like|subscribe)|subtitle|subscribe/i;
  return lines.filter(l => !junk.test(l.map(x => x.s).join(''))).map(l => { l[0].s = l[0].s[0].toUpperCase() + l[0].s.slice(1); l.at(-1).s = l.at(-1).s.trimEnd(); return l; });
}

if (typeof WorkerGlobalScope !== 'undefined') onmessage = async ({ data }) => {
  try {
    if (!loaded.startsWith(data.size + '/')) { postMessage({ step: 'siap' }); await pipe?.dispose?.(); pipe = null; await load(data.size); }
    const parts = cut(data.audio), words = [], run = async a => pipe(a, { return_timestamps: 'word', task: 'transcribe', ...(data.lang ? { language: data.lang } : {}) });
    for (let i = 0; i < parts.length; i++) {
      postMessage({ step: 'dengar', done: i, total: parts.length });
      const [a, b] = parts[i]; let r;
      try { r = await run(data.audio.slice(a, b)); }
      catch (err) { if (!loaded.endsWith('/webgpu')) throw err; console.warn('WebGPU gagal saat mendengar, pindah ke CPU:', err); const { pipeline } = await import(LIB); postMessage({ step: 'siap' }); pipe = await pipeline('automatic-speech-recognition', MODELS[data.size], { device: 'wasm', dtype: 'q8' }); loaded = data.size + '/wasm'; r = await run(data.audio.slice(a, b)); }
      for (const c of r.chunks || []) words.push({ text: c.text, t: a / RATE + (c.timestamp[0] ?? 0), e: c.timestamp[1] == null ? null : a / RATE + c.timestamp[1] });
    }
    postMessage({ step: 'selesai', lines: toLines(words) });
  } catch (err) { postMessage({ step: 'gagal', why: String(err?.message || err) }); }
};
