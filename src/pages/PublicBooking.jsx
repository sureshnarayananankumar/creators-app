import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { api, hm12, inr } from '../api.js';
import Icon from '../components/Icon.jsx';
import { COLORS } from './WebsiteSetup.jsx';

const addDays = (ymd, n) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const label = (ymd) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

export default function PublicBooking() {
  const { username } = useParams();
  const [params] = useSearchParams();
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState('');
  const [kind, setKind] = useState(params.get('kind') === 'brand' ? 'brand' : 'fan');
  const [opt, setOpt] = useState(null);
  const [date, setDate] = useState(null);
  const [slots, setSlots] = useState(null);
  const [time, setTime] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', handle: '', message: '' });
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [done, setDone] = useState(null);

  useEffect(() => {
    api(`/public/${username}`).then((d) => {
      setInfo(d);
      const first = ['video', 'voice'].flatMap((k) => (d.pricing[k].enabled ? d.pricing[k].options.map((o) => ({ type: k, ...o })) : []))[0];
      setOpt(first || null);
    }).catch((e) => setErr(e.message));
  }, [username]);

  const options = useMemo(() => (info ? ['video', 'voice'].flatMap((k) => (info.pricing[k].enabled ? info.pricing[k].options.map((o) => ({ type: k, ...o })) : [])) : []), [info]);
  const dates = useMemo(() => {
    if (!info) return [];
    const out = []; const max = info.rules.bookUpToDays ?? 30;
    for (let i = 0; i <= max; i++) out.push(addDays(info.today, i));
    return out;
  }, [info]);

  useEffect(() => {
    if (!date || !opt) return;
    setSlots(null); setTime(null);
    api(`/public/${username}/slots?date=${date}&duration=${opt.duration}`).then((d) => setSlots(d.slots)).catch(() => setSlots([]));
  }, [date, opt, username]);

  if (err) return <div className="full-center">{err}</div>;
  if (!info) return <div className="full-center">Loading…</div>;
  const c = info.creator;
  const accent = COLORS[c.siteColor] || COLORS.purple;

  async function book(e) {
    e.preventDefault();
    setBusy(true); setFormErr('');
    try {
      const r = await api(`/public/${username}/book`, { method: 'POST', body: { ...form, kind, callType: opt.type, duration: opt.duration, date, time } });
      setDone(r.booking);
    } catch (e2) { setFormErr(e2.message); if (e2.status === 409) { setTime(null); api(`/public/${username}/slots?date=${date}&duration=${opt.duration}`).then((d) => setSlots(d.slots)); } } finally { setBusy(false); }
  }

  return (
    <div className="pub" style={{ '--accent': accent, fontFamily: `'${c.siteFont}', var(--font)` }}>
      <div className="pub-card">
        <div className="pub-left">
          <div className="av" style={c.avatar ? { backgroundImage: `url(${c.avatar})` } : undefined} />
          <h1>{[c.firstName, c.lastName].filter(Boolean).join(' ')}</h1>
          <div className="h">@{c.username} · Book a 1:1 call</div>
          <div className="kind-toggle">
            <button className={kind === 'fan' ? 'on' : ''} onClick={() => setKind('fan')}>I&apos;m a fan</button>
            <button className={kind === 'brand' ? 'on' : ''} onClick={() => setKind('brand')}>I&apos;m a brand</button>
          </div>
          {options.length === 0 && <div className="empty">Bookings aren&apos;t open yet.</div>}
          {options.map((o) => (
            <button key={`${o.type}${o.duration}`} className={`opt ${opt && opt.type === o.type && opt.duration === o.duration ? 'on' : ''}`} onClick={() => setOpt(o)}>
              <span className="ic"><Icon name={o.type === 'video' ? 'video' : 'voice'} size={15} /></span>
              <div><b>{o.type === 'video' ? 'Video call' : 'Voice call'}</b><small>{o.duration} min</small></div>
              <span className="p">{inr(o.price)}</span>
            </button>
          ))}
          <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 14, lineHeight: 1.5 }}>Times shown in {info.timezone}. {c.firstName} approves every request — you&apos;re refunded automatically if it&apos;s declined.</p>
        </div>
        <div className="pub-right">
          {done ? (
            <div className="pub-done">
              <div className="ic"><Icon name="check" size={26} stroke={2.4} /></div>
              <h2>Request sent!</h2>
              <p style={{ color: 'var(--muted)' }}>{c.firstName} will respond within 48 hours. We&apos;ve held {inr(done.price)} for your {done.callType} call on {label(date)} at {hm12(time)}.</p>
              <button className="btn btn-light" onClick={() => { setDone(null); setTime(null); setDate(null); }}>Book another time</button>
            </div>
          ) : (
            <>
              <h2>Pick a day</h2>
              <div className="slot-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))' }}>
                {dates.slice(0, 21).map((d) => {
                  const wd = new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
                  const off = !info.weekly[wd]?.on || info.unavailable.some((u) => d >= u.from && d <= u.to);
                  return <button key={d} disabled={off} className={date === d ? 'on' : ''} onClick={() => setDate(d)}>{label(d)}</button>;
                })}
              </div>
              {date && (
                <>
                  <h2>Pick a time</h2>
                  {slots === null ? <p style={{ color: 'var(--muted)' }}>Loading times…</p>
                    : slots.filter((s) => s.available).length === 0 ? <div className="empty">No open times on this day. Try another day.</div>
                      : <div className="slot-grid">{slots.map((s) => <button key={s.time} disabled={!s.available} className={time === s.time ? 'on' : ''} onClick={() => setTime(s.time)}>{hm12(s.time)}</button>)}</div>}
                </>
              )}
              {time && (
                <form className="pub-form" onSubmit={book}>
                  <h2 style={{ margin: '4px 0 0' }}>Your details</h2>
                  <input className="field-input" placeholder={kind === 'brand' ? 'Brand name' : 'Your name'} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                  <input className="field-input" type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
                  <input className="field-input" placeholder="Instagram handle (optional)" value={form.handle} onChange={(e) => setForm({ ...form, handle: e.target.value })} />
                  <textarea className="field-input" placeholder={`What would you like to talk about with ${c.firstName}?`} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} maxLength={500} />
                  {formErr && <div className="err-text" style={{ marginTop: 0 }}><Icon name="alert" size={13} />{formErr}</div>}
                  <button className="btn btn-dark btn-lg" style={{ background: accent }} disabled={busy}>{busy ? <span className="spinner" /> : `Request ${opt.type} call · ${inr(opt.price)}`}</button>
                  <small style={{ color: 'var(--muted)', fontSize: 12 }}>Demo checkout — no real payment is taken.</small>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
