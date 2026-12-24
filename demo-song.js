// Lagu contoh: melodi, lirik, dan suara seluruhnya dibuat oleh kode ini.
const DEMO_BPM = 92;
const DEMO_LINES = [
  ['Lam:64:.5 pu_:65:.5 ma:67:1 lam_:64:2 mu:69:.5 lai_:67:.5 me:69:.5 nya:72:.5 la:69:1.5'],
  ['Ka:69:.5 wan_:67:.5 la:65:1 ma_:69:2 da:71:.5 tang_:69:.5 ber:67:.5 sa:69:.5 ma:67:1.5'],
  ['Am:64:.5 bil_:65:.5 mik:67:.5 ro:67:.5 fon_:72:2 su:69:.5 a:71:.5 ra:72:1 mu:69:1.5'],
  ['La:65:.5 gu_:67:.5 in:69:1 dah_:72:2 un:71:.5 tuk:72:.5 mu:74:2.5'],
  ['Nya:72:1 nyi,_:69:1 nya:72:1 nyi_:69:1 ma:71:.5 lam_:71:.5 i:74:1 ni:71:1.5'],
  ['Tak_:67:.5 per:67:.5 lu_:72:1 ma:72:.5 lu,_:67:1.5 tak_:69:.5 per:69:.5 lu_:72:1 ra:71:.5 gu:69:1'],
  ['Na:69:.5 ik:69:.5 kan_:72:1 na:69:.5 da,_:65:1.5 tu:67:.5 run:67:.5 kan_:71:1 na:69:.5 da:67:1'],
  ['Ki:64:.5 ta_:65:.5 ber:67:.5 nya:69:.5 nyi_:67:2 ber:69:.5 sa:71:.5 ma:72:3'],
].map((l, n) => { let b = 8 + n * 8; return l[0].split(' ').map(x => { const [s, m, d] = x.split(':'); const o = { s: s.replace('_', ' '), m: +m, b, d: +d }; b += o.d; return o; }); });

function demoLyrics() { const q = 60 / DEMO_BPM; return DEMO_LINES.map(l => l.map(x => ({ s: x.s, t: x.b * q, e: (x.b + x.d) * q }))); }

function makeDemoSong(sr, stems) {
  const q = 60 / DEMO_BPM, len = Math.round((76 * q + 1.5) * sr), L = new Float32Array(len), R = new Float32Array(len), V = new Float32Array(len);
  const hz = m => 440 * 2 ** ((m - 69) / 12), T = 2 * Math.PI;
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 1073741823.5 - 1;
  const put = (beat, dur, fn) => { const s = Math.round(beat * q * sr), n = Math.round(dur * sr); for (let i = 0; i < n && s + i < len; i++) fn(s + i, i / sr); };
  const C = [48, 52, 55], A = [45, 48, 52], F = [41, 45, 48], G = [43, 47, 50];
  const bars = [C, G, C, A, F, G, C, A, F, G, F, G, C, A, F, G, C, C, C];
  bars.forEach((ch, b) => {
    const at = b * 4, last = b === bars.length - 1, D = last ? 4.2 : 4 * q;
    ch.forEach((m, j) => [[0.997, L, 0.3], [1.004, R, 1.9]].forEach(([det, X, ph]) => {
      const f = hz(m + 12) * det;
      put(at, D, (i, t) => { const env = Math.min(1, t * 6) * Math.min(1, (D - t) * (last ? 0.4 : 6)); X[i] += 0.05 * env * (Math.sin(T * f * t + ph * j) + 0.4 * Math.sin(T * 2 * f * t + ph) + 0.2 * Math.sin(T * 3 * f * t + j)); });
    }));
    if (last) return;
    for (let e = 0; e < 8; e++) {
      const f = hz(ch[[0, 1, 2, 1][e % 4]] + 24), pan = e % 2 ? 0.85 : 0.15;
      put(at + e / 2, 0.6, (i, t) => { const s = 0.16 * Math.exp(-t * 7) * (Math.sin(T * f * t) + 0.35 * Math.sin(T * 2 * f * t)); L[i] += s * (1 - pan); R[i] += s * pan; });
      put(at + e / 2, 0.05, (i, t) => { const s = 0.05 * Math.exp(-t * 90); L[i] += s * rnd(); R[i] += s * rnd(); });
    }
    [0, 1.5, 2].forEach(o => put(at + o, 0.5, (i, t) => { const f = hz(ch[0] - 12 + (ch[0] < 43 ? 12 : 0)), s = 0.24 * Math.min(1, t * 200) * Math.exp(-t * 4) * (Math.sin(T * f * t) + 0.3 * Math.sin(T * 2 * f * t)); L[i] += s; R[i] += s; }));
    [0, 2].forEach(o => put(at + o, 0.25, (i, t) => { const s = 0.4 * Math.exp(-t * 16) * Math.sin(T * (48 * t + 3.2 * (1 - Math.exp(-t * 30)))); L[i] += s; R[i] += s; }));
    [1, 3].forEach(o => put(at + o, 0.18, (i, t) => { const e = 0.13 * Math.exp(-t * 26); L[i] += e * rnd(); R[i] += e * rnd(); }));
  });
  const vowels = { a: [800, 1200, 2800], i: [320, 2300, 3000], u: [350, 800, 2400], e: [500, 1800, 2600], o: [500, 900, 2500] };
  DEMO_LINES.flat().forEach(n => {
    const f0 = hz(n.m - 12), d = n.d * q * 0.96, fm = vowels[(n.s.match(/[aiueo]/) || ['a'])[0]], amps = [];
    for (let h = 1; h * f0 < 5000; h++) { const f = h * f0; amps.push((0.12 / h + fm.reduce((s, c, k) => s + [1, 0.6, 0.25][k] * Math.exp(-(((f - c) / (120 + 60 * k)) ** 2)), 0)) / Math.sqrt(h)); }
    const sc = 0.2 / Math.sqrt(amps.reduce((s, a) => s + a * a, 0));
    put(n.b, d, (i, t) => { const ph = T * (f0 * t - 0.012 * f0 / 34 * Math.min(1, t * 2) * Math.cos(34 * t)), env = Math.min(1, t * 22) * Math.min(1, (d - t) * 18); let s = 0; for (let h = 0; h < amps.length; h++) s += amps[h] * Math.sin(ph * (h + 1)); V[i] += s * sc * env; });
  });
  if (stems) return { L, R, V };
  for (let i = 0; i < len; i++) { L[i] += V[i]; R[i] += V[i]; }
  return { L, R };
}
if (typeof module !== 'undefined') module.exports = { makeDemoSong, demoLyrics };
