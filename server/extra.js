// APIs for the rest of the creator dashboard: home summary, messages, DM automation,
// scheduled posts, brand deals, wallet, analytics and Learn & Earn progress.
import { q, one, all } from './db.js';

const bad = (res, status, error) => res.status(status).json({ error });
const str = (v, max = 500) => String(v ?? '').trim().slice(0, max);

export async function migrateExtra() {
  const stmts = [
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS extras_seeded BOOLEAN DEFAULT FALSE`,
    `CREATE TABLE IF NOT EXISTS threads (
      id SERIAL PRIMARY KEY, creator_id INT REFERENCES users(id) ON DELETE CASCADE,
      fan_name TEXT NOT NULL, fan_handle TEXT, fan_email TEXT, kind TEXT DEFAULT 'fan',
      unread INT DEFAULT 0, last_at TIMESTAMPTZ DEFAULT NOW(), created_at TIMESTAMPTZ DEFAULT NOW())`,
    `CREATE TABLE IF NOT EXISTS messages (
      id SERIAL PRIMARY KEY, thread_id INT REFERENCES threads(id) ON DELETE CASCADE,
      sender TEXT NOT NULL, body TEXT NOT NULL, auto BOOLEAN DEFAULT FALSE, created_at TIMESTAMPTZ DEFAULT NOW())`,
    `CREATE TABLE IF NOT EXISTS automations (
      id SERIAL PRIMARY KEY, creator_id INT REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL, keywords TEXT NOT NULL, reply TEXT NOT NULL, channel TEXT DEFAULT 'instagram',
      enabled BOOLEAN DEFAULT TRUE, runs INT DEFAULT 0, created_at TIMESTAMPTZ DEFAULT NOW())`,
    `CREATE TABLE IF NOT EXISTS posts (
      id SERIAL PRIMARY KEY, creator_id INT REFERENCES users(id) ON DELETE CASCADE,
      caption TEXT NOT NULL, platform TEXT DEFAULT 'instagram', format TEXT DEFAULT 'post',
      scheduled_at TIMESTAMPTZ, status TEXT DEFAULT 'scheduled', created_at TIMESTAMPTZ DEFAULT NOW())`,
    `CREATE TABLE IF NOT EXISTS deals (
      id SERIAL PRIMARY KEY, creator_id INT REFERENCES users(id) ON DELETE CASCADE,
      brand TEXT NOT NULL, contact TEXT, deliverable TEXT, amount INT DEFAULT 0, barter BOOLEAN DEFAULT FALSE,
      stage TEXT DEFAULT 'new', due_date DATE, notes TEXT, created_at TIMESTAMPTZ DEFAULT NOW())`,
    `CREATE TABLE IF NOT EXISTS payouts (
      id SERIAL PRIMARY KEY, creator_id INT REFERENCES users(id) ON DELETE CASCADE,
      amount INT NOT NULL, method TEXT, status TEXT DEFAULT 'processing', created_at TIMESTAMPTZ DEFAULT NOW())`,
    `CREATE TABLE IF NOT EXISTS lesson_progress (
      user_id INT REFERENCES users(id) ON DELETE CASCADE, lesson_id TEXT NOT NULL,
      completed_at TIMESTAMPTZ DEFAULT NOW(), PRIMARY KEY (user_id, lesson_id))`,
  ];
  for (const s of stmts) await q(s);
}

const ago = (h) => new Date(Date.now() - h * 3600e3);
const ahead = (h) => new Date(Date.now() + h * 3600e3);

// Sample content so a new creator can explore every section.
const seeding = new Map();
const seededUsers = new Set();
export function seedExtras(userId) {
  if (seededUsers.has(userId)) return Promise.resolve();
  if (!seeding.has(userId)) {
    seeding.set(userId, doSeed(userId).then(() => { seededUsers.add(userId); }).finally(() => seeding.delete(userId)));
  }
  return seeding.get(userId);
}

async function doSeed(userId) {
  const claimed = await one('UPDATE users SET extras_seeded=true WHERE id=$1 AND extras_seeded IS NOT TRUE RETURNING id', [userId]);
  if (!claimed) return;

  // A few months of completed calls so Analytics and Wallet have history.
  const past = [
    ['Isha Verma', 'video', 30, 1500, 150], ['Arjun Nair', 'voice', 15, 800, 140], ['Meera Iyer', 'video', 30, 1500, 125],
    ['Kabir Singh', 'video', 30, 1500, 110], ['Rohan Mehta', 'voice', 15, 800, 96], ['Sana Khan', 'video', 30, 1500, 88],
    ['Isha Verma', 'video', 30, 1500, 70], ['Dev Patel', 'voice', 30, 1200, 64], ['Meera Iyer', 'video', 30, 1500, 52],
    ['Kabir Singh', 'video', 15, 900, 41], ['Ananya Rao', 'voice', 15, 800, 33], ['Sana Khan', 'video', 30, 1500, 24],
  ];
  for (const [name, type, dur, price, daysAgo] of past) {
    const at = new Date(Date.now() - daysAgo * 864e5);
    at.setUTCHours(11, 30, 0, 0);
    await q(`INSERT INTO bookings(creator_id, fan_name, fan_handle, kind, call_type, duration, price, starts_at, status, created_at, is_demo)
      VALUES ($1,$2,$3,'fan',$4,$5,$6,$7,'accepted',$8,true)`, [userId, name, `@${name.split(' ')[0].toLowerCase()}`, type, dur, price, at, new Date(at.getTime() - 3 * 864e5)]);
  }
  await q("INSERT INTO bookings(creator_id, fan_name, fan_handle, kind, call_type, duration, price, starts_at, status, decline_reason, created_at, is_demo) VALUES ($1,'Rahul Jain','@rahul.j','fan','video',30,1500,$2,'declined','Fully booked this week',$3,true)",
    [userId, new Date(Date.now() - 20 * 864e5), new Date(Date.now() - 22 * 864e5)]);

  const threads = [
    ['Priya Sharma', '@priya.wellness', 'fan', 1, [['fan', 'Hi! I just booked a video call for Thursday — excited to chat about my morning routine 🙏', 3], ['fan', 'Also, do you have any reading recommendations before the call?', 2]]],
    ['Zomato', '@zomato', 'brand', 1, [['fan', 'Hey! Loved your recent reels. We are launching a new healthy menu and would love a 3-reel series. What is your rate card?', 5]]],
    ['Kabir Singh', '@kabir.runs', 'fan', 0, [['fan', 'See you today for our call!', 26], ['creator', 'Looking forward to it, Kabir. Bring your training log!', 25]]],
    ['Ananya Rao', '@ananya.reads', 'fan', 0, [['fan', 'Thank you for accepting my request ✨', 40], ['creator', 'Of course! Talk soon.', 39]]],
    ['Lenskart', '@lenskart', 'brand', 0, [['fan', 'Following up on the eyewear collab — can we lock the posting date?', 60], ['creator', 'Sure, sharing dates by Friday.', 58]]],
  ];
  for (const [name, handle, kind, unread, msgs] of threads) {
    const last = msgs[msgs.length - 1][2];
    const t = await one('INSERT INTO threads(creator_id, fan_name, fan_handle, kind, unread, last_at) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
      [userId, name, handle, kind, unread, ago(last)]);
    for (const [sender, body, h] of msgs) await q('INSERT INTO messages(thread_id, sender, body, created_at) VALUES ($1,$2,$3,$4)', [t.id, sender, body, ago(h)]);
  }

  const autos = [
    ['Booking link', 'book, call, consult, session', "Hey! 👋 You can book a 1:1 call with me here — pick any open slot and I'll confirm it.", 'instagram', true, 42],
    ['Collab enquiries', 'collab, sponsor, brand, partnership', 'Thanks for reaching out! Please share your brief, budget and timeline and I will get back within 48 hours.', 'instagram', true, 17],
    ['Price list', 'price, rate, cost, charges', 'My current rates: video call ₹1,500 (30 min), voice call ₹800 (15 min).', 'whatsapp', false, 6],
  ];
  for (const a of autos) await q('INSERT INTO automations(creator_id, name, keywords, reply, channel, enabled, runs) VALUES ($1,$2,$3,$4,$5,$6,$7)', [userId, ...a]);

  const posts = [
    ['5 slow-morning habits that changed my week ☀️ #slowliving', 'instagram', 'reel', ahead(20), 'scheduled'],
    ['Live Q&A this Sunday — drop your questions below 👇', 'instagram', 'story', ahead(44), 'scheduled'],
    ['Studio tour + what is in my yoga bag', 'youtube', 'video', ahead(96), 'scheduled'],
    ['Thread: what nobody tells you about your first year as a teacher', 'x', 'post', null, 'draft'],
    ['Sunday market haul 🧺', 'instagram', 'post', ago(30), 'published'],
  ];
  for (const p of posts) await q('INSERT INTO posts(creator_id, caption, platform, format, scheduled_at, status) VALUES ($1,$2,$3,$4,$5,$6)', [userId, ...p]);

  const day = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
  const deals = [
    ['Zomato', 'partnerships@zomato.example', '3 Instagram reels — healthy menu launch', 45000, false, 'new', day(14)],
    ['Lenskart', 'collabs@lenskart.example', '1 reel + 2 stories', 28000, false, 'negotiating', day(10)],
    ['Mamaearth', 'collabs@mamaearth.example', 'Winter skincare reel', 32000, false, 'active', day(6)],
    ['Decathlon', 'creators@decathlon.example', 'Yoga mat review (product exchange)', 0, true, 'active', day(9)],
    ['Nykaa', 'influence@nykaa.example', '2 reels — festive edit', 38000, false, 'completed', day(-12)],
    ['boAt', 'creators@boat.example', 'Earbuds unboxing reel', 22000, false, 'completed', day(-75)],
    ['Myntra', 'collabs@myntra.example', 'Activewear lookbook', 30000, false, 'completed', day(-120)],
  ];
  for (const d of deals) await q('INSERT INTO deals(creator_id, brand, contact, deliverable, amount, barter, stage, due_date) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [userId, ...d]);

  await q("INSERT INTO payouts(creator_id, amount, method, status, created_at) VALUES ($1, 20000, 'HDFC Bank ••4821', 'paid', $2)", [userId, ago(24 * 18)]);
}

// Apply enabled automations to an incoming fan message.
export async function runAutomations(creatorId, threadId, body) {
  const rules = await all('SELECT * FROM automations WHERE creator_id=$1 AND enabled=true ORDER BY id', [creatorId]);
  const text = body.toLowerCase();
  for (const r of rules) {
    const hit = r.keywords.split(',').map((k) => k.trim().toLowerCase()).filter(Boolean).some((k) => text.includes(k));
    if (hit) {
      await q('INSERT INTO messages(thread_id, sender, body, auto) VALUES ($1,$2,$3,true)', [threadId, 'creator', r.reply]);
      await q('UPDATE automations SET runs=runs+1 WHERE id=$1', [r.id]);
      return r;
    }
  }
  return null;
}

// Record an incoming message from a fan/brand (used by the public booking page).
export async function addIncoming(creatorId, { name, handle, email, kind }, body) {
  let t = email ? await one('SELECT * FROM threads WHERE creator_id=$1 AND lower(fan_email)=lower($2)', [creatorId, email]) : null;
  if (!t) t = await one('SELECT * FROM threads WHERE creator_id=$1 AND fan_name=$2', [creatorId, name]);
  if (!t) t = await one('INSERT INTO threads(creator_id, fan_name, fan_handle, fan_email, kind) VALUES ($1,$2,$3,$4,$5) RETURNING *', [creatorId, name, handle, email, kind || 'fan']);
  await q('INSERT INTO messages(thread_id, sender, body) VALUES ($1,$2,$3)', [t.id, 'fan', body]);
  await q('UPDATE threads SET unread=unread+1, last_at=NOW() WHERE id=$1', [t.id]);
  await runAutomations(creatorId, t.id, body);
  return t;
}

const monthKey = (d) => new Date(d).toISOString().slice(0, 7);

async function walletFor(userId) {
  const now = Date.now();
  const [bookings, deals, payouts] = await Promise.all([
    all("SELECT * FROM bookings WHERE creator_id=$1 AND status='accepted'", [userId]),
    all('SELECT * FROM deals WHERE creator_id=$1', [userId]),
    all('SELECT * FROM payouts WHERE creator_id=$1 ORDER BY created_at DESC', [userId]),
  ]);
  const done = bookings.filter((b) => new Date(b.starts_at).getTime() + b.duration * 60000 < now);
  const upcoming = bookings.filter((b) => !done.includes(b));
  const earnedCalls = done.reduce((s, b) => s + b.price, 0);
  const earnedDeals = deals.filter((d) => d.stage === 'completed').reduce((s, d) => s + d.amount, 0);
  const paid = payouts.filter((p) => p.status !== 'failed').reduce((s, p) => s + p.amount, 0);
  const tx = [
    ...done.map((b) => ({ id: `b${b.id}`, type: 'call', title: `${b.call_type === 'video' ? 'Video' : 'Voice'} call · ${b.fan_name}`, amount: b.price, date: b.starts_at, status: 'cleared' })),
    ...deals.filter((d) => d.stage === 'completed').map((d) => ({ id: `d${d.id}`, type: 'deal', title: `Brand deal · ${d.brand}`, amount: d.amount, date: d.due_date || d.created_at, status: 'cleared' })),
    ...payouts.map((p) => ({ id: `p${p.id}`, type: 'payout', title: `Payout to ${p.method}`, amount: -p.amount, date: p.created_at, status: p.status })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date));
  return {
    available: earnedCalls + earnedDeals - paid,
    pending: upcoming.reduce((s, b) => s + b.price, 0) + deals.filter((d) => d.stage === 'active').reduce((s, d) => s + d.amount, 0),
    lifetime: earnedCalls + earnedDeals,
    paidOut: paid,
    earnedCalls, earnedDeals, transactions: tx,
  };
}

export function mountExtra(app, auth, wrap) {
  const seeded = (fn) => wrap(async (req, res) => { await seedExtras(req.user.id); return fn(req, res); });

  // ----- summary for sidebar badges + home -----
  app.get('/api/summary', auth, seeded(async (req, res) => {
    const uid = req.user.id;
    const [unread, brandReq, newDeals, nextPosts, recentThreads, wallet, autos] = await Promise.all([
      one('SELECT COALESCE(SUM(unread),0)::int AS n FROM threads WHERE creator_id=$1', [uid]),
      one("SELECT COUNT(*)::int AS n FROM bookings WHERE creator_id=$1 AND kind='brand' AND status='pending'", [uid]),
      one("SELECT COUNT(*)::int AS n FROM deals WHERE creator_id=$1 AND stage IN ('new','negotiating')", [uid]),
      all("SELECT * FROM posts WHERE creator_id=$1 AND status='scheduled' AND scheduled_at > NOW() ORDER BY scheduled_at LIMIT 3", [uid]),
      all(`SELECT t.*, (SELECT body FROM messages m WHERE m.thread_id=t.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_body
        FROM threads t WHERE creator_id=$1 ORDER BY last_at DESC LIMIT 4`, [uid]),
      walletFor(uid),
      one('SELECT COUNT(*) FILTER (WHERE enabled)::int AS active, COALESCE(SUM(runs),0)::int AS runs FROM automations WHERE creator_id=$1', [uid]),
    ]);
    res.json({
      badges: { messages: unread.n, brands: brandReq.n + newDeals.n },
      nextPosts, recentThreads, wallet: { available: wallet.available, pending: wallet.pending }, automations: autos,
    });
  }));

  // ----- messages -----
  app.get('/api/threads', auth, seeded(async (req, res) => {
    res.json({ threads: await all(`SELECT t.*, (SELECT body FROM messages m WHERE m.thread_id=t.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_body
      FROM threads t WHERE creator_id=$1 ORDER BY last_at DESC`, [req.user.id]) });
  }));
  app.get('/api/threads/:id', auth, wrap(async (req, res) => {
    const t = await one('SELECT * FROM threads WHERE id=$1 AND creator_id=$2', [req.params.id, req.user.id]);
    if (!t) return bad(res, 404, 'Conversation not found');
    await q('UPDATE threads SET unread=0 WHERE id=$1', [t.id]);
    res.json({ thread: { ...t, unread: 0 }, messages: await all('SELECT * FROM messages WHERE thread_id=$1 ORDER BY created_at, id', [t.id]) });
  }));
  app.post('/api/threads/:id/messages', auth, wrap(async (req, res) => {
    const t = await one('SELECT * FROM threads WHERE id=$1 AND creator_id=$2', [req.params.id, req.user.id]);
    if (!t) return bad(res, 404, 'Conversation not found');
    const body = str(req.body.body, 2000);
    if (!body) return bad(res, 400, 'Write a message first.');
    const m = await one('INSERT INTO messages(thread_id, sender, body) VALUES ($1,$2,$3) RETURNING *', [t.id, 'creator', body]);
    await q('UPDATE threads SET last_at=NOW() WHERE id=$1', [t.id]);
    res.json({ message: m });
  }));
  app.delete('/api/threads/:id', auth, wrap(async (req, res) => {
    await q('DELETE FROM threads WHERE id=$1 AND creator_id=$2', [req.params.id, req.user.id]);
    res.json({ ok: true });
  }));

  // ----- DM automation -----
  app.get('/api/automations', auth, seeded(async (req, res) => {
    res.json({ automations: await all('SELECT * FROM automations WHERE creator_id=$1 ORDER BY id', [req.user.id]) });
  }));
  const autoBody = (b) => ({ name: str(b.name, 80), keywords: str(b.keywords, 300), reply: str(b.reply, 1000), channel: ['instagram', 'whatsapp', 'email'].includes(b.channel) ? b.channel : 'instagram' });
  app.post('/api/automations', auth, wrap(async (req, res) => {
    const a = autoBody(req.body);
    if (!a.name || !a.keywords || !a.reply) return bad(res, 400, 'Add a name, at least one keyword and a reply.');
    res.json({ automation: await one('INSERT INTO automations(creator_id, name, keywords, reply, channel) VALUES ($1,$2,$3,$4,$5) RETURNING *', [req.user.id, a.name, a.keywords, a.reply, a.channel]) });
  }));
  app.put('/api/automations/:id', auth, wrap(async (req, res) => {
    const cur = await one('SELECT * FROM automations WHERE id=$1 AND creator_id=$2', [req.params.id, req.user.id]);
    if (!cur) return bad(res, 404, 'Automation not found');
    const a = { ...cur, ...autoBody({ ...cur, ...req.body }), enabled: req.body.enabled ?? cur.enabled };
    if (!a.name || !a.keywords || !a.reply) return bad(res, 400, 'Add a name, at least one keyword and a reply.');
    res.json({ automation: await one('UPDATE automations SET name=$1, keywords=$2, reply=$3, channel=$4, enabled=$5 WHERE id=$6 RETURNING *', [a.name, a.keywords, a.reply, a.channel, !!a.enabled, cur.id]) });
  }));
  app.delete('/api/automations/:id', auth, wrap(async (req, res) => {
    await q('DELETE FROM automations WHERE id=$1 AND creator_id=$2', [req.params.id, req.user.id]);
    res.json({ ok: true });
  }));
  app.post('/api/automations/test', auth, wrap(async (req, res) => {
    const text = str(req.body.text, 500).toLowerCase();
    const rules = await all('SELECT * FROM automations WHERE creator_id=$1 AND enabled=true ORDER BY id', [req.user.id]);
    const hit = rules.find((r) => r.keywords.split(',').map((k) => k.trim().toLowerCase()).filter(Boolean).some((k) => text.includes(k)));
    res.json({ match: hit || null });
  }));

  // ----- scheduled posts -----
  app.get('/api/posts', auth, seeded(async (req, res) => {
    await q("UPDATE posts SET status='published' WHERE creator_id=$1 AND status='scheduled' AND scheduled_at < NOW()", [req.user.id]);
    res.json({ posts: await all('SELECT * FROM posts WHERE creator_id=$1 ORDER BY scheduled_at NULLS LAST, id', [req.user.id]) });
  }));
  const postBody = (b) => {
    const status = ['scheduled', 'draft'].includes(b.status) ? b.status : 'scheduled';
    const when = b.scheduledAt ? new Date(b.scheduledAt) : null;
    return {
      caption: str(b.caption, 2200), platform: ['instagram', 'youtube', 'x', 'linkedin'].includes(b.platform) ? b.platform : 'instagram',
      format: ['post', 'reel', 'story', 'video'].includes(b.format) ? b.format : 'post', status, when: when && !Number.isNaN(when.getTime()) ? when : null,
    };
  };
  const checkPost = (p) => {
    if (!p.caption) return 'Write a caption first.';
    if (p.status === 'scheduled' && !p.when) return 'Pick a date and time to schedule.';
    if (p.status === 'scheduled' && p.when.getTime() < Date.now() - 60000) return 'Pick a time in the future.';
    return null;
  };
  app.post('/api/posts', auth, wrap(async (req, res) => {
    const p = postBody(req.body); const e = checkPost(p); if (e) return bad(res, 400, e);
    res.json({ post: await one('INSERT INTO posts(creator_id, caption, platform, format, scheduled_at, status) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *', [req.user.id, p.caption, p.platform, p.format, p.when, p.status]) });
  }));
  app.put('/api/posts/:id', auth, wrap(async (req, res) => {
    const p = postBody(req.body); const e = checkPost(p); if (e) return bad(res, 400, e);
    const r = await one('UPDATE posts SET caption=$1, platform=$2, format=$3, scheduled_at=$4, status=$5 WHERE id=$6 AND creator_id=$7 RETURNING *', [p.caption, p.platform, p.format, p.when, p.status, req.params.id, req.user.id]);
    if (!r) return bad(res, 404, 'Post not found');
    res.json({ post: r });
  }));
  app.post('/api/posts/:id/publish', auth, wrap(async (req, res) => {
    const r = await one("UPDATE posts SET status='published', scheduled_at=NOW() WHERE id=$1 AND creator_id=$2 RETURNING *", [req.params.id, req.user.id]);
    if (!r) return bad(res, 404, 'Post not found');
    res.json({ post: r });
  }));
  app.delete('/api/posts/:id', auth, wrap(async (req, res) => {
    await q('DELETE FROM posts WHERE id=$1 AND creator_id=$2', [req.params.id, req.user.id]);
    res.json({ ok: true });
  }));

  // ----- brand deals -----
  const STAGES = ['new', 'negotiating', 'active', 'completed', 'declined'];
  app.get('/api/deals', auth, seeded(async (req, res) => {
    const [deals, requests] = await Promise.all([
      all('SELECT * FROM deals WHERE creator_id=$1 ORDER BY created_at DESC', [req.user.id]),
      all("SELECT * FROM bookings WHERE creator_id=$1 AND kind='brand' ORDER BY starts_at", [req.user.id]),
    ]);
    res.json({ deals, brandCalls: requests });
  }));
  const dealBody = (b) => ({
    brand: str(b.brand, 80), contact: str(b.contact, 120), deliverable: str(b.deliverable, 200),
    amount: Math.max(0, parseInt(b.amount, 10) || 0), barter: !!b.barter, stage: STAGES.includes(b.stage) ? b.stage : 'new',
    due: /^\d{4}-\d{2}-\d{2}$/.test(b.dueDate || '') ? b.dueDate : null, notes: str(b.notes, 1000),
  });
  app.post('/api/deals', auth, wrap(async (req, res) => {
    const d = dealBody(req.body);
    if (!d.brand) return bad(res, 400, 'Add the brand name.');
    if (!d.deliverable) return bad(res, 400, 'Describe the deliverables.');
    res.json({ deal: await one('INSERT INTO deals(creator_id, brand, contact, deliverable, amount, barter, stage, due_date, notes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *',
      [req.user.id, d.brand, d.contact, d.deliverable, d.amount, d.barter, d.stage, d.due, d.notes]) });
  }));
  app.put('/api/deals/:id', auth, wrap(async (req, res) => {
    const cur = await one('SELECT * FROM deals WHERE id=$1 AND creator_id=$2', [req.params.id, req.user.id]);
    if (!cur) return bad(res, 404, 'Deal not found');
    const d = dealBody({ brand: cur.brand, contact: cur.contact, deliverable: cur.deliverable, amount: cur.amount, barter: cur.barter, stage: cur.stage, dueDate: cur.due_date ? new Date(cur.due_date).toISOString().slice(0, 10) : '', notes: cur.notes, ...req.body });
    if (!d.brand || !d.deliverable) return bad(res, 400, 'Brand and deliverables are required.');
    res.json({ deal: await one('UPDATE deals SET brand=$1, contact=$2, deliverable=$3, amount=$4, barter=$5, stage=$6, due_date=$7, notes=$8 WHERE id=$9 RETURNING *',
      [d.brand, d.contact, d.deliverable, d.amount, d.barter, d.stage, d.due, d.notes, cur.id]) });
  }));
  app.delete('/api/deals/:id', auth, wrap(async (req, res) => {
    await q('DELETE FROM deals WHERE id=$1 AND creator_id=$2', [req.params.id, req.user.id]);
    res.json({ ok: true });
  }));

  // ----- wallet -----
  app.get('/api/wallet', auth, seeded(async (req, res) => { res.json(await walletFor(req.user.id)); }));
  app.post('/api/wallet/withdraw', auth, wrap(async (req, res) => {
    const amount = parseInt(req.body.amount, 10);
    const method = str(req.body.method, 60) || 'Bank account';
    const w = await walletFor(req.user.id);
    if (!amount || amount < 100) return bad(res, 400, 'The minimum withdrawal is ₹100.');
    if (amount > w.available) return bad(res, 400, 'That is more than your available balance.');
    const p = await one('INSERT INTO payouts(creator_id, amount, method, status) VALUES ($1,$2,$3,$4) RETURNING *', [req.user.id, amount, method, 'processing']);
    res.json({ payout: p });
  }));

  // ----- analytics -----
  app.get('/api/analytics', auth, seeded(async (req, res) => {
    const uid = req.user.id;
    const range = Math.min(12, Math.max(3, parseInt(req.query.months, 10) || 6));
    const [bookings, deals, posts, autos] = await Promise.all([
      all('SELECT * FROM bookings WHERE creator_id=$1', [uid]),
      all("SELECT * FROM deals WHERE creator_id=$1 AND stage='completed'", [uid]),
      all('SELECT * FROM posts WHERE creator_id=$1', [uid]),
      one('SELECT COALESCE(SUM(runs),0)::int AS runs FROM automations WHERE creator_id=$1', [uid]),
    ]);
    const months = [];
    const d = new Date(); d.setUTCDate(1);
    for (let i = range - 1; i >= 0; i--) { const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)); months.push(m.toISOString().slice(0, 7)); }
    const accepted = bookings.filter((b) => b.status === 'accepted');
    const series = months.map((m) => ({
      month: m,
      calls: accepted.filter((b) => monthKey(b.starts_at) === m).reduce((s, b) => s + b.price, 0),
      deals: deals.filter((x) => monthKey(x.due_date || x.created_at) === m).reduce((s, x) => s + x.amount, 0),
      bookings: bookings.filter((b) => monthKey(b.created_at) === m).length,
    }));
    const decided = bookings.filter((b) => ['accepted', 'declined', 'cancelled', 'expired'].includes(b.status));
    const fans = {};
    accepted.filter((b) => b.kind === 'fan').forEach((b) => { fans[b.fan_name] = fans[b.fan_name] || { name: b.fan_name, handle: b.fan_handle, calls: 0, spent: 0 }; fans[b.fan_name].calls += 1; fans[b.fan_name].spent += b.price; });
    const weekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => ({ day: w, count: 0 }));
    accepted.forEach((b) => { const i = (new Date(b.starts_at).getUTCDay() + 6) % 7; weekday[i].count += 1; });
    res.json({
      series,
      totals: {
        revenue: series.reduce((s, x) => s + x.calls + x.deals, 0),
        requests: bookings.length,
        acceptance: decided.length ? Math.round((accepted.length / decided.length) * 100) : 0,
        avgCall: accepted.length ? Math.round(accepted.reduce((s, b) => s + b.price, 0) / accepted.length) : 0,
        published: posts.filter((p) => p.status === 'published').length,
        autoReplies: autos.runs,
      },
      split: {
        video: accepted.filter((b) => b.call_type === 'video').length,
        voice: accepted.filter((b) => b.call_type === 'voice').length,
        fans: bookings.filter((b) => b.kind === 'fan').length,
        brands: bookings.filter((b) => b.kind === 'brand').length,
      },
      status: ['pending', 'accepted', 'declined', 'cancelled', 'expired'].map((s) => ({ status: s, count: bookings.filter((b) => b.status === s).length })),
      topFans: Object.values(fans).sort((a, b) => b.spent - a.spent).slice(0, 5),
      weekday,
    });
  }));

  // ----- learn & earn -----
  app.get('/api/learn', auth, wrap(async (req, res) => {
    res.json({ completed: (await all('SELECT lesson_id FROM lesson_progress WHERE user_id=$1', [req.user.id])).map((r) => r.lesson_id) });
  }));
  app.post('/api/learn/:lesson', auth, wrap(async (req, res) => {
    const id = str(req.params.lesson, 40);
    if (req.body.done === false) await q('DELETE FROM lesson_progress WHERE user_id=$1 AND lesson_id=$2', [req.user.id, id]);
    else await q('INSERT INTO lesson_progress(user_id, lesson_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, id]);
    res.json({ ok: true });
  }));
}
