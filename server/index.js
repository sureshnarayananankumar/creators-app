import express from 'express';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { initDb, q, one, all } from './db.js';
import { mountExtra, migrateExtra, addIncoming, seedExtras } from './extra.js';
import { zonedToUtc, zonedParts, addDaysYmd, toMin, fromMin } from './time.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
const OTP_DEMO = (process.env.OTP_DEMO ?? 'true') === 'true';
const IS_PROD = process.env.NODE_ENV === 'production';

const app = express();
app.set('trust proxy', 1);
app.use(compression());
app.use(express.json({ limit: '8mb' }));
app.use(cookieParser());

// ---------- helpers ----------
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const bad = (res, status, error, extra = {}) => res.status(status).json({ error, ...extra });
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
const USERNAME_RE = /^[a-z0-9._]{3,30}$/;
const normPhone = (p) => String(p || '').replace(/[^\d+]/g, '');

function setSession(res, user) {
  const token = jwt.sign({ uid: user.id }, JWT_SECRET, { expiresIn: '30d' });
  res.cookie('session', token, {
    httpOnly: true, sameSite: 'lax', secure: IS_PROD, maxAge: 30 * 24 * 3600 * 1000,
  });
}

const auth = wrap(async (req, res, next) => {
  const t = req.cookies.session;
  if (!t) return bad(res, 401, 'Not signed in');
  try {
    const { uid } = jwt.verify(t, JWT_SECRET);
    const user = await one('SELECT * FROM users WHERE id=$1', [uid]);
    if (!user) return bad(res, 401, 'Not signed in');
    req.user = user;
    next();
  } catch {
    return bad(res, 401, 'Not signed in');
  }
});

const publicUser = (u) => u && ({
  id: u.id, email: u.email, phone: u.phone, firstName: u.first_name, lastName: u.last_name,
  username: u.username, avatar: u.avatar, siteColor: u.site_color, siteFont: u.site_font,
  onboarded: u.onboarded, profileComplete: !!(u.username && u.first_name && u.avatar),
});

// ---------- defaults ----------
const DEFAULT_WEEKLY = {
  Mon: { on: true, slots: [['10:00', '13:00'], ['15:00', '18:00']] },
  Tue: { on: true, slots: [['10:00', '13:00'], ['14:00', '18:00']] },
  Wed: { on: true, slots: [['10:00', '18:00']] },
  Thu: { on: true, slots: [['11:00', '13:00'], ['14:00', '18:00']] },
  Fri: { on: true, slots: [['10:00', '16:00']] },
  Sat: { on: true, slots: [['11:00', '14:00']] },
  Sun: { on: false, slots: [] },
};
const DEFAULT_RULES = { breakMin: 15, noticeHours: 24, bookUpToDays: 30 };
const DEFAULT_PRICING = {
  video: { enabled: true, options: [{ duration: 30, price: 1500 }, { duration: 15, price: 900 }] },
  voice: { enabled: true, options: [{ duration: 15, price: 800 }, { duration: 30, price: 1200 }] },
};

async function getAvailability(userId) {
  let a = await one('SELECT * FROM availability WHERE user_id=$1', [userId]);
  if (!a) {
    const tz = 'Asia/Kolkata';
    const today = zonedParts(new Date(), tz).ymd;
    const unavailable = [{ id: crypto.randomUUID(), from: addDaysYmd(today, 12), to: addDaysYmd(today, 15), note: 'Travelling' }];
    await q(
      `INSERT INTO availability(user_id, timezone, weekly, unavailable, rules, pricing, configured)
       VALUES ($1,$2,$3,$4,$5,$6,false) ON CONFLICT (user_id) DO NOTHING`,
      [userId, tz, JSON.stringify(DEFAULT_WEEKLY), JSON.stringify(unavailable), JSON.stringify(DEFAULT_RULES), JSON.stringify(DEFAULT_PRICING)],
    );
    a = await one('SELECT * FROM availability WHERE user_id=$1', [userId]);
  }
  const parse = (v) => (typeof v === 'string' ? JSON.parse(v) : v);
  return {
    timezone: a.timezone, weekly: parse(a.weekly), unavailable: parse(a.unavailable) || [],
    rules: parse(a.rules), pricing: parse(a.pricing), configured: a.configured, updatedAt: a.updated_at,
  };
}

// Seed realistic sample requests so a brand-new creator sees how the Bookings page works.
async function seedDemoBookings(userId) {
  const existing = await one('SELECT COUNT(*)::int AS n FROM bookings WHERE creator_id=$1', [userId]);
  if (existing.n > 0) return;
  const tz = 'Asia/Kolkata';
  const today = zonedParts(new Date(), tz).ymd;
  const at = (days, hm) => zonedToUtc(addDaysYmd(today, days), hm, tz);
  const soon = new Date(Math.ceil((Date.now() + 135 * 60000) / 300000) * 300000);
  const rows = [
    ['Priya Sharma', '@priya.wellness', 'priya@example.com', 'fan', 'video', 30, 1500, at(1, '16:00'), 'Excited to chat about my wellness routine — first time booking! I\'d love tips on building a morning habit.', 'pending', 0, 'Aug 2026', new Date(Date.now() - 2 * 3600e3)],
    ['Rohan Mehta', '@rohan.lifts', 'rohan@example.com', 'fan', 'voice', 15, 800, at(2, '11:00'), 'Quick fitness Q&A, following up on your last reel.', 'pending', 2, 'Mar 2026', new Date(Date.now() - 8 * 3600e3)],
    ['Zomato', '@zomato', 'partnerships@zomato.example', 'brand', 'video', 30, 6000, at(3, '15:00'), 'We\'d love to explore a sponsored reel series for our new launch.', 'pending', 0, null, new Date(Date.now() - 3 * 3600e3)],
    ['Kabir Singh', '@kabir.runs', 'kabir@example.com', 'fan', 'video', 30, 1500, soon, 'Training plan check-in.', 'accepted', 1, 'Jan 2026', new Date(Date.now() - 48 * 3600e3)],
    ['Ananya Rao', '@ananya.reads', 'ananya@example.com', 'fan', 'voice', 15, 800, at(2, '18:00'), 'Book club picks.', 'accepted', 0, 'Jun 2026', new Date(Date.now() - 30 * 3600e3)],
    ['Meera Iyer', '@meera.iyer', 'meera@example.com', 'fan', 'video', 30, 1500, at(5, '12:00'), 'Yoga form review.', 'accepted', 3, 'Feb 2026', new Date(Date.now() - 20 * 3600e3)],
    ['Mamaearth', '@mamaearth', 'collabs@mamaearth.example', 'brand', 'video', 30, 5000, at(13, '14:00'), 'Collab discussion for winter skincare.', 'accepted', 0, null, new Date(Date.now() - 50 * 3600e3)],
    ['Isha Verma', '@isha.v', 'isha@example.com', 'fan', 'video', 30, 1500, at(-6, '17:00'), 'Thanks for the session!', 'accepted', 1, 'Apr 2026', new Date(Date.now() - 9 * 24 * 3600e3)],
    ['Arjun Nair', '@arjun.n', 'arjun@example.com', 'fan', 'voice', 15, 800, at(-3, '12:00'), 'Diet questions.', 'accepted', 0, 'Sep 2026', new Date(Date.now() - 5 * 24 * 3600e3)],
  ];
  for (const r of rows) {
    await q(
      `INSERT INTO bookings(creator_id, fan_name, fan_handle, fan_email, kind, call_type, duration, price, starts_at, message, status, prior_calls, fan_since, created_at, is_demo)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,true)`,
      [userId, ...r],
    );
  }
}

function expiryFor(b) {
  const created = new Date(b.created_at).getTime();
  const starts = new Date(b.starts_at).getTime();
  return new Date(Math.min(created + 48 * 3600e3, starts - 2 * 3600e3));
}

function bookingDto(b) {
  return {
    id: b.id, fanName: b.fan_name, fanHandle: b.fan_handle, fanEmail: b.fan_email, kind: b.kind,
    callType: b.call_type, duration: b.duration, price: b.price, startsAt: b.starts_at,
    message: b.message, status: b.status, declineReason: b.decline_reason, priorCalls: b.prior_calls,
    fanSince: b.fan_since, createdAt: b.created_at, expiresAt: expiryFor(b), isDemo: b.is_demo,
  };
}

// ---------- auth ----------
app.post('/api/auth/check-email', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return bad(res, 400, 'Please enter a valid email address.');
  const u = await one('SELECT id, password_hash FROM users WHERE email=$1', [email]);
  res.json({ exists: !!(u && u.password_hash) });
}));

app.post('/api/auth/register', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!EMAIL_RE.test(email)) return bad(res, 400, 'Please enter a valid email address.');
  if (!PASSWORD_RE.test(password)) return bad(res, 400, 'Password must be 8+ characters and include a letter, a number, and a symbol.');
  const exists = await one('SELECT id FROM users WHERE email=$1', [email]);
  if (exists) return bad(res, 409, 'An account with this email already exists.');
  const hash = await bcrypt.hash(password, 10);
  const user = await one('INSERT INTO users(email, password_hash) VALUES ($1,$2) RETURNING *', [email, hash]);
  setSession(res, user);
  res.json({ user: publicUser(user) });
}));

app.post('/api/auth/login', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const user = await one('SELECT * FROM users WHERE email=$1', [email]);
  if (!user || !user.password_hash || !(await bcrypt.compare(password, user.password_hash))) {
    return bad(res, 401, 'Incorrect password. Try again or reset it.');
  }
  setSession(res, user);
  res.json({ user: publicUser(user) });
}));

app.post('/api/auth/phone/send', wrap(async (req, res) => {
  const phone = normPhone(req.body.phone);
  if (phone.replace(/\D/g, '').length < 10) return bad(res, 400, 'Please enter a valid mobile number.');
  const code = String(crypto.randomInt(100000, 1000000));
  await q(
    `INSERT INTO otps(phone, code, expires_at, attempts) VALUES ($1,$2,NOW() + INTERVAL '10 minutes',0)
     ON CONFLICT (phone) DO UPDATE SET code=EXCLUDED.code, expires_at=EXCLUDED.expires_at, attempts=0`,
    [phone, code],
  );
  console.log(`[otp] ${phone} -> ${code}`);
  // No SMS provider is configured; in demo mode the code is returned so the flow can be tested.
  res.json({ sent: true, ...(OTP_DEMO ? { demoCode: code } : {}) });
}));

app.post('/api/auth/phone/verify', wrap(async (req, res) => {
  const phone = normPhone(req.body.phone);
  const code = String(req.body.code || '');
  const row = await one('SELECT * FROM otps WHERE phone=$1', [phone]);
  if (!row || new Date(row.expires_at) < new Date() || row.code !== code || row.attempts >= 5) {
    if (row) await q('UPDATE otps SET attempts=attempts+1 WHERE phone=$1', [phone]);
    return bad(res, 400, "That code didn't match. Try again.");
  }
  await q('DELETE FROM otps WHERE phone=$1', [phone]);
  let user = await one('SELECT * FROM users WHERE phone=$1', [phone]);
  if (!user) user = await one('INSERT INTO users(phone) VALUES ($1) RETURNING *', [phone]);
  setSession(res, user);
  res.json({ user: publicUser(user) });
}));

app.post('/api/auth/forgot', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const user = await one('SELECT id FROM users WHERE email=$1', [email]);
  let demoLink;
  if (user) {
    const token = crypto.randomBytes(24).toString('hex');
    await q("INSERT INTO reset_tokens(token, user_id, expires_at) VALUES ($1,$2,NOW() + INTERVAL '1 hour')", [token, user.id]);
    demoLink = `/reset-password?token=${token}`;
    console.log(`[reset] ${email} -> ${demoLink}`);
  }
  res.json({ sent: true, ...(OTP_DEMO && demoLink ? { demoLink } : {}) });
}));

app.post('/api/auth/reset', wrap(async (req, res) => {
  const { token, password } = req.body;
  if (!PASSWORD_RE.test(String(password || ''))) return bad(res, 400, 'Password must be 8+ characters and include a letter, a number, and a symbol.');
  const row = await one('SELECT * FROM reset_tokens WHERE token=$1 AND expires_at > NOW()', [token]);
  if (!row) return bad(res, 400, 'This reset link has expired. Request a new one.');
  await q('UPDATE users SET password_hash=$1 WHERE id=$2', [await bcrypt.hash(password, 10), row.user_id]);
  await q('DELETE FROM reset_tokens WHERE user_id=$1', [row.user_id]);
  const user = await one('SELECT * FROM users WHERE id=$1', [row.user_id]);
  setSession(res, user);
  res.json({ user: publicUser(user) });
}));

app.post('/api/auth/logout', (req, res) => { res.clearCookie('session'); res.json({ ok: true }); });

app.get('/api/me', auth, (req, res) => res.json({ user: publicUser(req.user) }));

// ---------- profile & website ----------
function suggestions(base) {
  const b = base.replace(/[^a-z0-9._]/g, '');
  return [`${b}.creates`, `${b}_k`, `its${b}`, `${b}.official`, `${b}${Math.floor(Math.random() * 90 + 10)}`];
}

app.get('/api/username-available', auth, wrap(async (req, res) => {
  const u = String(req.query.u || '').trim().toLowerCase();
  if (!USERNAME_RE.test(u)) return res.json({ available: false, invalid: true, suggestions: [] });
  const taken = await one('SELECT id FROM users WHERE username=$1 AND id<>$2', [u, req.user.id]);
  if (!taken) return res.json({ available: true });
  const sugg = [];
  for (const s of suggestions(u)) {
    if (sugg.length >= 3) break;
    if (!(await one('SELECT id FROM users WHERE username=$1', [s]))) sugg.push(s);
  }
  res.json({ available: false, suggestions: sugg });
}));

app.put('/api/profile', auth, wrap(async (req, res) => {
  const firstName = String(req.body.firstName || '').trim();
  const lastName = String(req.body.lastName || '').trim();
  const username = String(req.body.username || '').trim().toLowerCase();
  const avatar = req.body.avatar;
  if (!avatar) return bad(res, 400, 'A profile photo is required', { field: 'avatar' });
  if (typeof avatar !== 'string' || !/^data:image\/(png|jpe?g|webp);base64,/.test(avatar) || avatar.length > 5.5e6) {
    return bad(res, 400, 'This file is too large. Please use a PNG or JPG under 5MB.', { field: 'avatar' });
  }
  if (!firstName) return bad(res, 400, 'Please enter your first name.', { field: 'firstName' });
  if (!USERNAME_RE.test(username)) return bad(res, 400, 'Use 3–30 lowercase letters, numbers, dots or underscores.', { field: 'username' });
  const taken = await one('SELECT id FROM users WHERE username=$1 AND id<>$2', [username, req.user.id]);
  if (taken) {
    const sugg = [];
    for (const s of suggestions(`${username}`)) { if (sugg.length < 3 && !(await one('SELECT id FROM users WHERE username=$1', [s]))) sugg.push(s); }
    return bad(res, 409, 'This username is already taken.', { field: 'username', suggestions: sugg });
  }
  const user = await one(
    'UPDATE users SET first_name=$1, last_name=$2, username=$3, avatar=$4 WHERE id=$5 RETURNING *',
    [firstName, lastName, username, avatar, req.user.id],
  );
  await getAvailability(user.id);
  await seedDemoBookings(user.id);
  await seedExtras(user.id);
  res.json({ user: publicUser(user) });
}));

app.put('/api/website', auth, wrap(async (req, res) => {
  const color = ['purple', 'charcoal', 'orange', 'red'].includes(req.body.color) ? req.body.color : 'purple';
  const font = ['Geist', 'Figtree', 'DM Sans', 'Urbanist'].includes(req.body.font) ? req.body.font : 'Geist';
  const user = await one('UPDATE users SET site_color=$1, site_font=$2, onboarded=true WHERE id=$3 RETURNING *', [color, font, req.user.id]);
  res.json({ user: publicUser(user) });
}));

// ---------- availability ----------
app.get('/api/availability', auth, wrap(async (req, res) => {
  res.json(await getAvailability(req.user.id));
}));

function validWeekly(w) {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  if (!w || typeof w !== 'object') return false;
  for (const d of days) {
    const v = w[d];
    if (!v || !Array.isArray(v.slots)) return false;
    const sorted = [...v.slots].map(([a, b]) => [toMin(a), toMin(b)]).sort((x, y) => x[0] - y[0]);
    for (let i = 0; i < sorted.length; i++) {
      if (!(sorted[i][1] > sorted[i][0])) return false;
      if (i && sorted[i][0] < sorted[i - 1][1]) return false;
    }
  }
  return true;
}

app.put('/api/availability', auth, wrap(async (req, res) => {
  const cur = await getAvailability(req.user.id);
  const next = {
    timezone: req.body.timezone || cur.timezone,
    weekly: req.body.weekly || cur.weekly,
    unavailable: req.body.unavailable || cur.unavailable,
    rules: req.body.rules || cur.rules,
    pricing: req.body.pricing || cur.pricing,
  };
  try { new Intl.DateTimeFormat('en', { timeZone: next.timezone }); } catch { return bad(res, 400, 'Unknown timezone'); }
  if (!validWeekly(next.weekly)) return bad(res, 400, 'Some time slots overlap or end before they start.');
  for (const k of Object.keys(next.weekly)) {
    next.weekly[k].slots.sort((a, b) => toMin(a[0]) - toMin(b[0]));
  }
  await q(
    `UPDATE availability SET timezone=$1, weekly=$2, unavailable=$3, rules=$4, pricing=$5, configured=true, updated_at=NOW() WHERE user_id=$6`,
    [next.timezone, JSON.stringify(next.weekly), JSON.stringify(next.unavailable), JSON.stringify(next.rules), JSON.stringify(next.pricing), req.user.id],
  );
  res.json(await getAvailability(req.user.id));
}));

// ---------- bookings (creator) ----------
app.get('/api/bookings', auth, wrap(async (req, res) => {
  const [rows, availNow] = await Promise.all([
    all('SELECT * FROM bookings WHERE creator_id=$1 ORDER BY starts_at ASC', [req.user.id]),
    getAvailability(req.user.id),
  ]);
  const now = Date.now();
  // Expire stale requests (one statement).
  const stale = rows.filter((b) => b.status === 'pending' && expiryFor(b).getTime() < now);
  if (stale.length) {
    stale.forEach((b) => { b.status = 'expired'; });
    await q("UPDATE bookings SET status='expired' WHERE id = ANY($1::int[])", [stale.map((b) => b.id)]);
  }
  const list = rows.map(bookingDto);
  const pending = list.filter((b) => b.status === 'pending');
  const upcoming = list.filter((b) => b.status === 'accepted' && new Date(b.startsAt).getTime() + b.duration * 60000 > now);
  const past = list.filter((b) => !pending.includes(b) && !upcoming.includes(b)).reverse();
  const tz = availNow.timezone;
  const nowP = zonedParts(new Date(), tz);
  const monthKey = nowP.ymd.slice(0, 7);
  const prevMonth = (() => { const [y, m] = monthKey.split('-').map(Number); const d = new Date(Date.UTC(y, m - 2, 1)); return d.toISOString().slice(0, 7); })();
  const earned = (key) => list.filter((b) => b.status === 'accepted' && zonedParts(new Date(b.startsAt), tz).ymd.slice(0, 7) === key).reduce((s, b) => s + b.price, 0);
  const weekEnd = now + 7 * 24 * 3600e3;
  const accepted = list.filter((b) => b.status === 'accepted');
  const weekAgo = now - 7 * 24 * 3600e3;
  const stats = {
    liveStreams: 0,
    videoCalls: accepted.filter((b) => b.callType === 'video').length,
    audioCalls: accepted.filter((b) => b.callType === 'voice').length,
    totalBookings: list.filter((b) => b.status !== 'declined').length,
    newThisWeek: {
      video: accepted.filter((b) => b.callType === 'video' && new Date(b.createdAt).getTime() > weekAgo).length,
      voice: accepted.filter((b) => b.callType === 'voice' && new Date(b.createdAt).getTime() > weekAgo).length,
      total: list.filter((b) => new Date(b.createdAt).getTime() > weekAgo).length,
    },
    needsResponse: pending.length,
    needsFromFans: pending.filter((b) => b.kind === 'fan').length,
    needsFromBrands: pending.filter((b) => b.kind === 'brand').length,
    upcomingThisWeek: upcoming.filter((b) => new Date(b.startsAt).getTime() < weekEnd).length,
    earnedThisMonth: earned(monthKey),
    earnedLastMonth: earned(prevMonth),
    monthKey,
  };
  res.json({ pending, upcoming, past: past.slice(0, 30), stats, timezone: tz });
}));

async function ownBooking(req, res) {
  const b = await one('SELECT * FROM bookings WHERE id=$1 AND creator_id=$2', [req.params.id, req.user.id]);
  if (!b) { bad(res, 404, 'Booking not found'); return null; }
  return b;
}

app.post('/api/bookings/:id/accept', auth, wrap(async (req, res) => {
  const b = await ownBooking(req, res); if (!b) return;
  if (b.status !== 'pending') return bad(res, 400, 'This request is no longer pending.');
  await q("UPDATE bookings SET status='accepted' WHERE id=$1", [b.id]);
  // Other pending requests at the same time lose the slot.
  await q("UPDATE bookings SET status='declined', decline_reason='Slot taken' WHERE creator_id=$1 AND status='pending' AND starts_at=$2 AND id<>$3", [req.user.id, b.starts_at, b.id]);
  res.json({ booking: bookingDto({ ...b, status: 'accepted' }) });
}));

app.post('/api/bookings/:id/decline', auth, wrap(async (req, res) => {
  const b = await ownBooking(req, res); if (!b) return;
  if (!['pending', 'accepted'].includes(b.status)) return bad(res, 400, 'This booking can no longer be declined.');
  const reason = String(req.body.reason || '').slice(0, 100);
  const message = String(req.body.message || '').slice(0, 300);
  const nextStatus = b.status === 'accepted' ? 'cancelled' : 'declined';
  await q('UPDATE bookings SET status=$1, decline_reason=$2, decline_message=$3 WHERE id=$4', [nextStatus, reason, message, b.id]);
  if (message || req.body.sendLink) {
    const t = await one('SELECT id FROM threads WHERE creator_id=$1 AND (fan_name=$2 OR lower(fan_email)=lower($3)) LIMIT 1', [req.user.id, b.fan_name, b.fan_email || '']);
    const text = [message, req.body.sendLink ? `Pick another time here: /book/${req.user.username}` : ''].filter(Boolean).join('\n\n');
    if (t) {
      await q('INSERT INTO messages(thread_id, sender, body) VALUES ($1,$2,$3)', [t.id, 'creator', text]);
      await q('UPDATE threads SET last_at=NOW() WHERE id=$1', [t.id]);
    }
  }
  res.json({ booking: bookingDto({ ...b, status: nextStatus }), refunded: b.price, previousStatus: b.status });
}));

app.post('/api/bookings/:id/undo', auth, wrap(async (req, res) => {
  const b = await ownBooking(req, res); if (!b) return;
  const prev = req.body.previousStatus === 'accepted' ? 'accepted' : 'pending';
  await q('UPDATE bookings SET status=$1, decline_reason=NULL, decline_message=NULL WHERE id=$2', [prev, b.id]);
  res.json({ ok: true });
}));

app.post('/api/bookings/cancel-all', auth, wrap(async (req, res) => {
  const r = await q("UPDATE bookings SET status='cancelled', decline_reason='Cancelled by creator' WHERE creator_id=$1 AND status='accepted' AND starts_at > NOW() RETURNING id, price", [req.user.id]);
  res.json({ cancelled: r.rows.length, refunded: r.rows.reduce((s, x) => s + x.price, 0) });
}));

// ---------- public booking page ----------
async function computeSlots(user, avail, ymd, duration) {
  const tz = avail.timezone;
  const date = zonedToUtc(ymd, '12:00', tz);
  const wd = zonedParts(date, tz).weekday;
  const day = avail.weekly[wd];
  if (!day || !day.on) return [];
  if ((avail.unavailable || []).some((u) => ymd >= u.from && ymd <= u.to)) return [];
  const now = Date.now();
  const minStart = now + (avail.rules?.noticeHours ?? 24) * 3600e3;
  const maxStart = now + (avail.rules?.bookUpToDays ?? 30) * 24 * 3600e3;
  const gap = (avail.rules?.breakMin ?? 15) * 60000;
  const taken = await all("SELECT starts_at, duration FROM bookings WHERE creator_id=$1 AND status IN ('pending','accepted') AND starts_at BETWEEN $2 AND $3",
    [user.id, new Date(date.getTime() - 36 * 3600e3), new Date(date.getTime() + 36 * 3600e3)]);
  const out = [];
  for (const [a, b] of day.slots) {
    for (let m = toMin(a); m + duration <= toMin(b); m += 30) {
      const start = zonedToUtc(ymd, fromMin(m), tz);
      const s = start.getTime(); const e = s + duration * 60000;
      if (s < minStart || s > maxStart) continue;
      const clash = taken.some((t) => {
        const ts = new Date(t.starts_at).getTime(); const te = ts + t.duration * 60000;
        return s < te + gap && ts < e + gap;
      });
      out.push({ time: fromMin(m), startsAt: start.toISOString(), available: !clash });
    }
  }
  return out;
}

app.get('/api/public/:username', wrap(async (req, res) => {
  const user = await one('SELECT * FROM users WHERE username=$1', [String(req.params.username).toLowerCase()]);
  if (!user) return bad(res, 404, 'Creator not found');
  const avail = await getAvailability(user.id);
  res.json({
    creator: { firstName: user.first_name, lastName: user.last_name, username: user.username, avatar: user.avatar, siteColor: user.site_color, siteFont: user.site_font },
    timezone: avail.timezone, pricing: avail.pricing, rules: avail.rules, weekly: avail.weekly,
    unavailable: avail.unavailable.map(({ from, to }) => ({ from, to })),
    today: zonedParts(new Date(), avail.timezone).ymd,
  });
}));

app.get('/api/public/:username/slots', wrap(async (req, res) => {
  const user = await one('SELECT * FROM users WHERE username=$1', [String(req.params.username).toLowerCase()]);
  if (!user) return bad(res, 404, 'Creator not found');
  const avail = await getAvailability(user.id);
  const ymd = String(req.query.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return bad(res, 400, 'Invalid date');
  res.json({ slots: await computeSlots(user, avail, ymd, Number(req.query.duration) || 30) });
}));

app.post('/api/public/:username/book', wrap(async (req, res) => {
  const user = await one('SELECT * FROM users WHERE username=$1', [String(req.params.username).toLowerCase()]);
  if (!user) return bad(res, 404, 'Creator not found');
  const avail = await getAvailability(user.id);
  const { name, email, handle, message, callType, duration, date, time, kind } = req.body;
  if (!String(name || '').trim()) return bad(res, 400, 'Please enter your name.');
  if (!EMAIL_RE.test(String(email || ''))) return bad(res, 400, 'Please enter a valid email address.');
  const type = callType === 'voice' ? 'voice' : 'video';
  const opt = avail.pricing?.[type]?.options?.find((o) => o.duration === Number(duration));
  if (!avail.pricing?.[type]?.enabled || !opt) return bad(res, 400, 'That call option is not available.');
  const slots = await computeSlots(user, avail, String(date), opt.duration);
  const slot = slots.find((s) => s.time === time && s.available);
  if (!slot) return bad(res, 409, 'That time was just taken. Please pick another slot.');
  const prior = await one("SELECT COUNT(*)::int AS n FROM bookings WHERE creator_id=$1 AND lower(fan_email)=lower($2) AND status='accepted'", [user.id, email]);
  const b = await one(
    `INSERT INTO bookings(creator_id, fan_name, fan_handle, fan_email, kind, call_type, duration, price, starts_at, message, status, prior_calls, fan_since)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'pending',$11,$12) RETURNING *`,
    [user.id, String(name).trim(), handle ? `@${String(handle).replace(/^@/, '')}` : null, email, kind === 'brand' ? 'brand' : 'fan', type, opt.duration, opt.price, slot.startsAt, String(message || '').slice(0, 500), prior.n,
      new Date().toLocaleString('en-US', { month: 'short', year: 'numeric' })],
  );
  if (String(message || '').trim()) {
    await addIncoming(user.id, { name: String(name).trim(), handle: b.fan_handle, email, kind: b.kind }, String(message).trim().slice(0, 500));
  }
  res.json({ booking: bookingDto(b) });
}));

mountExtra(app, auth, wrap);

app.get('/api/health', wrap(async (req, res) => { await q('SELECT 1'); res.json({ ok: true }); }));

// ---------- static frontend ----------
const dist = path.resolve(__dirname, '../dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

await initDb();
await migrateExtra();
app.listen(PORT, () => console.log(`Creators.app listening on :${PORT}`));
