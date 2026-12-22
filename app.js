// Frontend: vanilla JavaScript. Semua tampilan dirender ke <main id="app">.
const app = document.getElementById('app'), topbar = document.getElementById('topbar'), homeBtn = document.getElementById('homeBtn');
const bellBtn = document.getElementById('bellBtn'), badge = document.getElementById('badge'), panel = document.getElementById('panel');
const delay = ms => new Promise(r => setTimeout(r, ms));
const p2 = n => String(n).padStart(2, '0');
const today = () => new Date().toLocaleDateString('sv-SE');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let user = JSON.parse(localStorage.getItem('user') || 'null'), meta, notifs = [], lastUnread = null;

const api = async (url, method, body) => window.localApi(url, method, body);
// Jalankan request sambil menunggu minimal 3 detik (untuk layar "Processing...")
const wait3 = promise => Promise.allSettled([promise, delay(3000)]).then(([r]) => r);
const show = html => { app.innerHTML = html; topbar.hidden = !user; panel.hidden = true; window.scrollTo(0, 0); };
const busy = t => show(`<div class="center proc pulse">${t}</div>`);
const done = sub => show(`<div class="center"><div class="big ok">VALIDATED</div>${sub ? `<p class="muted">${sub}</p>` : ''}</div>`);
const fail = msg => show(`<div class="center"><div class="big err">FAILED</div><p class="muted">${esc(msg)}</p></div>`);
const on = (sel, fn) => app.querySelectorAll(sel).forEach(el => el.onclick = () => fn(el));

// Notifikasi pop-up: meluncur dari atas, lalu naik lagi dan hilang
const toastBox = Object.assign(document.createElement('div'), { id: 'toasts' });
document.body.append(toastBox);
const toast = (title, bad, sub) => {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg><div><b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>`;
  t.onclick = () => t.remove();
  toastBox.append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, 4500);
};

/* ---------- Kotak notifikasi (lonceng) ---------- */
const fmtTime = iso => new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
function renderPanel() {
  panel.innerHTML = '<h3>Notifikasi</h3>' + (notifs.length
    ? notifs.map(n => `<div class="n ${n.read ? '' : 'new'}"><b>${esc(n.title)}</b><p>${esc(n.message)}</p><small>${fmtTime(n.createdAt)}</small></div>`).join('')
    : '<p class="empty">Belum ada notifikasi.</p>');
}
// Ambil notifikasi dari server. Kalau ada yang baru, munculkan pop-up dari atas.
async function refreshNotif() {
  if (!user) return;
  try {
    const d = await api('/api/notifications?userId=' + user.id);
    notifs = d.list; badge.textContent = d.unread > 9 ? '9+' : d.unread; badge.hidden = !d.unread;
    if (lastUnread !== null && d.unread > lastUnread) { const n = d.list.find(x => !x.read); toast(n.title, false, n.message); }
    lastUnread = d.unread;
    if (!panel.hidden) renderPanel();
  } catch {}
}
bellBtn.onclick = async e => {
  e.stopPropagation(); panel.hidden = !panel.hidden;
  if (panel.hidden) return;
  renderPanel();
  if (notifs.some(n => !n.read)) { badge.hidden = true; lastUnread = 0; await api('/api/notifications', 'POST', { userId: user.id }).catch(() => {}); }
};
document.addEventListener('click', e => { if (!panel.contains(e.target)) panel.hidden = true; });
setInterval(refreshNotif, 30000); // cek pengingat tiap 30 detik

/* ---------- Registrasi ---------- */
const FIELDS = {
  student:  [['name', 'Nama lengkap'], ['nim', 'NIM'], ['major', 'Jurusan'], ['email', 'Email @binus.ac.id', 'nama@binus.ac.id'], ['password', 'Password (khusus web ini)']],
  lecturer: [['name', 'Nama lengkap'], ['nidn', 'NIDN'], ['email', 'Email dosen @binus.ac.id', 'nama@binus.ac.id'], ['password', 'Password (khusus web ini)']],
  staff:    [['name', 'Nama lengkap'], ['nip', 'NIP'], ['unit', 'Unit'], ['email', 'Email @gmail.com', 'nama@gmail.com'], ['password', 'Password (khusus web ini)']]
};
function roles() {
  show(`<h1>Masuk sebagai</h1><p class="muted">Pilih peranmu di BINUS.</p><div class="roles">
    <button class="card" data-r="student">Mahasiswa<small>NIM, jurusan, email</small></button>
    <button class="card" data-r="lecturer">Dosen<small>NIDN, email</small></button>
    <button class="card" data-r="staff">Karyawan<small>NIP, unit kerja, email</small></button></div>`);
  on('[data-r]', b => choose(b.dataset.r));
}
function choose(role) {
  const label = { student: 'Mahasiswa', lecturer: 'Dosen', staff: 'Karyawan' }[role];
  show(`<h1>${label}</h1><p class="muted">Sudah punya akun atau belum?</p><div class="actions"><button class="btn primary" id="toLogin">Login</button><button class="btn primary" id="toReg">Registrasi</button><button class="btn" id="back">Kembali</button></div>`);
  document.getElementById('toLogin').onclick = () => login(role);
  document.getElementById('toReg').onclick = () => form(role);
  document.getElementById('back').onclick = roles;
}
function login(role) {
  const mail = role === 'staff' ? 'Akun Gmail' : 'Akun BINUS';
  const ph = role === 'staff' ? 'nama@gmail.com' : 'nama@binus.ac.id';
  show(`<h1>Login</h1><form id="f"><label>${mail}</label><input name="email" type="email" placeholder="${ph}" required><label>Password (khusus web ini)</label><input name="password" type="password" required><div class="actions"><button class="btn primary">Login</button><button type="button" class="btn" id="back">Kembali</button></div></form>`);
  document.getElementById('back').onclick = () => choose(role);
  document.getElementById('f').onsubmit = async e => {
    e.preventDefault();
    const data = { role, ...Object.fromEntries(new FormData(e.target)) };
    try { user = await api('/api/login', 'POST', data); }
    catch (err) { return toast(err.message, true); }
    localStorage.setItem('user', JSON.stringify(user)); lastUnread = null;
    home(); refreshNotif();
  };
}
function form(role, keep = {}) {
  const inputs = FIELDS[role].map(([k, l, ph]) => k === 'unit'
    ? `<label>${l}</label><select name="unit" required><option value="">Pilih unit</option>${meta.units.map(u => `<option ${keep.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select>`
    : `<label>${l}</label><input name="${k}" ${k === 'password' ? 'type="password" autocomplete="off"' : `value="${esc(keep[k] || '')}"`} ${k === 'email' ? `type="email" placeholder="${ph}"` : ''} required>`).join('');
  show(`<h1>Data diri</h1><form id="f">${inputs}<div class="actions"><button class="btn primary">Daftar</button><button type="button" class="btn" id="back">Kembali</button></div></form>`);
  document.getElementById('back').onclick = () => choose(role);
  document.getElementById('f').onsubmit = async e => {
    e.preventDefault();
    const data = { role, ...Object.fromEntries(new FormData(e.target)) };
    busy('Processing....');
    const r = await wait3(api('/api/register', 'POST', data));
    if (r.status === 'rejected') {
      show(`<div class="center"><div class="big err">NOT VALIDATED</div><p class="muted">${esc(r.reason.message)}</p><button class="btn" id="retry">Perbaiki data</button></div>`);
      return document.getElementById('retry').onclick = () => form(role, { ...data, password: '' });
    }
    user = r.value; localStorage.setItem('user', JSON.stringify(user)); lastUnread = 0;
    done(); refreshNotif(); await delay(1800); home();
  };
}

/* ---------- Menu utama ---------- */
function home() {
  show(`<h1>Welcome, ${esc(user.name)}</h1><h2>BINUS Sports Facility Booking System</h2><div class="menu">
    <button class="card" id="m1">Facility Availability<small>Periksa slot yang masih kosong</small></button>
    <button class="card" id="m2">Track Order<small>Lihat &amp; batalkan pesananmu</small></button>
    <button class="card" id="m3">Call Center<small>Sampaikan keluhan</small></button></div>
    <div class="actions"><button class="btn" id="out">Logout</button></div>`);
  m1.onclick = () => avail(); m2.onclick = track; m3.onclick = call;
  out.onclick = () => { localStorage.removeItem('user'); user = null; lastUnread = null; notifs = []; roles(); };
}

/* ---------- a. Facility Availability ---------- */
async function avail(st = { sport: 'basket', date: today() }) {
  const f = meta.fac[st.sport], taken = await api(`/api/availability?sport=${st.sport}&date=${st.date}`), now = new Date();
  const hours = Array.from({ length: meta.close - meta.open }, (_, i) => meta.open + i);
  show(`<h1>Facility Availability</h1><p class="muted">${f.name} · ${f.type}</p>
    <div class="tabs">${Object.entries(meta.fac).map(([k, v]) => `<button class="tab ${k === st.sport ? 'on' : ''}" data-s="${k}">${v.name}</button>`).join('')}</div>
    <label>Tanggal</label><input type="date" id="d" min="${today()}" value="${st.date}">
    <div class="legend"><span><i></i>Tersedia</span><span><i></i>Terisi / lewat</span></div>
    ${f.courts.map(c => `<div class="row"><b>${c}</b><div class="slots">${hours.map(h => {
      const t = taken.some(x => x.court === c && x.hour === h), past = new Date(`${st.date}T${p2(h)}:00:00`) <= now;
      return `<button class="slot" data-c="${c}" data-h="${h}" ${t || past ? 'disabled' : ''}>${p2(h)}.00–${p2(h + 1)}.00<small>${t ? 'Terisi' : past ? 'Lewat' : 'Tersedia'}</small></button>`;
    }).join('')}</div></div>`).join('')}`);
  on('[data-s]', b => avail({ ...st, sport: b.dataset.s }));
  document.getElementById('d').onchange = e => e.target.value >= today() && avail({ ...st, date: e.target.value });
  on('.slot:not(:disabled)', b => reserve({ ...st, court: b.dataset.c, hour: +b.dataset.h }));
}

/* ---------- Reserve Courts ---------- */
function reserve(s) {
  const f = meta.fac[s.sport];
  show(`<h1>Reserve Courts</h1><p class="muted">Cek lagi pesananmu sebelum dikirim.</p><div class="summary">
    <p><span>Olahraga</span><b>${f.name}</b></p><p><span>Jenis lapangan</span><b>${f.type}</b></p><p><span>Lapangan</span><b>${s.court}</b></p>
    <p><span>Tanggal</span><b>${s.date}</b></p><p><span>Jam</span><b>${p2(s.hour)}.00–${p2(s.hour + 1)}.00</b></p></div>
    <div class="actions"><button class="btn primary" id="ok">Submit</button><button class="btn danger" id="no">Discard</button></div>`);
  document.getElementById('no').onclick = home;
  document.getElementById('ok').onclick = async () => {
    busy('Processing...');
    const r = await wait3(api('/api/bookings', 'POST', { userId: user.id, sport: s.sport, court: s.court, date: s.date, hour: s.hour }));
    if (r.status === 'rejected') { fail(r.reason.message); await delay(2500); return avail(s); }
    done(); refreshNotif(); await delay(1800);
    show(`<div class="center"><div class="big">Do you want to see your track order?</div><div class="actions"><button class="btn primary" id="y">Yes</button><button class="btn" id="n">No</button></div></div>`);
    document.getElementById('y').onclick = track; document.getElementById('n').onclick = home;
  };
}

/* ---------- Track Order ---------- */
async function track() {
  const list = await api('/api/bookings?userId=' + user.id);
  show(`<h1>Track Order (${list.length})</h1>` + (list.length ? list.map(b => `<div class="order"><div class="summary">
    <p><span>Atas nama</span><b>${esc(b.userName)}</b></p><p><span>Olahraga</span><b>${b.sportName}</b></p><p><span>Jenis lapangan</span><b>${b.type}</b></p>
    <p><span>Lapangan</span><b>${b.court}</b></p><p><span>Tanggal</span><b>${b.date}</b></p><p><span>Jam</span><b>${p2(b.hour)}.00–${p2(b.hour + 1)}.00</b></p></div>
    <button class="btn danger" data-id="${b.id}">Discard</button></div>`).join('') : '<p class="muted">Belum ada pesanan. Pesan lapangan lewat Facility Availability.</p>'));
  on('[data-id]', async b => {
    busy('Processing...');
    const r = await wait3(api(`/api/bookings/${b.dataset.id}?userId=${user.id}`, 'DELETE'));
    await track();
    r.status === 'rejected' ? toast(r.reason.message, true) : refreshNotif();
  });
}

/* ---------- Call Center ---------- */
async function call() {
  busy('Please wait...'); await delay(3000);
  show(`<h1>Call Center</h1><p class="muted">Ceritakan keluhanmu.</p><textarea id="t" placeholder="Tulis keluhan di sini"></textarea><div class="actions"><button class="btn primary" id="s">Submit</button></div>`);
  document.getElementById('s').onclick = async () => {
    const text = document.getElementById('t').value.trim();
    if (!text) return toast('Keluhan tidak boleh kosong.', true);
    busy('Processing...');
    const r = await wait3(api('/api/complaints', 'POST', { userId: user.id, text }));
    if (r.status === 'rejected') { toast(r.reason.message, true); return home(); }
    done('Thank you for your feedback. We’ll get back to you shortly.'); refreshNotif();
  };
}

homeBtn.onclick = () => user && home();
api('/api/facilities').then(m => { meta = m; user ? (home(), refreshNotif()) : roles(); });