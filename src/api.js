const cache = new Map();
// Last successful GET response for a path, so pages can render instantly on revisit.
export const cached = (path) => cache.get(path);

export async function api(path, { method = 'GET', body } = {}, attempt = 0) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  let data = {};
  try { data = await res.json(); } catch { /* empty */ }
  if (!res.ok && method === 'GET' && res.status >= 500 && attempt < 2) {
    await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
    return api(path, { method, body }, attempt + 1);
  }
  if (!res.ok) {
    const err = new Error(data.error || 'Something went wrong');
    Object.assign(err, data, { status: res.status });
    throw err;
  }
  if (method === 'GET') cache.set(path, data);
  else cache.clear();
  return data;
}

export const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

const DAY = 86400000;

export function fmtTime(d, tz, opts = {}) {
  return new Date(d).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz, ...opts });
}

export function fmtRange(start, mins, tz) {
  const s = new Date(start); const e = new Date(s.getTime() + mins * 60000);
  const a = fmtTime(s, tz); const b = fmtTime(e, tz);
  const [at, ap] = a.split(' '); const [bt, bp] = b.split(' ');
  return ap === bp ? `${at} – ${bt} ${bp}` : `${a} – ${b}`;
}

export function fmtDay(d, tz) {
  return new Date(d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: tz });
}

export function ymdIn(d, tz) {
  return new Date(d).toLocaleDateString('en-CA', { timeZone: tz });
}

export function isToday(d, tz) {
  return ymdIn(d, tz) === ymdIn(new Date(), tz);
}

export function relIn(ms) {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${Math.max(m, 0)} min`;
  const h = Math.floor(m / 60); const mm = m % 60;
  if (h < 24) return mm ? `${h}h ${mm}m` : `${h}h`;
  return `${Math.round(h / 24)}d`;
}

export function hoursLeft(d) {
  return Math.max(1, Math.round((new Date(d).getTime() - Date.now()) / 3600000));
}

export { DAY };

// "10:00" -> "10:00 AM"
export function hm12(hm) {
  const [h, m] = hm.split(':').map(Number);
  const ap = h >= 12 ? 'PM' : 'AM';
  const hh = ((h + 11) % 12) + 1;
  return `${hh}:${String(m).padStart(2, '0')} ${ap}`;
}

export function slotLabel([a, b]) {
  const A = hm12(a); const B = hm12(b);
  const [at, ap] = A.split(' '); const [bt, bp] = B.split(' ');
  return ap === bp ? `${at} – ${bt} ${bp}` : `${A} – ${B}`;
}
