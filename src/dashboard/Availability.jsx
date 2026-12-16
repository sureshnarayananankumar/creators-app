import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, fmtDay, fmtTime, hm12, inr, slotLabel } from '../api.js';
import { useApp } from '../App.jsx';
import { useShell } from './Layout.jsx';
import { LinkFloat } from './shared.jsx';
import Icon from '../components/Icon.jsx';

const DAYS = [['Mon', 'Monday'], ['Tue', 'Tuesday'], ['Wed', 'Wednesday'], ['Thu', 'Thursday'], ['Fri', 'Friday'], ['Sat', 'Saturday'], ['Sun', 'Sunday']];
const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`).concat(['23:59']);
const toMin = (hm) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
const TIMEZONES = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Australia/Sydney'];
const tzLabel = (tz) => {
  try {
    const abbr = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value;
    return `${tz} (${tz === 'Asia/Kolkata' ? 'IST' : abbr})`;
  } catch { return tz; }
};
const clone = (x) => JSON.parse(JSON.stringify(x));
const RECOMMENDED = { breakMin: 15, noticeHours: 24, bookUpToDays: 30 };

export default function Availability() {
  const nav = useNavigate();
  const { user, toast } = useApp();
  const { guard } = useShell();
  const [saved, setSaved] = useState(null);
  const [state, setState] = useState(null);
  const [tab, setTab] = useState('availability');
  const [saving, setSaving] = useState(false);
  const [editor, setEditor] = useState(null); // { day, index|null, start, end }
  const [copyFor, setCopyFor] = useState(null);
  const [leave, setLeave] = useState(null); // { path } | { tab }
  const [udOpen, setUdOpen] = useState(false);
  const [upcoming, setUpcoming] = useState([]);

  useEffect(() => {
    api('/availability').then((a) => { setSaved(a); setState(clone(a)); });
    api('/bookings').then((d) => setUpcoming([...d.upcoming, ...d.pending])).catch(() => {});
  }, []);

  const dirty = useMemo(() => {
    if (!saved || !state) return false;
    const pick = (a) => JSON.stringify([a.timezone, a.weekly, a.rules, a.pricing]);
    return pick(saved) !== pick(state) || !saved.configured;
  }, [saved, state]);

  // Intercept in-app navigation & page unload while there are unsaved changes.
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty && saved?.configured;
  useEffect(() => {
    guard.current = (path) => { if (dirtyRef.current) { setLeave({ path }); return true; } return false; };
    const bu = (e) => { if (dirtyRef.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', bu);
    return () => { guard.current = null; window.removeEventListener('beforeunload', bu); };
  }, [guard]);

  if (!state) return <div className="full-center" style={{ minHeight: 300 }}>Loading…</div>;

  const set = (fn) => setState((s) => { const n = clone(s); fn(n); return n; });

  async function save(after) {
    setSaving(true);
    try {
      const body = { timezone: state.timezone, weekly: state.weekly, rules: state.rules, pricing: state.pricing };
      const [r] = await Promise.all([api('/availability', { method: 'PUT', body }), new Promise((res) => setTimeout(res, 600))]);
      setSaved(r); setState(clone(r)); setEditor(null);
      toast(tab === 'pricing' ? 'Pricing saved · Your booked calls stay as they are' : 'Availability saved · Your booked calls stay as they are');
      after?.();
    } catch (e) { toast(e.message, { tone: 'error' }); } finally { setSaving(false); }
  }

  async function saveUnavailable(list) {
    const r = await api('/availability', { method: 'PUT', body: { unavailable: list, timezone: saved.timezone, weekly: saved.weekly, rules: saved.rules, pricing: saved.pricing } });
    setSaved((s) => ({ ...s, unavailable: r.unavailable, configured: r.configured }));
    setState((s) => ({ ...s, unavailable: r.unavailable }));
  }

  const goBack = () => { if (!guard.current('/dashboard/bookings')) nav('/dashboard/bookings'); };
  const switchTab = (t) => { if (t === tab) return; if (dirty && saved.configured && tab === 'availability') setLeave({ tab: t }); else setTab(t); };

  return (
    <div onClick={() => setCopyFor(null)}>
      <button className="crumb" onClick={goBack}><Icon name="arrowLeft" size={14} />Bookings</button>
      <div className="page-head">
        <div><h1>Availability &amp; pricing</h1><p>Set when people can book you, and what your calls cost.</p></div>
        <div className="page-actions">
          <label className="tz-btn"><Icon name="globe" size={14} />{tzLabel(state.timezone)}<Icon name="chevronDown" size={14} />
            <select value={state.timezone} onChange={(e) => set((s) => { s.timezone = e.target.value; })} aria-label="Timezone">
              {TIMEZONES.map((t) => <option key={t} value={t}>{tzLabel(t)}</option>)}
            </select>
          </label>
          <button className={`btn btn-dark ${saving ? 'busy' : ''}`} disabled={!dirty || saving} onClick={() => save()} style={saving ? { background: '#2d2d33', color: '#fff' } : undefined}>
            {saving ? 'Saving…' : tab === 'pricing' ? 'Save pricing' : 'Save availability'}
          </button>
        </div>
      </div>

      <div className="av-tabs" role="tablist">
        <button role="tab" className={tab === 'availability' ? 'on' : ''} onClick={() => switchTab('availability')}><Icon name="calendar" size={14} />Availability</button>
        <button role="tab" className={tab === 'pricing' ? 'on' : ''} onClick={() => switchTab('pricing')}><Icon name="wallet2" size={14} />Pricing</button>
      </div>

      {tab === 'availability' ? (
        <div className="av-grid">
          <div className="card wk">
            <h3>Weekly hours</h3>
            <p className="desc">Set when you&apos;re free. Fans and brands book from these hours — you approve every request. Brand calls follow your AI agent&apos;s hours while it&apos;s on.</p>
            {DAYS.map(([key, label]) => (
              <DayRow key={key} dayKey={key} label={label} day={state.weekly[key]} editor={editor?.day === key ? editor : null}
                setEditor={setEditor} set={set} copyOpen={copyFor === key} setCopyFor={setCopyFor} weekly={state.weekly} />
            ))}
            <div className="wk-note"><Icon name="shield" size={15} />Changes to your hours only apply to new bookings — calls already booked won&apos;t change. Every request needs your approval, and unanswered requests expire after 48h or 2h before the call.</div>
          </div>
          <div>
            <div className="card rc">
              <h3>Unavailable days</h3>
              <p className="desc">No one can book you on these days. If your AI agent is on, it still takes brand calls.</p>
              {state.unavailable.map((u) => {
                const f = new Date(`${u.from}T12:00:00`); const t = new Date(`${u.to}T12:00:00`);
                const days = Math.round((t - f) / 864e5) + 1;
                return (
                  <div className="ud-item" key={u.id}>
                    <div className="ud-date"><small>{f.toLocaleDateString('en-US', { month: 'short' })}</small><b>{f.getDate()}{days > 1 ? `–${t.getDate()}` : ''}</b></div>
                    <div className="t"><b>{u.note || 'Unavailable'}</b><small>{days > 1 ? `${days} days · ` : ''}Unavailable all day</small></div>
                    <button className="icon-btn" aria-label="Remove" onClick={() => saveUnavailable(state.unavailable.filter((x) => x.id !== u.id)).then(() => toast('Unavailable days removed'))}><Icon name="x" size={14} /></button>
                  </div>
                );
              })}
              <button className="btn btn-light btn-block" onClick={() => setUdOpen(true)}>Add unavailable days</button>
            </div>
            <div className="card rc">
              <h3>Booking rules</h3>
              <p className="desc" style={{ marginBottom: 6 }}>Recommended settings — most creators keep these.</p>
              <Rule label="Break between calls" value={state.rules.breakMin} onChange={(v) => set((s) => { s.rules.breakMin = v; })} opts={[[0, 'None'], [5, '5 min'], [10, '10 min'], [15, '15 min'], [30, '30 min']]} />
              <Rule label="Notice before a booking" value={state.rules.noticeHours} onChange={(v) => set((s) => { s.rules.noticeHours = v; })} opts={[[2, '2 hours'], [6, '6 hours'], [12, '12 hours'], [24, '24 hours'], [48, '48 hours']]} />
              <Rule label="Book up to" value={state.rules.bookUpToDays} onChange={(v) => set((s) => { s.rules.bookUpToDays = v; })} opts={[[7, '7 days ahead'], [14, '14 days ahead'], [30, '30 days ahead'], [60, '60 days ahead']]} />
              <button className="reset" onClick={() => set((s) => { s.rules = { ...RECOMMENDED }; })}>Reset to recommended</button>
            </div>
            <div className="card rc">
              <h3>Barter collaborations</h3>
              <p className="desc" style={{ marginBottom: 12 }}>Whether brands can offer you a product-exchange deal instead of a paid one — based on your Instagram follower count.</p>
              <div className="barter-on"><i />Available to you — under 10,000 Instagram followers</div>
              <p className="desc" style={{ margin: 0 }}>AI never takes a barter call, even if your AI agent is on. You&apos;ll handle those yourself.</p>
            </div>
          </div>
        </div>
      ) : (
        <Pricing state={state} set={set} />
      )}

      <div style={{ height: 70 }} />
      <LinkFloat user={user} />

      {udOpen && (
        <UnavailableModal existing={state.unavailable} bookings={upcoming} tz={state.timezone} onClose={() => setUdOpen(false)}
          onAdd={async (item) => { await saveUnavailable([...state.unavailable, item]); setUdOpen(false); toast('Unavailable days added'); }} />
      )}

      {leave && (
        <div className="modal-bg" onClick={() => setLeave(null)}>
          <div className="modal confirm" onClick={(e) => e.stopPropagation()} role="dialog">
            <h3>Save changes to availability?</h3>
            <p>{leave.tab ? 'You changed your weekly hours. Save them before you switch to Pricing, or they’ll be lost.' : 'You changed your weekly hours. If you leave now, these changes won’t be saved.'}</p>
            <div className="two">
              <button className="btn btn-light" onClick={() => {
                setState(clone(saved)); setEditor(null); const l = leave; setLeave(null);
                if (l.tab) setTab(l.tab); else { dirtyRef.current = false; nav(l.path); }
              }}>Discard</button>
              <button className="btn btn-dark" disabled={saving} onClick={() => save(() => { const l = leave; setLeave(null); if (l.tab) setTab(l.tab); else { dirtyRef.current = false; nav(l.path); } })}>
                {saving ? <span className="spinner" /> : leave.tab ? 'Save availability' : 'Save and leave'}
              </button>
            </div>
            <button className="stay" onClick={() => setLeave(null)}>{leave.tab ? 'Stay on Availability' : 'Keep editing'}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Rule({ label, value, onChange, opts }) {
  return (
    <div className="rule">
      <span>{label}</span>
      <span className="select-pill">
        <select value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label}>
          {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <Icon name="chevronDown" size={13} />
      </span>
    </div>
  );
}

function DayRow({ dayKey, label, day, editor, setEditor, set, copyOpen, setCopyFor, weekly }) {
  const off = !day.on;
  const toggle = () => set((s) => {
    s.weekly[dayKey].on = !s.weekly[dayKey].on;
    if (s.weekly[dayKey].on && !s.weekly[dayKey].slots.length) s.weekly[dayKey].slots = [['10:00', '17:00']];
  });
  const otherSlots = (idx) => day.slots.filter((_, i) => i !== idx);
  const openNew = () => {
    const last = day.slots[day.slots.length - 1];
    const start = last ? TIMES.find((t) => toMin(t) >= toMin(last[1]) + 60) || '18:00' : '10:00';
    const end = TIMES.find((t) => toMin(t) >= toMin(start) + 120) || '23:59';
    setEditor({ day: dayKey, index: null, start, end });
  };
  const commit = () => {
    set((s) => {
      const list = s.weekly[dayKey].slots;
      if (editor.index === null) list.push([editor.start, editor.end]); else list[editor.index] = [editor.start, editor.end];
      list.sort((a, b) => toMin(a[0]) - toMin(b[0]));
      s.weekly[dayKey].on = true;
    });
    setEditor(null);
  };
  const overlaps = editor && otherSlots(editor.index).some(([a, b]) => toMin(editor.start) < toMin(b) && toMin(a) < toMin(editor.end));
  const valid = editor && toMin(editor.end) > toMin(editor.start) && !overlaps;

  return (
    <div className={`day-row ${off ? 'off' : ''}`}>
      <span className="cb"><button className={`checkbox ${day.on ? 'on' : ''}`} onClick={toggle} aria-label={`${label} available`} aria-pressed={day.on}>{day.on && <Icon name="check" size={12} stroke={3} />}</button></span>
      <span className="day-name">{label}</span>
      <div className="day-slots">
        {off ? <span className="unavail">Unavailable</span> : (
          <>
            {day.slots.map((sl, i) => (editor && editor.index === i ? null : (
              <button key={i} className="slot-chip" onClick={() => setEditor({ day: dayKey, index: i, start: sl[0], end: sl[1] })} title="Edit">
                {slotLabel(sl)}
                <span className="rm" role="button" aria-label="Remove slot" onClick={(e) => { e.stopPropagation(); set((s) => { s.weekly[dayKey].slots.splice(i, 1); if (!s.weekly[dayKey].slots.length) s.weekly[dayKey].on = false; }); }}><Icon name="x" size={12} /></span>
              </button>
            )))}
            {!editor && <button className="add-slot" onClick={openNew} aria-label={`Add hours on ${label}`}><Icon name="plus" size={14} /></button>}
            {editor && (
              <div className="slot-editor">
                <TimeSelect value={editor.start} onChange={(v) => setEditor({ ...editor, start: v, end: toMin(editor.end) <= toMin(v) ? (TIMES.find((t) => toMin(t) >= toMin(v) + 60) || '23:59') : editor.end })}
                  taken={otherSlots(editor.index)} mode="start" />
                <span className="sep">–</span>
                <TimeSelect value={editor.end} onChange={(v) => setEditor({ ...editor, end: v })} taken={otherSlots(editor.index)} mode="end" after={editor.start} />
                <button className="sq-btn ok" disabled={!valid} onClick={commit} aria-label="Save slot"><Icon name="check" size={14} stroke={2.4} /></button>
                <button className="sq-btn no" onClick={() => setEditor(null)} aria-label="Cancel"><Icon name="x" size={14} /></button>
              </div>
            )}
          </>
        )}
      </div>
      <div className="menu-wrap" onClick={(e) => e.stopPropagation()}>
        <button className={`copy-btn ${copyOpen ? 'on' : ''}`} onClick={() => setCopyFor(copyOpen ? null : dayKey)} disabled={off && !day.slots.length}>Copy</button>
        {copyOpen && <CopyPopover dayKey={dayKey} label={label} weekly={weekly} set={set} onClose={() => setCopyFor(null)} />}
      </div>
    </div>
  );
}

function TimeSelect({ value, onChange, taken, mode, after }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const listRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const c = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', c);
    listRef.current?.querySelector('.sel')?.scrollIntoView({ block: 'center' });
    return () => document.removeEventListener('mousedown', c);
  }, [open]);
  const inUse = (t) => taken.some(([a, b]) => (mode === 'start' ? toMin(t) >= toMin(a) && toMin(t) < toMin(b) : toMin(t) > toMin(a) && toMin(t) <= toMin(b)));
  const opts = TIMES.filter((t) => (mode === 'end' ? toMin(t) > toMin(after) : t !== '23:59'));
  return (
    <div className="time-sel" ref={ref}>
      <button className={open ? 'open' : ''} onClick={() => setOpen((o) => !o)} aria-haspopup="listbox">{hm12(value)}<Icon name="chevronDown" size={13} /></button>
      {open && (
        <div className="time-list" role="listbox">
          <div className="scroll" ref={listRef}>
            {opts.map((t) => {
              const used = inUse(t);
              return (
                <button key={t} disabled={used} className={t === value ? 'sel' : ''} onClick={() => { onChange(t); setOpen(false); }} role="option" aria-selected={t === value}>
                  {t === '23:59' ? '11:59 PM' : hm12(t)}
                  {used ? <small>In use</small> : t === value ? <Icon name="check" size={13} /> : null}
                </button>
              );
            })}
          </div>
          <div className="foot">Times already in your hours are greyed out.</div>
        </div>
      )}
    </div>
  );
}

function CopyPopover({ dayKey, label, weekly, set, onClose }) {
  const src = weekly[dayKey];
  const same = (k) => weekly[k].on && JSON.stringify(weekly[k].slots) === JSON.stringify(src.slots);
  const [picked, setPicked] = useState(() => Object.fromEntries(DAYS.filter(([k]) => k !== dayKey && !same(k) && weekly[k].on && k !== 'Sat' && k !== 'Sun').map(([k]) => [k, true])));
  const sameDays = DAYS.filter(([k]) => k !== dayKey && same(k));
  const chosen = Object.keys(picked).filter((k) => picked[k]);
  const fullName = (k) => DAYS.find((d) => d[0] === k)[1];
  const short = (k) => (k === 'Thu' ? 'Thu' : k);
  const apply = () => {
    set((s) => { chosen.forEach((k) => { s.weekly[k] = { on: true, slots: clone(src.slots) }; }); });
    onClose();
  };
  return (
    <div className="copy-pop" role="dialog" aria-label={`Copy ${label}'s hours`}>
      <h6>Copy {label}&apos;s hours to</h6>
      <div className="hrs">{src.slots.map(slotLabel).join(', ') || 'Unavailable'}</div>
      {sameDays.length > 0 && (
        <div className="note">{sameDays.length === 1 ? fullName(sameDays[0][0]) : `${sameDays.slice(0, -1).map(([k]) => short(k)).join(', ')} and ${short(sameDays[sameDays.length - 1][0])}`} already {sameDays.length === 1 ? 'has' : 'have'} these hours — nothing to copy there.</div>
      )}
      {DAYS.filter(([k]) => k !== dayKey).map(([k, l]) => {
        const dis = same(k);
        const on = dis || !!picked[k];
        return (
          <label key={k} className={dis ? 'dis' : ''} onClick={(e) => { e.preventDefault(); if (!dis) setPicked((p) => ({ ...p, [k]: !p[k] })); }}>
            <span className={`checkbox ${on ? 'on' : ''} ${dis ? 'dim' : ''}`}>{on && <Icon name="check" size={12} stroke={3} />}</span>{l}
            {dis ? <small>Same hours</small> : !weekly[k].on ? <small>Turns it on</small> : null}
          </label>
        );
      })}
      <div className="foot">Replaces the hours on the days you pick.</div>
      <div className="acts">
        <button className="btn btn-light" onClick={onClose}>Cancel</button>
        <button className="btn btn-dark" disabled={!chosen.length} onClick={apply}>{chosen.length === 1 ? `Copy to ${fullName(chosen[0])}` : `Copy to ${chosen.length} days`}</button>
      </div>
    </div>
  );
}

function Pricing({ state, set }) {
  const types = [['video', 'Video calls', 'Face-to-face calls over video.'], ['voice', 'Voice calls', 'Audio-only calls — great for quick Q&As.']];
  return (
    <div className="av-grid">
      <div className="card wk">
        <h3>Call prices</h3>
        <p className="desc">Fans pay when they book. You only get booked for the options you turn on — and you approve every request.</p>
        {types.map(([k, title, sub]) => {
          const t = state.pricing[k];
          return (
            <div key={k} style={{ padding: '14px 0', borderTop: k === 'voice' ? '1px solid var(--line)' : 0 }}>
              <div className="type-head">
                <span className="ic"><Icon name={k === 'video' ? 'video' : 'voice'} size={16} /></span>
                <div><b>{title}</b><small>{sub}</small></div>
                <button className={`toggle ${t.enabled ? 'on' : ''}`} onClick={() => set((s) => { s.pricing[k].enabled = !s.pricing[k].enabled; })} aria-label={`${title} enabled`} aria-pressed={t.enabled} />
              </div>
              {t.enabled && t.options.map((o, i) => (
                <div className="price-row" key={i}>
                  <span className="lbl">
                    <span className="select-pill">
                      <select value={o.duration} onChange={(e) => set((s) => { s.pricing[k].options[i].duration = Number(e.target.value); })} aria-label="Duration">
                        {[10, 15, 20, 30, 45, 60].map((d) => <option key={d} value={d} disabled={d !== o.duration && t.options.some((x) => x.duration === d)}>{d} min</option>)}
                      </select>
                      <Icon name="chevronDown" size={13} />
                    </span>
                  </span>
                  <span className="money"><span>₹</span><input inputMode="numeric" value={o.price} onChange={(e) => set((s) => { s.pricing[k].options[i].price = Number(e.target.value.replace(/\D/g, '')) || 0; })} aria-label="Price" /></span>
                  {t.options.length > 1 && <button className="icon-btn" aria-label="Remove option" onClick={() => set((s) => { s.pricing[k].options.splice(i, 1); })}><Icon name="x" size={14} /></button>}
                </div>
              ))}
              {t.enabled && t.options.length < 4 && (
                <button className="linkish" style={{ marginTop: 10 }} onClick={() => set((s) => {
                  const used = s.pricing[k].options.map((x) => x.duration);
                  const d = [15, 30, 45, 60, 20, 10].find((x) => !used.includes(x));
                  s.pricing[k].options.push({ duration: d, price: k === 'video' ? 1500 : 800 });
                })}><Icon name="plus" size={13} />Add a duration</button>
              )}
            </div>
          );
        })}
      </div>
      <div>
        <div className="card rc">
          <h3>What fans see</h3>
          <p className="desc">Your booking page shows these options with your open times.</p>
          {['video', 'voice'].filter((k) => state.pricing[k].enabled).flatMap((k) => state.pricing[k].options.map((o) => (
            <div className="opt" key={`${k}${o.duration}`} style={{ cursor: 'default' }}>
              <span className="ic"><Icon name={k === 'video' ? 'video' : 'voice'} size={15} /></span>
              <div><b>{k === 'video' ? 'Video call' : 'Voice call'}</b><small>{o.duration} min</small></div>
              <span className="p">{inr(o.price)}</span>
            </div>
          )))}
        </div>
        <div className="card rc">
          <h3>Payouts</h3>
          <p className="desc" style={{ margin: 0 }}>Payments are held safely until you accept, and refunded automatically if you decline or a request expires.</p>
        </div>
      </div>
    </div>
  );
}

function UnavailableModal({ existing, bookings, tz, onClose, onAdd }) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [range, setRange] = useState({ from: null, to: null });
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const blocked = (s) => existing.some((u) => s >= u.from && s <= u.to);
  const first = (month.getDay() + 6) % 7;
  const daysIn = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: first }, () => null).concat(Array.from({ length: daysIn }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1)));

  const pick = (d) => {
    const s = ymd(d);
    if (!range.from || range.to || s < range.from) { setRange({ from: s, to: null }); return; }
    // don't allow spanning an existing block
    const crosses = existing.some((u) => u.from > range.from && u.from <= s);
    setRange(crosses ? { from: s, to: null } : { from: range.from, to: s });
  };
  const from = range.from; const to = range.to || range.from;
  const days = from ? Math.round((new Date(`${to}T12:00`) - new Date(`${from}T12:00`)) / 864e5) + 1 : 0;
  const clashes = from ? bookings.filter((b) => {
    const d = new Date(b.startsAt).toLocaleDateString('en-CA', { timeZone: tz });
    return d >= from && d <= to;
  }) : [];
  const fmt = (s) => new Date(`${s}T12:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const existingNote = existing.filter((u) => u.from.slice(0, 7) === ymd(month).slice(0, 7) || u.to.slice(0, 7) === ymd(month).slice(0, 7));

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" style={{ width: 556 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Add unavailable days">
        <button className="icon-btn close" onClick={onClose} aria-label="Close"><Icon name="x" size={18} /></button>
        <h3>Add unavailable days</h3>
        <div className="msub">Pick the days you&apos;re not available. No one can book you on these days.</div>
        <div className="cal">
          <div className="cal-head">
            <button className="icon-btn" disabled={month <= new Date(today.getFullYear(), today.getMonth(), 1)} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Previous month"><Icon name="chevronLeft" size={16} /></button>
            <b>{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</b>
            <button className="icon-btn" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Next month"><Icon name="chevronRight" size={16} /></button>
          </div>
          <div className="cal-grid">
            {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <div className="dow" key={d}>{d}</div>)}
            {cells.map((d, i) => {
              if (!d) return <span key={`e${i}`} />;
              const s = ymd(d);
              const dis = d < today || blocked(s);
              const inR = from && s >= from && s <= to;
              const cls = [inR ? 'in' : '', s === from || s === to ? 'edge' : '', s === from ? 'start' : '', s === to ? 'end' : ''].join(' ');
              return <button key={s} className={`cal-day ${cls}`} disabled={dis} onClick={() => pick(d)}>{d.getDate()}</button>;
            })}
          </div>
          {existingNote.length > 0 && <div className="cal-foot">{existingNote.map((u) => `${new Date(`${u.from}T12:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}–${new Date(`${u.to}T12:00`).getDate()} is already unavailable (${u.note || 'Unavailable'})`).join(' · ')}</div>}
        </div>
        {from && <div className="range-sum"><Icon name="calendar" size={15} />{days > 1 ? `${fmt(from)} – ${fmt(to)}` : fmt(from)} · {days} day{days > 1 ? 's' : ''} unavailable</div>}
        <div className="m-label" style={{ fontSize: 13.5 }}>Note for yourself <span>(optional)</span></div>
        <input className="field-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Travelling" maxLength={60} />
        {clashes.length > 0 && (
          <div className="warn-box">
            <div className="h"><Icon name="alert" size={15} />{clashes.length} booked call{clashes.length > 1 ? 's' : ''} fall{clashes.length > 1 ? '' : 's'} on these days</div>
            {clashes.map((b) => <div className="r" key={b.id}><b>{b.fanName}</b>{fmtDay(b.startsAt, tz)} · {fmtTime(b.startsAt, tz)} · {b.callType === 'video' ? 'Video' : 'Voice'}</div>)}
            <p>These calls stay booked. If you can&apos;t make one, cancel it from Upcoming — they&apos;ll get your booking link to pick another time.</p>
          </div>
        )}
        <div className="modal-foot">
          <button className="btn btn-light" onClick={onClose}>Cancel</button>
          <button className="btn btn-dark" disabled={!from || busy} onClick={async () => { setBusy(true); try { await onAdd({ id: crypto.randomUUID(), from, to, note: note.trim() }); } finally { setBusy(false); } }}>
            {busy ? <span className="spinner" /> : 'Add unavailable days'}
          </button>
        </div>
      </div>
    </div>
  );
}
