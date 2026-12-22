// Pengganti server: data disimpan di localStorage browser ini.
window.localApi = (() => {
const FAC = {
  basket:    { name: 'Bola Basket',  type: 'Indoor Parquet', courts: ['Lapangan 1', 'Lapangan 2'] },
  futsal:    { name: 'Futsal',       type: 'Vinyl Sintetis', courts: ['Lapangan 1', 'Lapangan 2'] },
  voli:      { name: 'Bola Voli',    type: 'Indoor Court',   courts: ['Lapangan 1', 'Lapangan 2'] },
  badminton: { name: 'Bulu Tangkis', type: 'Karpet Karet',   courts: ['Lapangan 1', 'Lapangan 2', 'Lapangan 3'] }
};
const UNITS = ['Academic Services', 'Student Affairs', 'IT & Infrastructure', 'Finance', 'Human Capital', 'Marketing & Admission', 'Library', 'Facility & Security'];
const OPEN = 6, CLOSE = 19; // jam operasional 06.00 - 19.00, slot 1 jam

let db = { users: [], bookings: [], complaints: [], notifications: [] };
try { db = JSON.parse(localStorage.getItem('db')) || db; } catch {}
db.notifications = db.notifications || [];
const save = () => localStorage.setItem('db', JSON.stringify(db));
const fail = (code, error) => Object.assign(new Error(error), { code });
const p2 = n => String(n).padStart(2, '0');
const startOf = b => new Date(`${b.date}T${p2(b.hour)}:00:00`);
const bookingText = b => `${FAC[b.sport].name} ${b.court}, ${b.date}, ${p2(b.hour)}.00–${p2(b.hour + 1)}.00`;

// Simpan notifikasi ke "kotak notifikasi". key dipakai supaya pengingat tidak dobel.
function notify(userId, title, message, type = 'info', key) {
  if (key && db.notifications.some(n => n.key === key)) return false;
  db.notifications.push({ id: crypto.randomUUID(), userId, title, message, type, key, read: false, createdAt: new Date().toISOString() });
  return true;
}


function validateUser(u) {
  const clean = s => String(s || '').trim();
  if (!/^[\p{L} .'-]{3,}$/u.test(clean(u.name))) throw fail(422, 'Nama lengkap tidak valid.');
  const base = { id: crypto.randomUUID(), role: u.role, name: clean(u.name) };
  const binusMail = /^[^\s@]+@binus\.ac\.id$/i;
  if (u.role === 'student') {
    if (!/^\d{10}$/.test(clean(u.nim))) throw fail(422, 'NIM harus 10 digit angka.');
    if (!clean(u.major)) throw fail(422, 'Jurusan wajib diisi.');
    if (!binusMail.test(clean(u.email))) throw fail(422, 'Mahasiswa harus memakai email @binus.ac.id.');
    return { ...base, nim: clean(u.nim), major: clean(u.major), email: clean(u.email) };
  }
  if (u.role === 'lecturer') {
    if (!/^\d{10}$/.test(clean(u.nidn))) throw fail(422, 'NIDN harus 10 digit angka.');
    if (!binusMail.test(clean(u.email))) throw fail(422, 'Email dosen harus @binus.ac.id.');
    return { ...base, nidn: clean(u.nidn), email: clean(u.email) };
  }
  if (u.role === 'staff') {
    if (!/^\d{6,12}$/.test(clean(u.nip))) throw fail(422, 'NIP harus 6-12 digit angka.');
    if (!UNITS.includes(u.unit)) throw fail(422, 'Pilih unit kerja.');
    if (!/^[^\s@]+@gmail\.com$/i.test(clean(u.email))) throw fail(422, 'Email karyawan harus @gmail.com.');
    return { ...base, nip: clean(u.nip), unit: u.unit, email: clean(u.email) };
  }
  throw fail(422, 'Peran tidak dikenal.');
}

const view = b => ({ ...b, sportName: FAC[b.sport].name, type: FAC[b.sport].type, userName: (db.users.find(u => u.id === b.userId) || {}).name });

async function hashPw(pw, salt = crypto.randomUUID()) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash: 'SHA-256' }, key, 256);
  return salt + ':' + [...new Uint8Array(bits)].map(x => x.toString(16).padStart(2, '0')).join('');
}
const publicUser = ({ password, ...u }) => u;
const sameMail = (u, email) => u.password && u.email.toLowerCase() === String(email || '').trim().toLowerCase();

const routes = {
  'POST /api/login': async ({ body }) => {
    const u = db.users.find(x => x.role === body.role && sameMail(x, body.email));
    const pw = String(body.password || '');
    if (!u || await hashPw(pw, u.password.split(':')[0]) !== u.password) throw fail(401, 'Email atau password salah.');
    return publicUser(u);
  },
  'GET /api/facilities': () => ({ fac: FAC, units: UNITS, open: OPEN, close: CLOSE }),
  'POST /api/register': async ({ body }) => {
    const full = validateUser(body), pw = String(body.password || '');
    if (pw.length < 6) throw fail(422, 'Password minimal 6 karakter.');
    full.password = await hashPw(pw);
    if (db.users.some(u => sameMail(u, full.email))) throw fail(409, 'Email sudah terdaftar. Silakan login.');
    db.users.push(full);
    notify(full.id, 'Selamat datang!', `Halo ${full.name}, akunmu sudah aktif. Yuk cek lapangan yang tersedia dan pesan jadwal olahragamu.`, 'success');
    save(); return publicUser(full);
  },
  'GET /api/availability': ({ q }) => db.bookings.filter(b => b.sport === q.get('sport') && b.date === q.get('date')).map(b => ({ court: b.court, hour: b.hour })),
  'GET /api/bookings': ({ q }) => db.bookings.filter(b => b.userId === q.get('userId')).map(view),
  'POST /api/bookings': ({ body: b }) => {
    if (!db.users.some(u => u.id === b.userId)) throw fail(403, 'Hanya pengguna terdaftar yang dapat memesan.');
    const f = FAC[b.sport];
    if (!f || !f.courts.includes(b.court) || !/^\d{4}-\d{2}-\d{2}$/.test(b.date)) throw fail(422, 'Data pesanan tidak valid.');
    if (!Number.isInteger(b.hour) || b.hour < OPEN || b.hour >= CLOSE) throw fail(422, 'Di luar jam operasional (06.00-19.00).');
    const nb = { id: crypto.randomUUID(), userId: b.userId, sport: b.sport, court: b.court, date: b.date, hour: b.hour, createdAt: new Date().toISOString() };
    if (startOf(nb) <= new Date()) throw fail(422, 'Slot ini sudah lewat.');
    if (db.bookings.some(x => x.sport === nb.sport && x.court === nb.court && x.date === nb.date && x.hour === nb.hour)) throw fail(409, 'Slot sudah dipesan pengguna lain.');
    if (db.bookings.some(x => x.userId === nb.userId && x.date === nb.date && x.hour === nb.hour)) throw fail(409, 'Kamu sudah memesan fasilitas lain di jam yang sama.');
    db.bookings.push(nb);
    notify(nb.userId, 'Pesanan berhasil dibuat', `${bookingText(nb)} sudah kamu amankan. Sampai jumpa di lapangan!`, 'success');
    save(); return view(nb);
  },
  'DELETE /api/bookings': ({ q, id }) => {
    const i = db.bookings.findIndex(b => b.id === id && b.userId === q.get('userId'));
    if (i < 0) throw fail(404, 'Pesanan tidak ditemukan.');
    if (startOf(db.bookings[i]) <= new Date()) throw fail(422, 'Pesanan tidak bisa dibatalkan setelah waktu penggunaan dimulai.');
    const [b] = db.bookings.splice(i, 1);
    notify(b.userId, 'Pesanan dibatalkan', `Pesanan ${bookingText(b)} berhasil dibatalkan. Slotnya kini bisa dipesan orang lain.`, 'info');
    save(); return { ok: true };
  },
  'POST /api/complaints': ({ body }) => {
    const text = String(body.text || '').trim();
    if (!text || !db.users.some(u => u.id === body.userId)) throw fail(422, 'Keluhan tidak boleh kosong.');
    db.complaints.push({ id: crypto.randomUUID(), userId: body.userId, text, at: new Date().toISOString() });
    notify(body.userId, 'Keluhan diterima', 'Terima kasih atas masukanmu. Tim Call Center akan segera menghubungimu.', 'info');
    save(); return { ok: true };
  },
  // Daftar notifikasi. Sambil lewat, buat pengingat H-1 jam untuk pesanan user ini.
  'GET /api/notifications': ({ q }) => {
    const uid = q.get('userId'), now = new Date(); let changed = false;
    db.bookings.filter(b => b.userId === uid).forEach(b => {
      const ms = startOf(b) - now;
      if (ms > 0 && ms <= 3600000) {
        const m = Math.round(ms / 60000), when = m >= 58 ? '1 jam' : `${m} menit`;
        changed = notify(uid, 'Sebentar lagi main!', `${when} lagi kamu punya jadwal ${bookingText(b)}. Siapkan perlengkapanmu dan datang tepat waktu ya!`, 'reminder', 'remind:' + b.id) || changed;
      }
    });
    if (changed) save();
    const list = db.notifications.filter(n => n.userId === uid).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { unread: list.filter(n => !n.read).length, list };
  },
  // Tandai semua notifikasi user sudah dibaca
  'POST /api/notifications': ({ body }) => { db.notifications.forEach(n => { if (n.userId === body.userId) n.read = true; }); save(); return { ok: true }; },
  // Laporan harian (?type=daily&date=2026-12-07) atau bulanan (?type=monthly&date=2026-12)
  'GET /api/reports': ({ q }) => {
    const d = q.get('date') || '', rows = db.bookings.filter(b => b.date.startsWith(d)).map(view);
    const bySport = {}; rows.forEach(r => bySport[r.sportName] = (bySport[r.sportName] || 0) + 1);
    return { type: q.get('type'), period: d, total: rows.length, bySport, bookings: rows.map(({ userId, ...r }) => r) };
  }
};

return (url, method = 'GET', body = {}) => {
  const u = new URL(url, location.origin), parts = u.pathname.split('/'), id = parts[3];
  const h = routes[`${method} ${id ? '/' + parts.slice(1, 3).join('/') : u.pathname}`];
  return h({ body, q: u.searchParams, id });
};
})();
