{
const $ = id => document.getElementById(id);
// Fitur penuh (YouTube, mikrofon) aktif di GitHub Pages, hosting sendiri, dan localhost. Tidak aktif di pratinjau Claude.
const PC = window.self === window.top && /^https?:$/.test(location.protocol) && !/claude|anthropic/.test(location.hostname);
const I = { play: 'M6 4l14 8-14 8z', pause: 'M6 4h4v16H6zM14 4h4v16h-4z', up: 'M12 5l8 9h-5v6H9v-6H4z', prev: 'M5 4h3v16H5zM20 4v16L9 12z', next: 'M16 4h3v16h-3zM4 4l11 8-11 8z', add: 'M10.5 4h3v6.500H20v3h-6.500V20h-3v-6.500H4v-3h6.500z', ok: 'M4 12.500l2-2 4 4 8-8.500 2 2L10 18.500z', vol: 'M3 9v6h4l6 5V4L7 9zM16 8q4 4 0 8v-2.5q1.5-1.5 0-3z', sound: 'M4 6h9v3H4zM17 6h3v3h-3zM13 4h3v7h-3zM4 15h3v3H4zM11 15h9v3h-9zM7 13h3v7H7z', list: 'M3 5h18v3H3zM3 11h18v3H3zM3 17h11v3H3z', full: 'M3 3h7v3H6v4H3zM14 3h7v7h-3V6h-4zM3 14h3v4h4v3H3zM18 14h3v7h-7v-3h4z', exit: 'M8 3h2v7H3V7h5zM14 3h3v4h4v3h-7zM3 14h7v7H7v-4H3zM14 14h7v3h-4v4h-3z', x: 'M6 4l6 6 6-6 2 2-6 6 6 6-2 2-6-6-6 6-2-2 6-6-6-6z' };
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;
const cover = s => {
  const c = document.createElement('span'); c.className = 'cv';
  if (s.type === 'yt') c.style.backgroundImage = `url(https://i.ytimg.com/vi/${s.vid}/mqdefault.jpg)`; else c.innerHTML = '<svg viewBox="100 70 360 360" aria-hidden="true"><path d="M144 112v204q0 72 60 72c62 0 52-84 108-84s50 84 96 62" fill="none" stroke="#fff" stroke-width="58" stroke-linecap="round"/><circle cx="330" cy="172" r="46" fill="#ffcf33"/></svg>';
  return c;
};
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const queue = []; let cur = null, uid = 0, key = 0, playing = false, t = 0, wall = 0, loadNo = 0, dragging = false, lastVocal = 100;
const note = s => { $('note').textContent = s; };

// ---------- Audio ----------
let ctx, gain, node, engine, useWorklet = false, ready;
function audio() {
  return ready ||= (async () => {
    ctx = new (window.AudioContext || webkitAudioContext)(); gain = ctx.createGain(); gain.gain.value = $('vol').value / 100; gain.connect(ctx.destination);
    try {
      await ctx.audioWorklet.addModule('engine.js');
      node = new AudioWorkletNode(ctx, 'karaoke', { numberOfInputs: 0, outputChannelCount: [2] });
      node.port.onmessage = e => { if (e.data.id === loadNo) tick(e.data.t, e.data.ended); }; useWorklet = true;
    } catch {
      engine = new KaraokeEngine(ctx.sampleRate); node = ctx.createScriptProcessor(2048, 0, 2);
      node.onaudioprocess = e => { engine.render(e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1)); tick(engine.time(), engine.ended); };
    }
    node.connect(gain);
  })();
}
const send = m => { if (useWorklet) node.port.postMessage(m); else engine?.message(m); };
function tick(time, ended) { if (!cur || cur.type === 'yt') return; t = time; wall = performance.now(); if (ended && playing) { playing = false; advance(); } }

// ---------- Hapus vokal ----------
const jobs = {}; let worker;
try { worker = new Worker('separate.js'); worker.onmessage = ({ data }) => { const j = jobs[data.id]; if (!j) return; 'progress' in data ? j.progress(data.progress) : (delete jobs[data.id], j.done(data)); };
  worker.onerror = () => { worker = null; for (const k in jobs) { jobs[k].retry(); delete jobs[k]; } }; } catch {}
function separate(L, R, sr, id, progress) {
  return new Promise(done => {
    const local = () => setTimeout(() => done(separateVocals(L, R, sr)), 30);
    if (!worker) return local();
    jobs[id] = { progress, done, retry: local }; worker.postMessage({ id, L, R, sr });
  });
}

// ---------- Memuat lagu ----------
let busy = false, chosen = false;
function select(s, autoplay) { busy = !!autoplay; if (autoplay) chosen = true; const p = loadSong(s, autoplay), no = loadNo; return p.finally(() => { if (no === loadNo) { busy = false; native(); } }); }
async function loadSong(s, autoplay) {
  const no = ++loadNo; stopYT(); playing = false; send({ playing: false }); cur = s; document.body.classList.toggle('yt', s.type === 'yt'); document.body.classList.toggle('ytidle', !autoplay); t = 0; wall = performance.now(); setKey(0); const T = $('tmp'), yv = s.type === 'yt'; T.min = yv ? 50 : 70; T.max = yv ? 150 : 130; T.step = yv ? 25 : 5; T.value = 100; tempo();
  $('vid').hidden = true; $('vid').pause(); $('ytbox').hidden = true; $('stage').classList.toggle('media', s.type === 'yt' || !!s.video); $('info').hidden = s.type === 'yt' || !!s.video;
  $('title').textContent = s.title; $('sub').textContent = s.artist || ''; lineNo = -2; locks(); draw(); list();
  if (s.type === 'yt') { note('Mau nada lain atau tanpa vokal? Buka Atur suara.'); return playYT(s, no, autoplay); }
  if (!autoplay && !s.L) return note('Tekan Putar untuk mulai.');
  try {
    await audio(); ctx.resume();
    if (!s.L) {
      note('Membuka lagu…'); await new Promise(r => setTimeout(r, 30));
      { const b = await ctx.decodeAudioData(await s.file.arrayBuffer()); s.L = b.getChannelData(0).slice(); s.R = (b.numberOfChannels > 1 ? b.getChannelData(1) : s.L).slice(); }
      s.dur = s.L.length / ctx.sampleRate;
    }
  } catch { if (no === loadNo) { note(`File "${s.title}" tidak bisa dibuka. Coba format MP3, WAV, atau MP4.`); cur = s; } return; }
  if (no !== loadNo) return;
  if (!s.lines?.length) { s.lines = saved(s); lineNo = -2; }
  send({ load: [s.L, s.R], id: no, key, tempo: $('tmp').value / 100, vocal: $('voc').value / 100 });
  if (s.video) { $('vid').src = s.url; $('vid').hidden = false; }
  if (!s.iL && !s.mono) {
    note('Menghapus vokal…');
    const r = await separate(s.L, s.R, ctx.sampleRate, ++uid, p => { if (no === loadNo) note(`Menghapus vokal… ${Math.round(p * 100)}%`); });
    if (r.mono) s.mono = true; else { s.iL = r.L; s.iR = r.R; }
    if (no !== loadNo) { return; }
  }
  if (s.iL) { send({ inst: [s.iL, s.iR] }); note('Vokal sudah dipisahkan. Geser Vokal penyanyi kalau mau dibantu suara aslinya.'); }
  else note('Rekaman ini mono, jadi vokalnya tidak bisa dipisahkan.');
  // Hanya simpan data audio untuk lagu yang sedang diputar supaya memori tidak penuh.
  queue.forEach(x => { if (x !== s) { x.L = x.R = x.iL = x.iR = null; } });
  locks(); if (autoplay) setPlay(true);
}
function setPlay(on) {
  if (!cur) return;
  if (cur.type === 'yt') { if (yt?.playVideo) on ? yt.playVideo() : yt.pauseVideo(); return; }
  if (!cur.L) { if (on) select(cur, true); return; }
  playing = on; ctx.resume(); send({ playing: on }); wall = performance.now();
  if (cur.video) on ? $('vid').play().catch(() => {}) : $('vid').pause(); draw();
}
function seekTo(s) {
  s = Math.max(0, s); t = s; wall = performance.now(); lineNo = -2;
  if (cur?.type === 'yt') yt?.seekTo?.(s, true); else { send({ seek: s }); if (cur?.video) $('vid').currentTime = s; }
  native();
}
function advance() { const i = queue.indexOf(cur), n = queue.slice(i + 1).find(x => x.type !== 'yt' || !(APK && document.hidden)); if (n) select(n, true); else { seekTo(0); setPlay(false); note('Antrean habis. Tambahkan lagu lagi.'); draw(); } }

// ---------- YouTube (pemutar resmi, hanya versi PC) ----------
let yt, ytReady;
const ytId = u => (u.match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})/) || u.match(/^([\w-]{11})$/) || [])[1];
function loadYT() {
  return ytReady ||= new Promise((ok, no) => {
    window.onYouTubeIframeAPIReady = ok; const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { ytReady = null; no(); }; document.head.append(s);
  });
}
function stopYT() { try { yt?.destroy(); } catch {} yt = null; $('ytbox').innerHTML = ''; }
const ytButtons = () => { try { return localStorage.lantuninYtc !== '0'; } catch { return true; } };
async function playYT(s, no, autoplay, at = 0) {
  $('ytbox').hidden = false;
  try { await loadYT(); } catch { return note('YouTube tidak bisa dihubungi. Periksa koneksi internet.'); }
  if (no !== loadNo) return;
  const d = document.createElement('div'); $('ytbox').append(d);
  yt = new YT.Player(d, { width: '100%', height: '100%', videoId: s.vid, playerVars: { autoplay: autoplay ? 1 : 0, rel: 0, playsinline: 1, controls: ytButtons() ? 1 : 0, fs: 0, ...(at ? { start: Math.floor(at) } : {}), iv_load_policy: 3, origin: location.origin }, events: {
    onReady: e => { if (no !== loadNo) return; e.target.setVolume(+$('vol').value); },
    onStateChange: e => { if (no !== loadNo) return; playing = e.data === 1; document.body.classList.toggle('ytidle', [0, 2, 5].includes(e.data)); s.dur = yt.getDuration() || 0; if (e.data === 0) advance(); draw(); },
    onPlaybackRateChange: e => { if (no !== loadNo) return; $('tmp').value = e.data * 100; $('tmpv').textContent = Math.round(e.data * 100) + '%'; },
    onError: () => { if (no === loadNo) note('Video ini tidak bisa diputar di luar YouTube. Coba versi karaoke dari kanal lain.'); } } });
}
$('find').hidden = !PC; $('ytmsg').hidden = PC;
if (!PC) $('ytmsg').textContent = 'YouTube dan mikrofon aktif di versi GitHub Pages atau PC. Di halaman ini keduanya diblokir oleh browser.';
$('term').oninput = () => { $('go').textContent = ytId($('term').value.trim()) ? 'Tambah' : 'Cari'; };
function addYT(id, title, artist, now) {
  const s = { id: ++uid, type: 'yt', vid: id, title: title || 'Video YouTube', artist: artist || 'YouTube' }; queue.push(s); list(); save(); draw();
  if (now || !playing) { select(s, true); } else note(`"${s.title}" masuk antrean.`);
  return s;
}
// Kunci bersama dari config.js didahulukan; kalau kosong, pakai kunci yang disimpan di browser ini.
const shared = (window.LANTUNIN_YT_KEY || '').trim();
const apiKey = () => { if (shared) return shared; try { return localStorage.lantuninKey || ''; } catch { return ''; } };
$('rk').hidden = !!shared;
const plain = h => new DOMParser().parseFromString(h, 'text/html').body.textContent;
const found = new Map(); let findNo = 0, lastQ = '';
function show(open) { if (open) window.Lirik?.closeEditor?.(); $('res').hidden = !open; document.body.classList.toggle('searching', open); if (open) document.querySelector('.pane').scrollTop = 0; }
// Tombol kembali di HP menutup hasil pencarian.
function panel(open) { if (open && document.fullscreenElement) document.exitFullscreen(); const was = !$('res').hidden; show(open); try { if (open && !was) history.pushState({ res: 1 }, ''); else if (!open && was && history.state?.res) history.back(); } catch {} }
addEventListener('popstate', () => { findNo++; show(false); });
function setup(msg) { panel(true); findNo++; $('rt').textContent = 'Aktifkan pencarian YouTube'; $('rs').textContent = msg || ''; $('hits').replaceChildren(); $('attr').hidden = true; $('setup').hidden = false; $('org').textContent = location.origin + '/*'; $('out').hidden = !lastQ; }
// Pencarian selalu untuk versi karaoke: kata "karaoke" ditambahkan, lalu judul yang bukan karaoke disaring.
const isKaraoke = t => /karaoke|karoke|instrumental|minus one|tanpa vo[ck]al|no vocal|backing track/i.test(t);
async function search(q) {
  lastQ = q; if (!/karaoke/i.test(q)) q += ' karaoke'; if (!apiKey()) return setup();
  const no = ++findNo; panel(true); $('setup').hidden = true; $('attr').hidden = false; $('rt').textContent = `Hasil untuk "${q}"`; $('rs').textContent = 'Mencari…'; $('hits').replaceChildren();
  let items = found.get(q);
  if (!items) {
    try {
      const r = await fetch('https://www.googleapis.com/youtube/v3/search?' + new URLSearchParams({ part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: 25, regionCode: 'ID', q, key: apiKey() })), j = await r.json();
      if (no !== findNo) return;
      if (!r.ok) {
        const why = JSON.stringify(j.error || {});
        if (/quota|rateLimit/i.test(why)) { $('rs').textContent = 'Jatah pencarian YouTube hari ini sudah habis. Anda masih bisa menempel link video di kotak pencarian.'; return; }
        if (shared) { console.warn('YouTube API:', j.error?.message); $('rs').textContent = 'Pencarian YouTube sedang bermasalah. Anda masih bisa menempel link video di kotak pencarian.'; return; }
        return setup(/referer|referrer/i.test(why) ? 'Kunci ini belum mengizinkan alamat aplikasi. Tambahkan alamat di langkah 3.' : /not been used|disabled|accessNotConfigured/i.test(why) ? 'YouTube Data API v3 belum diaktifkan untuk kunci ini. Lihat langkah 1.' : 'Kunci API ditolak oleh Google. Periksa lagi kuncinya.');
      }
      items = (j.items || []).filter(x => x.id?.videoId).map(x => ({ id: x.id.videoId, title: plain(x.snippet.title), ch: plain(x.snippet.channelTitle) })).filter(x => isKaraoke(x.title)); found.set(q, items);
    } catch { if (no === findNo) $('rs').textContent = 'YouTube tidak bisa dihubungi. Periksa koneksi internet.'; return; }
  }
  $('rs').textContent = items.length ? '' : 'Versi karaokenya tidak ditemukan. Coba tambah nama penyanyi, atau pakai file lagu sendiri.';
  $('hits').replaceChildren(...items.map(x => {
    const li = document.createElement('li'); li.innerHTML = '<img alt="" loading="lazy"><div><b></b><span></span></div><button class="hot p" aria-label="Putar">' + icon('play') + '<span>Putar</span></button><button class="q" aria-label="Masukkan antrean">' + icon('add') + '<span>Antre</span></button>';
    li.querySelector('img').src = `https://i.ytimg.com/vi/${encodeURIComponent(x.id)}/mqdefault.jpg`; li.querySelector('b').textContent = x.title; li.querySelector('div span').textContent = x.ch;
    li.onclick = e => { if (!e.target.closest('.q')) li.querySelector('.p').onclick(); }; li.tabIndex = 0; li.setAttribute('role', 'button'); li.setAttribute('aria-label', `Putar ${x.title}`); li.onkeydown = e => { if (e.key === 'Enter' && e.target === li) li.querySelector('.p').onclick(); };
    li.querySelector('.p').onclick = () => { panel(false); addYT(x.id, x.title, 'YouTube, ' + x.ch, true); };
    li.querySelector('.q').onclick = e => { e.stopPropagation(); const b = e.currentTarget; addYT(x.id, x.title, 'YouTube, ' + x.ch); b.innerHTML = icon('ok') + '<span>Masuk antrean</span>'; b.setAttribute('aria-label', 'Sudah masuk antrean'); b.disabled = true; };
    return li;
  }));
}
const songName = t => t.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\b(official|music|lyrics?|video|audio|mv|hd|4k|karaoke|version|versi|tanpa vokal|nada (pria|wanita|cowok|cewek)|lower key|original key|lirik)\b/gi, ' ').replace(/[|•]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s–-]+|[\s–-]+$/g, '');
$('ytc').setAttribute('aria-pressed', ytButtons());
$('ytc').onclick = () => { try { localStorage.lantuninYtc = ytButtons() ? '0' : '1'; } catch {} $('ytc').setAttribute('aria-pressed', ytButtons()); if (cur?.type === 'yt') { const at = t, on = playing; stopYT(); playYT(cur, loadNo, on, at); draw(); } };
document.querySelectorAll('#ytalt button[data-v]').forEach(b => b.onclick = () => { if (!cur) return; const q = `${songName(cur.title) || cur.title} ${b.dataset.v}`; $('term').value = q; search(q); });
$('rx').onclick = () => { findNo++; panel(false); }; $('rk').onclick = () => setup();
$('keyf').onsubmit = e => { e.preventDefault(); const k = $('apikey').value.trim(); $('apikey').value = ''; try { k ? localStorage.lantuninKey = k : delete localStorage.lantuninKey; } catch { return note('Browser ini tidak mengizinkan penyimpanan kunci.'); } if (!k) return setup('Kunci dihapus.'); if (lastQ) search(lastQ); else { panel(false); note('Kunci tersimpan. Sekarang ketik judul lagu lalu klik Cari.'); } };
$('out').onclick = () => { window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent(lastQ), '_blank'); note('Salin link videonya, lalu tempel di kotak pencarian.'); };
$('find').onsubmit = async e => {
  e.preventDefault(); const q = $('term').value.trim(), id = ytId(q); if (!q) return;
  $('term').blur();
  if (!id) return search(q);
  $('term').value = ''; $('go').textContent = 'Cari'; panel(false); const s = addYT(id);
  try { const j = await (await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id))).json(); s.title = j.title; s.artist = 'YouTube, ' + j.author_name; list(); save(); if (cur === s) { $('title').textContent = s.title; draw(); } } catch {}
};
const save = () => { try { localStorage.karaokeYT = JSON.stringify(queue.filter(s => s.type === 'yt').map(({ vid, title, artist }) => ({ vid, title, artist }))); } catch {} };

// ---------- Mikrofon (versi PC) ----------
let mic; $('micbox').hidden = !PC;
$('mic').onclick = async () => {
  if (mic) { mic.stream.getTracks().forEach(x => x.stop()); mic.out.disconnect(); mic.delay.disconnect(); mic = null; $('mic').textContent = 'Nyalakan mik'; $('micv').textContent = 'Mati'; return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); await audio(); ctx.resume();
    const src = ctx.createMediaStreamSource(stream), out = ctx.createGain(), delay = ctx.createDelay(1), wet = ctx.createGain(); delay.delayTime.value = 0.19;
    src.connect(out); out.connect(ctx.destination); out.connect(delay); delay.connect(wet); wet.connect(delay); wet.connect(ctx.destination);
    mic = { stream, out, delay, wet }; micSet(); $('mic').textContent = 'Matikan mik';
  } catch { note('Mikrofon tidak bisa dipakai. Izinkan akses mikrofon di browser.'); }
};
function micSet() { if (!mic) return; mic.out.gain.value = $('micg').value / 100; mic.wet.gain.value = $('echo').value / 100; $('micv').textContent = $('micg').value + '%'; }
$('micg').oninput = $('echo').oninput = micSet;

// ---------- Kontrol ----------
$('bars').innerHTML = Array.from({ length: 13 }, (_, i) => `<i class="${i === 6 ? 'z' : ''}"></i>`).join('');
function setKey(k) { key = Math.max(-6, Math.min(6, k)); $('keyv').textContent = key > 0 ? '+' + key : key < 0 ? '−' + -key : 'Asli'; [...$('bars').children].forEach((b, i) => b.classList.toggle('on', i === key + 6)); send({ key }); locks(); }
function tempo() { $('tmpv').textContent = $('tmp').value + '%'; const r = $('tmp').value / 100; send({ tempo: r }); native(); $('vid').playbackRate = r; if (cur?.type === 'yt') yt?.setPlaybackRate?.(r); }
function vocal() { const v = +$('voc').value; if (v) lastVocal = v; $('vocv').textContent = cur?.type === 'yt' ? 'File PC saja' : cur?.mono ? 'Rekaman mono' : v ? v + '%' : 'Dihapus'; $('voct').textContent = v ? 'Hapus vokal' : 'Vokal asli'; send({ vocal: v / 100 }); }
function locks() {
  const y = cur?.type === 'yt', nv = y || cur?.mono; $('kd').disabled = y || key <= -6; $('ku').disabled = y || key >= 6; $('keybox').hidden = $('vocbox').hidden = y; $('ytalt').hidden = !y; $('voc').disabled = $('voct').disabled = !!nv;
  if (y) $('vocv').textContent = 'File PC saja'; else vocal();
}
$('next').innerHTML = icon('next'); $('full').innerHTML = icon('full'); $('fss').innerHTML = icon('sound'); $('fsq').innerHTML = icon('list');
$('ku').onclick = () => setKey(key + 1); $('kd').onclick = () => setKey(key - 1);
$('tmp').oninput = tempo; $('voc').oninput = vocal; $('voct').onclick = () => { $('voc').value = +$('voc').value ? 0 : 100; vocal(); };
$('vol').oninput = () => { const v = +$('vol').value; $('volv').textContent = v + '%'; if (gain) gain.gain.value = v / 100; yt?.setVolume?.(v); };
$('play').onclick = () => setPlay(!playing); $('next').onclick = advance;
const app = document.querySelector('.app');
$('full').onclick = () => {
  if (document.fullscreenElement) return document.exitFullscreen();
  panel(false); window.Lirik?.closeEditor?.();
  // Di HP langsung landscape. Aplikasi Android mengatur putarannya sendiri.
  app.requestFullscreen?.().then(() => { if (matchMedia('(pointer:coarse)').matches) screen.orientation?.lock?.('landscape').catch(() => {}); }).catch(() => note('Layar penuh tidak diizinkan di sini.'));
};
// ---------- Gestur ----------
const seekBy = d => { if (cur) seekTo(Math.min(Math.max(0, (cur.dur || 1e9) - 1), t + d)); };
let gestT = 0, shown = false;
const bubble = s => { if (cur?.type === 'yt') return; clearTimeout(gestT); $('gest').textContent = s; $('gest').hidden = false; gestT = setTimeout(() => { $('gest').hidden = true; }, 700); };
/** Geser mendatar = pindah posisi, ketuk 2x kiri/kanan = 10 detik. Ketukan berikutnya menambah 10 detik lagi. */
function gestures(el, allow, tap) {
  let g = null, last = 0, lastX = 0, chain = false, timer = 0;
  const skip = d => { seekBy(d); bubble(`${d > 0 ? '+' : '−'}10 detik`); };
  el.addEventListener('pointerdown', e => { if (!e.isPrimary || e.button || !cur || !allow() || e.target.closest('button,input,a,label')) return; shown = $('stage').classList.contains('show'); g = { x: e.clientX, y: e.clientY, t0: t, on: false }; });
  el.addEventListener('pointermove', e => {
    if (!g || !e.isPrimary) return; const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.on) { if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { g = null; return; } if (Math.abs(dx) < 14) return; g.on = true; dragging = true; try { el.setPointerCapture(e.pointerId); } catch {} }
    g.to = Math.min(cur?.dur || 0, Math.max(0, g.t0 + dx * 0.25)); $('now').textContent = mmss(g.to); $('seek').value = cur?.dur ? g.to / cur.dur * 1000 : 0; bubble(`${mmss(g.to)}  (${g.to >= g.t0 ? '+' : '−'}${Math.round(Math.abs(g.to - g.t0))} dtk)`);
  });
  const end = ok => e => {
    if (!g || !e.isPrimary) return; const s = g; g = null;
    if (s.on) { dragging = false; if (ok && cur) seekTo(s.to); return; }
    if (!ok) return; const now = performance.now(), r = el.getBoundingClientRect(), p = (e.clientX - r.left) / r.width, d = p < 0.4 ? -10 : p > 0.6 ? 10 : 0, near = now - last < 320 && Math.abs(e.clientX - lastX) < 90;
    clearTimeout(timer); chain = near ? true : chain && now - last < 700; last = now; lastX = e.clientX;
    if (chain && d) skip(d); else if (tap) timer = setTimeout(() => tap(e), d ? 330 : 0);
  };
  el.addEventListener('pointerup', end(true)); el.addEventListener('pointercancel', end(false));
}
gestures($('stage'), () => cur.type !== 'yt', e => { if (e.pointerType === 'mouse') { setPlay(!playing); wake(); } else if (!shown || !playing) wake(); else $('stage').classList.remove('show'); });
$('b10').onclick = () => seekBy(-10); $('f10').onclick = () => seekBy(10);
// Satu panel terlihat sekaligus: antrean atau atur suara. Di layar penuh, panel dibuka dari tombolnya.
const inFull = () => !!document.fullscreenElement;
function tab(k) { document.body.dataset.tab = k; $('tq').setAttribute('aria-pressed', k === 'queue'); $('ts').setAttribute('aria-pressed', k === 'sound'); document.querySelector('.pane').scrollTop = 0; }
function side(k) {
  const open = k && !(document.body.classList.contains('fs-side') && document.body.dataset.tab === k); document.body.classList.toggle('fs-side', !!open); if (open) tab(k);
  $('fss').setAttribute('aria-pressed', !!open && k === 'sound'); $('fsq').setAttribute('aria-pressed', !!open && k === 'queue');
}
$('tq').onclick = () => tab('queue'); $('ts').onclick = () => tab('sound'); $('fss').onclick = () => side('sound'); $('fsq').onclick = () => side('queue');
// Tombol Lantunin tampil di dalam panggung untuk file sendiri. Di atas pemutar YouTube tidak boleh ada apa pun, jadi di sana yang dipakai tombol YouTube.
function place() {
  const c = $('ctrl'), yv = cur?.type === 'yt', own = !!cur && !yv, tools = $('tools');
  c.hidden = !cur || (yv && ytButtons()); const home = yv ? $('under') : $('stage'); if (c.parentElement !== home) home === $('stage') ? home.insertBefore(c, $('gest')) : home.append(c);
  $('under').hidden = !yv || c.hidden;
  const spot = !inFull() ? $('bar') : own ? c.querySelector('.line') : $('rail'); if (tools.parentElement !== spot) spot.append(tools);
  $('stage').classList.toggle('empty', !cur); if (own && !playing) wake();
}
let wakeT = 0;
function wake() { if (!cur || cur.type === 'yt') return; $('stage').classList.add('show'); clearTimeout(wakeT); wakeT = setTimeout(() => { if (playing && !dragging && !$('ctrl').contains(document.activeElement?.matches(':focus-visible') ? document.activeElement : null)) $('stage').classList.remove('show'); else if (playing) wake(); }, 3000); }
$('stage').addEventListener('pointermove', e => { if (e.pointerType === 'mouse') wake(); }); $('ctrl').addEventListener('click', wake); $('ctrl').addEventListener('focusin', wake); $('ctrl').addEventListener('input', wake);
document.addEventListener('fullscreenchange', () => { const on = inFull(); if (!on) side(''); $('full').innerHTML = icon(on ? 'exit' : 'full'); for (const a of ['aria-label', 'title']) $('full').setAttribute(a, on ? 'Keluar dari layar penuh' : 'Layar penuh'); place(); });
$('seek').oninput = () => { dragging = true; $('now').textContent = mmss($('seek').value / 1000 * (cur?.dur || 0)); };
$('seek').onchange = () => { dragging = false; seekTo($('seek').value / 1000 * (cur?.dur || 0)); };
addEventListener('keydown', e => {
  if (e.target.matches('input,button') && !(e.target.type === 'range' && e.code === 'Space')) return;
  if (e.code === 'Space') { e.preventDefault(); setPlay(!playing); } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { e.preventDefault(); seekBy(e.code === 'ArrowLeft' ? -10 : 10); } else if (cur?.type !== 'yt' && e.code === 'ArrowUp') { e.preventDefault(); setKey(key + 1); } else if (cur?.type !== 'yt' && e.code === 'ArrowDown') { e.preventDefault(); setKey(key - 1); }
});

// ---------- File dan lirik ----------
// Lirik hasil AI atau editor disimpan di browser, per judul dan durasi.
const lyricKey = s => `${s.title.toLowerCase()}|${Math.round(s.dur || 0)}`;
const lyricStore = () => { try { return JSON.parse(localStorage.lantuninLirik || '{}'); } catch { return {}; } };
const saved = s => lyricStore()[lyricKey(s)]?.map(l => l.map(([s, t, e]) => ({ s, t, e })));
function parseLRC(txt) {
  const L = []; for (const row of txt.split(/\r?\n/)) { const m = [...row.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)], s = row.replace(/\[[^\]]*\]|<[^>]*>/g, '').trim(); if (!s) continue;
    const g = [...row.matchAll(/<(\d+):(\d+(?:\.\d+)?)>([^<]*)/g)].map(x => ({ t: +x[1] * 60 + +x[2], s: x[3] })), w = m.length === 1 ? g.filter(x => x.s.trim()) : [], end = g.length && !g.at(-1).s.trim() ? g.at(-1).t : undefined;
    m.forEach(x => L.push({ s, t: +x[1] * 60 + parseFloat(x[2].replace(':', '.')), w: w.length ? w : null, end })); }
  L.sort((a, b) => a.t - b.t); return L.map((x, i) => { const end = Math.min(L[i + 1]?.t ?? x.t + 5, x.t + 7); if (!x.w) return [{ s: x.s, t: x.t, e: end }]; return x.w.map((w, k) => ({ s: w.s, t: w.t, e: x.w[k + 1]?.t ?? x.end ?? end })); });
}
$('files').onchange = async e => {
  const f = [...e.target.files]; e.target.value = ''; const base = n => n.replace(/\.[^.]+$/, ''), lrc = {};
  for (const x of f) if (/\.lrc$/i.test(x.name)) lrc[base(x.name).toLowerCase()] = parseLRC(await x.text());
  let first; for (const x of f) if (!/\.lrc$/i.test(x.name)) { const n = base(x.name), video = /^video/.test(x.type), s = { id: ++uid, type: 'file', file: x, title: n, artist: video ? 'Video sendiri' : 'File sendiri', video, url: video ? URL.createObjectURL(x) : '', lines: lrc[n.toLowerCase()] }; delete lrc[n.toLowerCase()]; queue.push(s); first ||= s; }
  for (const k in lrc) { const s = queue.find(q => q.title.toLowerCase() === k); if (s) { s.lines = lrc[k]; lineNo = -2; } }
  list(); if (first && !playing) select(first, true);
};

// Video file berhenti saat aplikasi tersembunyi; jalankan lagi saat dibuka.
document.addEventListener('visibilitychange', () => { if (!document.hidden && playing && cur?.video) $('vid').play().catch(() => {}); });
// Dipanggil aplikasi Android saat ditutup atau layar mati.
window.lantuninPause = () => { if (playing) setPlay(false); };
// Aplikasi Android 1.1: file sendiri boleh lanjut di latar belakang, YouTube dan mikrofon selalu berhenti.
window.lantuninHide = () => { if (cur?.type === 'yt' && playing) setPlay(false); if (mic) $('mic').onclick(); };
window.lantuninCmd = (c, v) => { if (cur?.type === 'yt' && document.hidden) return; if (c === 'play') setPlay(true); else if (c === 'pause') setPlay(false); else if (c === 'next') advance(); else if (c === 'prev') seekTo(0); else if (c === 'seek') seekTo(v); };
function native() { try { window.LantuninAndroid?.state(cur ? (cur.type === 'yt' ? 'yt' : 'file') : '', playing, busy, cur?.title || '', cur?.artist || '', t, cur?.dur || 0, $('tmp').value / 100); } catch {} window.Lirik?.onChange?.(); }

// Jembatan untuk lirik.js
window.Lirik = {
  pc: PC && !/LantuninApp|Android|iPhone|iPad/.test(navigator.userAgent), note, song: () => cur, time: () => t, seek: seekTo, play: () => setPlay(true), closeSearch: () => { if (!$('res').hidden) panel(false); },
  redraw: () => { lineNo = -2; },
  save: s => { const all = lyricStore(); if (s.lines?.length) all[lyricKey(s)] = s.lines.map(l => l.map(w => [w.s, +w.t.toFixed(2), +w.e.toFixed(2)])); else delete all[lyricKey(s)]; try { localStorage.lantuninLirik = JSON.stringify(all); } catch { note('Penyimpanan browser penuh. Unduh liriknya sebagai .lrc supaya tidak hilang.'); } },
  // Suara vokal mono 16 kHz: rekaman asli dikurangi hasil hapus vokal.
  async vocal(s) {
    if (!s.L) await select(s, true); if (!s.L) throw Error('audio belum siap');
    const n = s.L.length, buf = new OfflineAudioContext(1, Math.ceil(n / ctx.sampleRate * 16000), 16000), b = buf.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let top = 1e-6;
    for (let i = 0; i < n; i++) { d[i] = (s.L[i] + s.R[i] - (s.iL ? s.iL[i] + s.iR[i] : 0)) / 2; const a = Math.abs(d[i]); if (a > top) top = a; }
    for (let i = 0; i < n; i++) d[i] *= 0.9 / top;
    const src = buf.createBufferSource(); src.buffer = b; src.connect(buf.destination); src.start(); return (await buf.startRendering()).getChannelData(0).slice();
  }
};

// Panggung kosong: belum ada lagu di antrean.
function empty() {
  loadNo++; stopYT(); send({ playing: false }); playing = false; cur = null; t = 0; lineNo = -2;
  $('ytbox').hidden = $('vid').hidden = true; $('stage').classList.remove('media'); document.body.classList.remove('yt'); $('info').hidden = false;
  $('title').textContent = 'Mau nyanyi lagu apa?'; $('sub').textContent = PC ? 'Cari judulnya, atau tambah file lagu sendiri.' : 'Tambah file lagu untuk mulai.';
  note(''); setKey(0); vocal(); list(); draw();
}

// ---------- Antrean ----------
function list() {
  $('noq').hidden = queue.length > 0;
  $('q').replaceChildren(...queue.map((s, i) => {
    const li = document.createElement('li'); li.className = s === cur ? 'on' : '';
    li.innerHTML = `<button class="pick"><div><b></b><span></span></div></button><button class="ic" aria-label="Naikkan urutan" ${i ? '' : 'disabled'}>${icon('up')}</button><button class="ic" aria-label="Hapus dari antrean">${icon('x')}</button>`;
    li.querySelector('b').textContent = s.title; li.querySelector('.pick').prepend(cover(s)); li.querySelector('.pick div span').textContent = s === cur ? 'Di panggung' : s.artist;
    const [a, b, c] = li.querySelectorAll('button'); a.onclick = () => select(s, true);
    b.onclick = () => { queue.splice(i, 1); queue.splice(i - 1, 0, s); list(); save(); };
    c.onclick = () => { queue.splice(i, 1); if (s.url) URL.revokeObjectURL(s.url); if (s === cur) { const n = queue[i] || queue[i - 1]; if (n) select(n, false); else empty(); } list(); save(); };
    return li;
  }));
}

// ---------- Layar ----------
let lineNo = -2;
function draw() { $('play').innerHTML = icon(playing ? 'pause' : 'play'); document.body.classList.toggle('playing', playing); place(); $('bt').textContent = cur?.title || 'Belum ada lagu'; $('bs').textContent = cur?.artist || ''; $('play').setAttribute('aria-label', playing ? 'Jeda' : 'Putar'); $('dur').textContent = mmss(cur?.dur || 0); $('play').disabled = $('b10').disabled = $('f10').disabled = !cur;  $('next').disabled = !cur || queue.indexOf(cur) >= queue.length - 1; native(); }
function lyrics(now) {
  const box = $('lyr'), Ls = cur?.lines; if (!cur || cur.type === 'yt' || cur.video) { if (lineNo !== -3) { box.innerHTML = ''; lineNo = -3; } return; }
  if (!Ls?.length) { if (lineNo !== -4) { box.innerHTML = '<small>Lirik belum ada untuk lagu ini. Tambahkan file .lrc dengan nama yang sama' + (window.Lirik?.pc ? ', atau coba Buat lirik otomatis di panel Atur suara.' : '.') + '</small>'; lineNo = -4; } return; }
  let n = Ls.findIndex(l => now < l.at(-1).e + 0.15); if (n < 0) n = Ls.length - 1;
  if (n !== lineNo) { lineNo = n; const c = document.createElement('div'), x = document.createElement('div'); c.className = 'cur'; x.className = 'nx'; Ls[n].forEach(w => { const s = document.createElement('span'); s.textContent = w.s; c.append(s); }); x.textContent = Ls[n + 1]?.map(w => w.s).join('') || ''; box.replaceChildren(c, x); }
  [...box.firstChild.children].forEach((s, i) => { const w = Ls[n][i]; s.style.setProperty('--p', Math.max(0, Math.min(100, (now - w.t) / (w.e - w.t) * 100)) + '%'); });
}
function frame() {
  if (cur?.type === 'yt' && yt?.getCurrentTime) t = yt.getCurrentTime() || 0;
  const now = playing && cur?.type !== 'yt' ? t + Math.min(0.2, (performance.now() - wall) / 1000) * $('tmp').value / 100 : t;
  if (!dragging) { $('now').textContent = mmss(now); $('seek').value = cur?.dur ? now / cur.dur * 1000 : 0; }
  if (cur?.video && playing && Math.abs($('vid').currentTime - now) > 0.12) $('vid').currentTime = now;
  lyrics(now); requestAnimationFrame(frame);
}
if (PC) try { JSON.parse(localStorage.karaokeYT || '[]').forEach(s => /^[\w-]{11}$/.test(s.vid) && queue.push({ id: ++uid, type: 'yt', vid: s.vid, title: s.title, artist: s.artist })); } catch {}
if (PC) {
  const m = document.createElement('link'); m.rel = 'manifest'; m.href = 'manifest.webmanifest'; document.head.append(m);
  navigator.serviceWorker?.register('sw.js').catch(() => {});
  const inApp = /LantuninApp/.test(navigator.userAgent) || matchMedia('(display-mode: standalone)').matches; let ask = null;
  $('install').hidden = inApp;
  addEventListener('beforeinstallprompt', e => { if (/Android/.test(navigator.userAgent)) return; e.preventDefault(); ask = e; });
  $('install').onclick = () => { if (ask) { ask.prompt(); ask = null; } else location.href = location.hostname === 'localhost' ? 'https://lantunin.hdt-bersama.web.id/pasang.html' : 'pasang.html'; };
}
// ---------- Pembaruan ----------
// Saat merilis: samakan VERSI dengan "version" di version.json, dan ganti NAME di sw.js.
const VERSI = '2.2', APK = (navigator.userAgent.match(/LantuninApp\/([\d.]+)/) || [])[1];
const store = { get(k) { try { return localStorage[k]; } catch {} }, set(k, v) { try { localStorage[k] = v; } catch {} } };
const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 4; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; } return false; };
let update = null, updateLast = 0; const returning = !!store.get('lantuninVersi') || JSON.parse(store.get('karaokeYT') || '[]').length > 0;
function popup({ title, sub, notes, help, yes, onYes, later, no = 'Nanti saja', qr }) {
  $('upq').hidden = !qr; $('upd').hidden = $('upr').hidden = true;
  $('upl').textContent = no;
  $('upt').textContent = title; $('upv').textContent = sub; $('upk').textContent = help || ''; $('upk').hidden = !help; $('upy').textContent = yes; $('upl').hidden = !later;
  $('upn').replaceChildren(...(notes || []).map(n => { const li = document.createElement('li'); li.textContent = n; return li; })); $('upn').hidden = !notes?.length;
  $('upy').onclick = () => { $('up').close(); onYes?.(); }; $('upl').onclick = () => { $('up').close(); later(); };
  $('up').showModal();
}
// Popup menunggu sampai lagu berhenti dan pencarian ditutup. "Nanti saja" menunda 6 jam untuk versi itu.
function offer(now) {
  if (!update || $('up').open || (!now && (playing || !$('res').hidden))) return;
  const [v, t] = (store.get('lantuninNanti') || '').split('|'); if (!now && v === update.id && Date.now() - t < 6 * 3600e3) return;
  const u = update;
  popup({ title: u.apk ? 'Aplikasi versi baru tersedia' : 'Update Lantunin tersedia', sub: `Versi ${u.version}. Yang terpasang versi ${u.apk ? APK : VERSI}.`, notes: u.notes,
    help: u.apk ? 'File akan diunduh lewat browser. Setelah selesai, buka filenya lalu ketuk Update.' : '', yes: u.apk ? 'Unduh update' : 'Perbarui sekarang',
    later: () => store.set('lantuninNanti', u.id + '|' + Date.now()),
    onYes: async () => {
      store.set('lantuninNanti', u.id + '|' + Date.now());
      if (u.apk) { location.href = new URL(u.url, location.href).href; return; }
      note('Memperbarui…'); try { await (await navigator.serviceWorker.getRegistration())?.update(); } catch {} location.reload();
    } });
}
async function checkUpdate(manual) {
  if (manual) { $('cek').disabled = true; $('cek').textContent = 'Memeriksa…'; }
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw 0; const j = await r.json(); updateLast = Date.now(); update = null;
    if (APK && j.apk && newer(j.apk.version, APK)) update = { apk: true, id: 'apk' + j.apk.version, version: j.apk.version, notes: j.apk.notes, url: j.apk.url };
    else if (newer(j.version, VERSI)) update = { id: 'web' + j.version, version: j.version, notes: j.notes };
    if (update) offer(manual); else if (manual) popup({ title: 'Sudah versi terbaru', sub: `Lantunin versi ${VERSI}${APK ? `, aplikasi Android versi ${APK}` : ''}.`, yes: 'Oke' });
    const seen = store.get('lantuninVersi');
    if (!update && j.version === VERSI && seen !== VERSI) { if (returning) { if (!manual && !playing && !chosen && $('res').hidden && !$('up').open) { popup({ title: 'Yang baru di Lantunin', sub: `Versi ${VERSI} sudah terpasang.`, notes: j.notes, yes: 'Mulai nyanyi' }); store.set('lantuninVersi', VERSI); } } else store.set('lantuninVersi', VERSI); }
  } catch { if (manual) popup({ title: 'Belum bisa memeriksa update', sub: 'Periksa koneksi internet, lalu coba lagi.', yes: 'Oke' }); }
  if (!manual) greet();
  if (manual) { $('cek').disabled = false; $('cek').textContent = 'Periksa update'; }
}
// Dukungan sukarela lewat Saweria. Muncul setiap aplikasi dibuka sampai donasi dengan kode perangkat ini masuk.
// Kode disimpan di browser atau aplikasi ini. Server hanya menerima kodenya, lalu menjawab sudah atau belum.
const SAWERIA = 'https://saweria.co/reksayp', DONASI = 'https://pinapdf-donasi.reksayp.workers.dev'; let greeted = false, waiting = 0;
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const kode = (() => { let k = store.get('lantuninKode'); if (!/^LANT-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(k || '')) { const c = Array.from(crypto.getRandomValues(new Uint8Array(8)), x => ABC[x & 31]).join(''); k = `LANT-${c.slice(0, 4)}-${c.slice(4)}`; store.set('lantuninKode', k); } return k; })();
const donated = () => store.get('lantuninDonasi') === kode;
async function checkDonation() { // true, false, atau null bila server tidak bisa dihubungi
  if (donated()) return true;
  try { const r = await fetch(`${DONASI}/cek?kode=${kode}`, { cache: 'no-store', signal: AbortSignal.timeout?.(8000) }); if (!r.ok) return null; const ok = (await r.json()).ok === true; if (ok) store.set('lantuninDonasi', kode); return ok; } catch { return null; }
}
function thanks() { clearInterval(waiting); waiting = 0; if ($('up').open && !$('upd').hidden) $('up').close(); note('Terima kasih atas dukungannya! Pesan ini tidak akan muncul lagi.'); }
function waitDonation() { // setelah Saweria dibuka, cek tiap 6 detik selama 30 menit walau popup sudah ditutup
  const until = Date.now() + 30 * 60e3; clearInterval(waiting);
  waiting = setInterval(async () => { if (Date.now() > until) { clearInterval(waiting); waiting = 0; } else if (await checkDonation() && waiting) thanks(); }, 6000);
}
async function copyCode() {
  try { await navigator.clipboard.writeText(kode); return true; } catch {}
  const i = document.createElement('input'); i.value = kode; i.readOnly = true; $('up').append(i); i.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} i.remove(); return ok;
}
function support() {
  if ($('up').open) return;
  if (donated()) return popup({ title: 'Support Developer', sub: 'Dukungan Anda sudah terkonfirmasi di perangkat ini. Terima kasih!', yes: 'Tutup' });
  popup({ title: 'Support Developer', sub: 'Lantunin gratis. Kalau Anda suka, bantu developer lewat Saweria, berapa pun nominalnya. Tidak ada fitur yang dikunci.', yes: 'Salin kode dan buka Saweria', no: 'Nanti saja', qr: !APK, later() {} });
  const say = s => { $('upst').textContent = s; }; say(waiting ? 'Menunggu donasi Anda…' : ''); $('upkode').textContent = kode; $('upd').hidden = false;
  $('upsalin').onclick = async () => say(await copyCode() ? 'Kode disalin. Tempel di kolom pesan Saweria.' : 'Kode belum bisa disalin. Ketik kodenya di kolom pesan Saweria.');
  $('upcek').onclick = async () => { say('Memeriksa donasi…'); const r = await checkDonation(); if (r) thanks(); else say(r === null ? 'Tidak bisa memeriksa donasi. Cek koneksi internet.' : 'Donasi dengan kode ini belum masuk. Coba lagi sebentar lagi.'); };
  $('upy').onclick = () => {
    copyCode().then(ok => say(ok ? 'Kode sudah disalin. Menunggu donasi Anda…' : 'Ketik kode di atas di kolom pesan Saweria. Menunggu donasi Anda…')); waitDonation();
    if (APK) { location.href = SAWERIA; return; } const a = document.createElement('a'); a.href = SAWERIA; a.target = '_blank'; a.rel = 'noopener'; a.click();
  };
}
// Rating, tampil di situs ASKER. Diajak 3 hari setelah pertama dipakai, lalu tiap 3 hari sampai perangkat ini menilai.
const RATE = 3 * 864e5, rated = () => store.get('lantuninRating') === kode, rateLater = () => store.set('lantuninRatingNanti', Date.now() + RATE);
async function rateDue() {
  if (rated()) return false; const next = +store.get('lantuninRatingNanti'); if (!next) { rateLater(); return false; } if (Date.now() < next) return false;
  try { const r = await fetch(`${DONASI}/sudah?kode=${kode}`, { cache: 'no-store', signal: AbortSignal.timeout?.(8000) }); if (!r.ok) return false; if (!(await r.json()).ok) return true; store.set('lantuninRating', kode); } catch {} return false;
}
function rate() {
  if ($('up').open) return; const done = 'Perangkat ini sudah memberi rating. Terima kasih!';
  if (rated()) return popup({ title: 'Beri rating', sub: done, yes: 'Tutup' });
  popup({ title: 'Beri rating Lantunin', sub: 'Bagaimana Lantunin menurut Anda? Rating dan ulasan langsung tampil di situs ASKER.', yes: 'Kirim', no: 'Nanti saja', later() {} });
  rateLater(); $('upr').hidden = false; let stars = 0, busy = false; const say = s => { $('urst').textContent = s; }, all = [...$('urb').children]; say(''); $('urn').value = $('uru').value = ''; $('ura').checked = $('urn').disabled = false;
  all.forEach((l, i) => { l.classList.remove('on'); const r = l.firstElementChild; r.checked = false; r.onchange = () => { stars = i + 1; all.forEach((x, n) => x.classList.toggle('on', n <= i)); }; });
  $('ura').onchange = () => { $('urn').disabled = $('ura').checked; };
  $('upy').onclick = async () => {
    const anonim = $('ura').checked, nama = $('urn').value.trim(); if (busy) return; if (!stars) return say('Pilih jumlah bintang dulu.'); if (!anonim && !nama) { $('urn').focus(); return say('Isi nama, atau pilih kirim sebagai anonim.'); }
    busy = true; say('Mengirim…'); let r, j = {}; try { r = await fetch(DONASI + '/nilai', { method: 'POST', body: JSON.stringify({ perangkat: kode, bintang: stars, anonim, nama: anonim ? '' : nama, ulasan: $('uru').value }) }); j = await r.json(); } catch {} busy = false;
    if (r?.ok || j.error === 'sudah') { store.set('lantuninRating', kode); $('up').close(); return note(r.ok ? 'Terima kasih! Rating Anda sudah tampil di situs ASKER.' : done); }
    say({nama:'Nama ini tidak bisa dipakai. Ganti nama, atau pilih anonim.',link:'Ulasan tidak boleh memuat link.','terlalu sering':'Terlalu banyak rating dari jaringan ini. Coba lagi satu jam lagi.'}[j.error] || 'Belum terkirim. Periksa internet, lalu coba lagi.');
  };
}
async function greet() { // rating dan donasi tidak pernah muncul bersamaan
  if (greeted) return; greeted = true; const due = await rateDue(); if (await checkDonation() && !due) return; const ask = due ? rate : support;
  if ($('up').open) return $('up').addEventListener('close', () => setTimeout(() => { if (!playing) ask(); }, 300), { once: true });
  if (!playing && !chosen && $('res').hidden && document.activeElement !== $('term')) ask();
}
$('sup').hidden = $('rate').hidden = !PC; $('sup').onclick = support; $('rate').onclick = rate;
$('ver').hidden = !PC; $('vern').textContent = `Versi ${VERSI}`; $('cek').onclick = () => checkUpdate(true);
if (PC) {
  setTimeout(() => checkUpdate(), 1200); setInterval(() => checkUpdate(), 30 * 60e3); setInterval(() => offer(), 15e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - updateLast > 5 * 60e3) checkUpdate(); });
}
vocal(); setKey(0); queue.length ? select(queue[0], false) : empty(); frame();
}
