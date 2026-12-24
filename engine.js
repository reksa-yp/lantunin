// Mesin pemutar: ubah nada (key) dan tempo secara terpisah, plus campuran vokal.
// Metode: WSOLA (merentang waktu) lalu resampling. Dipakai di AudioWorklet, atau di main thread sebagai cadangan.
class KaraokeEngine {
  constructor(sr) {
    this.sr = sr; this.H = Math.round(sr * 0.04); this.S = Math.round(sr * 0.014);
    this.fade = new Float32Array(this.H).map((_, i) => 0.5 - 0.5 * Math.cos(Math.PI * (i + 0.5) / this.H));
    this.segL = new Float32Array(this.H); this.segR = new Float32Array(this.H);
    this.tailL = new Float32Array(this.H); this.tailR = new Float32Array(this.H);
    this.ref = new Float32Array(this.H);
    this.key = 0; this.tempo = 1; this.vocal = 1; this.v = 1; this.playing = false; this.len = 0; this.g = 0;
    this.seek(0);
  }
  load(ol, or) { this.ol = ol; this.or = or; this.il = this.ir = null; this.len = ol.length; this.ended = false; this.seek(0); }
  setInstrumental(il, ir) { this.il = il; this.ir = ir; }
  seek(sec) {
    this.pos = Math.max(0, sec * this.sr); this.last = Math.round(this.pos) - this.H; this.idx = this.H; this.adv = 0;
    this.tailL.fill(0); this.tailR.fill(0); this.frac = 0; this.hl = [0, 0, 0, 0]; this.hr = [0, 0, 0, 0]; this.g = 0; this.ended = false;
  }
  time() { return Math.max(0, Math.min(this.len, this.pos - this.adv * (1 - this.idx / this.H))) / this.sr; }
  L(i) { if (i < 0 || i >= this.len) return 0; const o = this.ol[i]; return this.il ? this.il[i] + this.v * (o - this.il[i]) : o; }
  R(i) { if (i < 0 || i >= this.len) return 0; const o = this.or[i]; return this.ir ? this.ir[i] + this.v * (o - this.ir[i]) : o; }
  find(target, natural) {
    if (Math.abs(natural - target) <= this.S) return natural;
    const H = this.H, D = 8, ref = this.ref;
    for (let i = 0; i < H; i += 4) ref[i] = this.L(natural + i) + 0.6 * this.R(natural + i);
    const score = (s, d) => { let c = 0, e = 1e-9; for (let i = 0; i < H; i += d) { const x = this.L(s + i) + 0.6 * this.R(s + i); c += x * ref[i]; e += x * x; } return c / Math.sqrt(e); };
    let best = target, bs = -Infinity;
    for (let s = target - this.S; s <= target + this.S; s += 6) { const c = score(s, D); if (c > bs) { bs = c; best = s; } }
    const mid = best; bs = -Infinity;
    for (let s = mid - 5; s <= mid + 5; s++) { const c = score(s, 4); if (c > bs) { bs = c; best = s; } }
    return best;
  }
  segment() {
    this.v += (this.vocal - this.v) * 0.5; if (Math.abs(this.vocal - this.v) < 0.01) this.v = this.vocal;
    const H = this.H, s = this.find(Math.round(this.pos), this.last + H);
    for (let i = 0; i < H; i++) {
      const w = this.fade[i];
      this.segL[i] = this.tailL[i] * (1 - w) + this.L(s + i) * w; this.segR[i] = this.tailR[i] * (1 - w) + this.R(s + i) * w;
      this.tailL[i] = this.L(s + H + i); this.tailR[i] = this.R(s + H + i);
    }
    this.last = s; this.adv = H * this.tempo / Math.pow(2, this.key / 12); this.pos += this.adv; this.idx = 0;
  }
  cubic(h, f) {
    const [a, b, c, d] = h;
    return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
  }
  render(outL, outR) {
    const n = outL.length, step = Math.pow(2, this.key / 12);
    for (let i = 0; i < n; i++) {
      if (!this.len || (!this.playing && this.g <= 0) || this.ended) { outL[i] = outR[i] = 0; continue; }
      this.g = Math.max(0, Math.min(1, this.g + (this.playing ? 0.002 : -0.002)));
      this.frac += step;
      while (this.frac >= 1) {
        if (this.idx >= this.H) this.segment();
        this.hl.shift(); this.hl.push(this.segL[this.idx]); this.hr.shift(); this.hr.push(this.segR[this.idx]);
        this.idx++; this.frac -= 1;
      }
      outL[i] = this.cubic(this.hl, this.frac) * this.g; outR[i] = this.cubic(this.hr, this.frac) * this.g;
    }
    if (this.len && this.time() * this.sr >= this.len - 1) this.ended = true;
  }
  message(m) {
    if (m.load) this.load(m.load[0], m.load[1]);
    if (m.inst) this.setInstrumental(m.inst[0], m.inst[1]);
    if ('seek' in m) this.seek(m.seek);
    for (const k of ['key', 'tempo', 'vocal', 'playing']) if (k in m) this[k] = m[k];
  }
}
if (typeof registerProcessor === 'function') {
  registerProcessor('karaoke', class extends AudioWorkletProcessor {
    constructor() { super(); this.e = new KaraokeEngine(sampleRate); this.n = 0; this.id = 0; this.port.onmessage = ev => { if (ev.data.load) this.id = ev.data.id; this.e.message(ev.data); }; }
    process(_, [out]) {
      this.e.render(out[0], out[1]);
      if (++this.n % 8 === 0) this.port.postMessage({ id: this.id, t: this.e.time(), ended: this.e.ended });
      return true;
    }
  });
}
if (typeof module !== 'undefined') module.exports = KaraokeEngine;
