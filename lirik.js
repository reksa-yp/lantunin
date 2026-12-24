// Editor lirik dan panel lirik AI. Memakai jembatan window.Lirik dari app.js.
{
const $ = id => document.getElementById(id), L = window.Lirik;
let song = null, worker = null, timer = 0;
const text = l => l.map(w => w.s).join('').trim();
const stamp = t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const box = () => { const s = L.song(), ok = !!s && s.type !== 'yt' && L.pc && innerWidth > 700; $('lirbox').hidden = !ok; if (ok) { $('lirai').hidden = !!worker; $('lired').textContent = s.lines?.length ? 'Edit lirik' : 'Tulis lirik sendiri'; } };
L.onChange = () => { box(); if (song && L.song() !== song) close(); };

function saveSoon() { clearTimeout(timer); const s = song; timer = setTimeout(() => L.save(s), 400); L.redraw(); }
/** Membagi ulang waktu baris ke kata-katanya, sesuai panjang kata. */
function spread(str, t, e) {
  const w = str.trim().split(/\s+/).filter(Boolean), sum = w.reduce((a, x) => a + x.length + 1, 0); let at = t;
  return w.map((x, i) => { const d = (e - t) * (x.length + 1) / sum, o = { s: x + (i < w.length - 1 ? ' ' : ''), t: at, e: at + d }; at += d; return o; });
}
function move(line, d) { const m = Math.max(d, -line[0].t); line.forEach(w => { w.t += m; w.e += m; }); }
function rows() {
  $('edn').textContent = song.lines.length ? '' : 'Belum ada lirik. Putar lagunya, lalu tekan Tambah baris saat baris itu mulai dinyanyikan.';
  $('edl').replaceChildren(...song.lines.map((l, i) => {
    const li = document.createElement('li'); li.innerHTML = '<button class="g" title="Putar dari baris ini"></button><input type="text" aria-label="Teks baris"><button class="n" title="Samakan waktu baris dengan posisi lagu sekarang">Waktu kini</button><button class="d" aria-label="Hapus baris">Hapus</button>';
    const [g, n, d] = li.querySelectorAll('button'), inp = li.querySelector('input'); g.textContent = stamp(l[0].t); inp.value = text(l);
    g.onclick = () => { L.seek(Math.max(0, l[0].t - 0.5)); L.play(); };
    inp.onchange = () => {
      const w = inp.value.trim().split(/\s+/).filter(Boolean); if (!w.length) { inp.value = text(l); return; }
      if (w.length === l.length) w.forEach((x, k) => { l[k].s = x + (k < w.length - 1 ? ' ' : ''); }); else song.lines[i] = l = spread(inp.value, l[0].t, l.at(-1).e);
      saveSoon();
    };
    n.onclick = () => { move(l, L.time() - l[0].t); song.lines.sort((a, b) => a[0].t - b[0].t); rows(); saveSoon(); };
    d.onclick = () => { song.lines.splice(song.lines.indexOf(l), 1); rows(); saveSoon(); };
    return li;
  }));
}
function open(s) { L.closeSearch(); song = s; s.lines ||= []; $('ed').hidden = false; document.body.classList.add('searching'); $('edt').textContent = `Lirik: ${s.title}`; rows(); L.redraw(); }
function close() { if (song) L.save(song); song = null; $('ed').hidden = true; if ($('res').hidden) document.body.classList.remove('searching'); L.redraw(); box(); }
L.closeEditor = () => { if (song) close(); };
$('lired').onclick = () => open(L.song()); $('edx').onclick = close;
$('eda').onclick = () => { const t = L.time(), l = spread('Tulis lirik di sini', t, t + 3); song.lines.push(l); song.lines.sort((a, b) => a[0].t - b[0].t); rows(); saveSoon(); const i = $('edl').children[song.lines.indexOf(l)].querySelector('input'); i.focus(); i.select(); };
const shift = d => () => { song.lines.forEach(l => move(l, d)); rows(); saveSoon(); };
$('edm').onclick = shift(-0.5); $('edp').onclick = shift(0.5);
$('eds').onclick = () => {
  const out = song.lines.map(l => `[${stamp(l[0].t)}]` + l.map(w => `<${stamp(w.t)}>${w.s}`).join('') + `<${stamp(l.at(-1).e)}>`).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([out + '\n'], { type: 'text/plain' })); a.download = song.title.replace(/[\\/:*?"<>|]/g, '_') + '.lrc'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

// ---------- Lirik AI ----------
const say = (s, v) => { $('aip').textContent = s; $('aib').hidden = v === undefined; if (v !== undefined) $('aib').value = v; };
const stop = () => { worker?.terminate(); worker = null; $('aiprog').hidden = true; box(); };
$('lirai').onclick = () => $('ai').showModal(); $('ain').onclick = () => $('ai').close(); $('aic').onclick = () => { stop(); L.note('Pembuatan lirik dibatalkan.'); };
$('aiy').onclick = async () => {
  $('ai').close(); const s = L.song(); if (!s) return;
  if (s.lines?.length && !s.ai) { s.ai = 1; L.note('Lagu ini sudah punya lirik. Tekan Buat lirik otomatis sekali lagi kalau mau menggantinya.'); return; }
  worker = new Worker('lirik-ai.js', { type: 'module' }); const w = worker; box(); $('aiprog').hidden = false; say('Menyiapkan suara vokal…');
  try {
    const audio = await L.vocal(s); if (worker !== w) return;
    const t0 = Date.now();
    w.onmessage = ({ data: d }) => {
      if (worker !== w) return;
      if (d.step === 'siap') say('Menyiapkan AI…');
      else if (d.step === 'unduh') say(`Mengunduh model AI, sekali saja: ${Math.round(d.done / 1e6)} dari ${Math.round(d.total / 1e6)} MB`, d.total ? d.done / d.total : 0);
      else if (d.step === 'dengar') say(`Mendengarkan lagu: bagian ${d.done + 1} dari ${d.total}`, d.done / d.total);
      else if (d.step === 'gagal') { console.warn('Lirik AI:', d.why); stop(); L.note(/fetch|network|import/i.test(d.why) ? 'Model AI tidak bisa diunduh. Periksa koneksi internet, lalu coba lagi.' : 'Lirik gagal dibuat. Komputer ini mungkin kekurangan memori. Coba pilihan Cepat.'); }
      else if (d.step === 'selesai') {
        stop(); if (!d.lines.length) return L.note('AI tidak menemukan kata yang jelas di lagu ini.');
        s.lines = d.lines; s.ai = 1; L.save(s); L.note(`Lirik "${s.title}" selesai dalam ${Math.max(1, Math.round((Date.now() - t0) / 60000))} menit. Periksa dan betulkan kata yang salah.`); if (L.song() === s) open(s);
      }
    };
    w.onerror = () => { if (worker === w) { stop(); L.note('Lirik AI tidak bisa dijalankan di browser ini. Coba Chrome atau Edge terbaru.'); } };
    w.postMessage({ audio, size: document.querySelector('[name=aisize]:checked').value, lang: $('ailang').value }, [audio.buffer]);
  } catch (e) { console.warn(e); if (worker === w) { stop(); L.note('Suara lagu ini tidak bisa disiapkan. Putar lagunya sekali, lalu coba lagi.'); } }
};
addEventListener('resize', box); box();
}
