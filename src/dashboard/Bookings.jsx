import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, inr, fmtDay, fmtRange, fmtTime, isToday, relIn, hoursLeft } from '../api.js';
import { useApp } from '../App.jsx';
import Icon from '../components/Icon.jsx';
import { BookingLinkCard } from './shared.jsx';

const callIcon = (t) => (t === 'video' ? 'video' : 'voice');
const callLabel = (b) => `${b.callType === 'video' ? 'Video' : 'Voice'} · ${b.duration} min`;
const meetUrl = (b) => `https://meet.jit.si/creatorsapp-call-${b.id}-${String(b.fanName).replace(/\W/g, '').toLowerCase()}`;

export default function Bookings() {
  const [avail, setAvail] = useState(null);
  useEffect(() => { api('/availability').then(setAvail).catch(() => setAvail({ configured: false })); }, []);
  if (!avail) return <div className="full-center" style={{ minHeight: 300 }}>Loading…</div>;
  return avail.configured ? <BookingsDashboard /> : <BookingsIntro />;
}

function BookingsIntro() {
  const nav = useNavigate();
  return (
    <div>
      <div className="page-head"><div><h1>Bookings</h1><p>Get booked for 1:1 calls by fans and brands.</p></div></div>
      <section className="hero">
        <div className="eyebrow">Bookings · 1:1 calls</div>
        <h2>Get paid for your time,<br />and let brands come to you</h2>
        <p>Fans book paid video or voice calls with you. Brands book calls to talk collabs. You set the hours and prices — and approve every request.</p>
        <button className="btn-white" onClick={() => nav('/dashboard/bookings/availability')}>Set up bookings <Icon name="arrowUpRight" size={16} /></button>
        <small>Takes about 3 minutes. Nothing goes live until you share your link.</small>
        <div className="hero-rings" aria-hidden="true">{[460, 340, 220].map((s) => <i key={s} style={{ width: s, height: s }} />)}</div>
        <div className="hero-req" aria-hidden="true">
          <div className="top"><span className="av">P</span><div><b>Priya Sharma</b><small>Video · 30 min · Thu 4:00 PM</small></div><span className="price">₹1,500</span></div>
          <div className="acts"><span>Decline</span><span className="a">Accept</span></div>
        </div>
        <div className="hero-pill" aria-hidden="true"><Icon name="handshake" size={13} />Nike wants a collab call</div>
      </section>
      <section className="card getstarted">
        <div className="gs-head"><span>Get started · 2 steps + 2 s optional</span><span className="prog"><span className="bars"><i /><i /></span>0 of 2 done</span></div>
        <div className="gs-steps">
          <div className="gs-step">
            <div className="gs-num">1</div>
            <h4>Set your hours &amp; prices</h4>
            <p>Pick when people can book you and what each call costs — all on one page.</p>
            <button className="btn btn-dark" onClick={() => nav('/dashboard/bookings/availability')}><Icon name="calendar" size={15} />Set hours &amp; prices</button>
          </div>
          <div className="gs-step">
            <div className="gs-num">2</div>
            <h4>Let AI take brand calls <span className="chip">Optional</span></h4>
            <p>Your AI agent talks in your voice, finds out budget and timeline, and sends you a summary.</p>
          </div>
        </div>
      </section>
    </div>
  );
}

function BookingsDashboard() {
  const { user, toast } = useApp();
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('fan');
  const [detail, setDetail] = useState(null);
  const [declining, setDeclining] = useState(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const [menuFor, setMenuFor] = useState(null);
  const [, tick] = useState(0);

  const load = useCallback(() => api('/bookings').then(setData).catch((e) => toast(e.message, { tone: 'error' })), [toast]);
  useEffect(() => { load(); const t = setInterval(() => tick((x) => x + 1), 30000); const r = setInterval(load, 60000); return () => { clearInterval(t); clearInterval(r); }; }, [load]);
  useEffect(() => { const c = () => setMenuFor(null); window.addEventListener('click', c); return () => window.removeEventListener('click', c); }, []);

  const tz = data?.timezone || 'Asia/Kolkata';
  const pending = useMemo(() => (data ? data.pending.filter((b) => b.kind === tab) : []), [data, tab]);
  const upcoming = data?.upcoming || [];
  const next = upcoming[0];

  async function accept(b) {
    try {
      await api(`/bookings/${b.id}/accept`, { method: 'POST' });
      setDetail(null);
      toast(`Request accepted · ${b.fanName.split(' ')[0]} is added to Upcoming`);
      load();
    } catch (e) { toast(e.message, { tone: 'error' }); }
  }

  async function decline(b, body) {
    try {
      const r = await api(`/bookings/${b.id}/decline`, { method: 'POST', body });
      setDeclining(null); setDetail(null);
      const first = b.fanName.split(' ')[0];
      toast(r.previousStatus === 'accepted' ? `Call cancelled · ${first} is refunded ${inr(r.refunded)}` : `Request declined · ${first} is refunded ${inr(r.refunded)}`, {
        duration: 8000,
        action: { label: 'Undo', onClick: async () => { await api(`/bookings/${b.id}/undo`, { method: 'POST', body: { previousStatus: r.previousStatus } }); load(); } },
      });
      load();
    } catch (e) { toast(e.message, { tone: 'error' }); }
  }

  async function cancelAll() {
    try {
      const r = await api('/bookings/cancel-all', { method: 'POST' });
      setConfirmAll(false);
      toast(`${r.cancelled} upcoming call${r.cancelled === 1 ? '' : 's'} cancelled · ${inr(r.refunded)} refunded`);
      load();
    } catch (e) { toast(e.message, { tone: 'error' }); }
  }

  if (!data) return <div className="full-center" style={{ minHeight: 300 }}>Loading…</div>;
  const s = data.stats;
  const growth = s.earnedLastMonth ? Math.round(((s.earnedThisMonth - s.earnedLastMonth) / s.earnedLastMonth) * 100) : null;
  const monthName = new Date(`${s.monthKey}-15`).toLocaleDateString('en-US', { month: 'short' });
  const lastMonthName = new Date(new Date(`${s.monthKey}-15`).getTime() - 31 * 864e5).toLocaleDateString('en-US', { month: 'long' });

  return (
    <div>
      <div className="page-head">
        <div><h1>Bookings</h1><p>Manage 1:1 call requests from fans and brands, and your upcoming calls.</p></div>
        <div className="page-actions">
          <button className="btn btn-light" onClick={() => nav('/dashboard/bookings/availability')}><Icon name="calendar" size={15} />Manage availability &amp; Pricing</button>
          <a className="btn btn-dark" href={`/book/${user.username}?kind=brand`} target="_blank" rel="noreferrer"><Icon name="handshake" size={15} />Schedule a brand call</a>
        </div>
      </div>

      <div className="stats">
        {[
          ['Total live streams', s.liveStreams, 0],
          ['Total video calls', s.videoCalls, s.newThisWeek.video],
          ['Total audio calls', s.audioCalls, s.newThisWeek.voice],
          ['Total bookings', s.totalBookings, s.newThisWeek.total],
        ].map(([l, v, d]) => (
          <div className="stat" key={l}>
            <div className="top"><div className="lbl"><span className="ic"><Icon name="broadcast" size={12} /></span>{l}</div><div className="val">{v.toLocaleString('en-IN')}</div></div>
            <div className="delta"><Icon name="trendUp" size={16} /><b>+{d}</b> from last week</div>
          </div>
        ))}
      </div>

      <div className="b-grid">
        <div>
          <div className="b-tabs" role="tablist">
            <button role="tab" className={tab === 'brand' ? 'on' : ''} onClick={() => setTab('brand')}>Brands{s.needsFromBrands ? ` (${s.needsFromBrands})` : ''}</button>
            <button role="tab" className={tab === 'fan' ? 'on' : ''} onClick={() => setTab('fan')}>Fans{s.needsFromFans ? ` (${s.needsFromFans})` : ''}</button>
          </div>
          <div className="past-link"><button className="view-link" onClick={() => setShowPast((p) => !p)}>{showPast ? 'Hide past calls' : 'Past calls'} <Icon name={showPast ? 'chevronUp' : 'chevronRight'} size={14} /></button></div>

          {showPast && (
            <>
              <div className="sec-head"><div className="sec-title">Past &amp; declined <span className="n">{data.past.length}</span></div></div>
              <div className="up-list" style={{ marginBottom: 22 }}>
                {data.past.length === 0 && <div className="up-row" style={{ color: 'var(--muted)' }}>No past calls yet.</div>}
                {data.past.map((b) => (
                  <div className="up-row" key={b.id}>
                    <div className="date-tile"><small>{new Date(b.startsAt).toLocaleDateString('en-US', { weekday: 'short', timeZone: tz })}</small><b>{new Date(b.startsAt).toLocaleDateString('en-US', { day: 'numeric', timeZone: tz })}</b></div>
                    <div className="up-info">
                      <div className="nm"><span className="mini-av">{b.fanName[0]}</span>{b.fanName}</div>
                      <div className="mt"><Icon name={callIcon(b.callType)} size={13} />{fmtRange(b.startsAt, b.duration, tz)} · {callLabel(b)} · {inr(b.price)}</div>
                    </div>
                    <span className={`chip ${b.status === 'accepted' ? 'chip-green' : b.status === 'expired' ? '' : 'chip-red'}`}>
                      {b.status === 'accepted' ? 'Completed' : b.status === 'declined' ? 'Declined · refunded' : b.status === 'cancelled' ? 'Cancelled · refunded' : 'Expired · refunded'}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="sec-head">
            <div className="sec-title">Needs your response <span className="n">{pending.length}</span></div>
            <div className="sec-note">Unanswered requests expire after 48h, or 2h before the call</div>
          </div>
          {pending.length === 0 && <div className="empty">You&apos;re all caught up — no {tab === 'fan' ? 'fan' : 'brand'} requests waiting.</div>}
          {pending.map((b) => {
            const sameSlot = data.pending.filter((x) => x.id !== b.id && x.startsAt === b.startsAt).length;
            return (
              <div className={`req ${detail?.id === b.id ? 'focus' : ''}`} key={b.id}>
                <div className="req-top">
                  <span className="mini-av">{b.fanName[0]}</span>
                  <div>
                    <div className="req-name"><b>{b.fanName}</b><span className="req-type"><Icon name={callIcon(b.callType)} size={13} />{callLabel(b)}</span></div>
                    <div className="req-sub">{b.fanHandle || b.fanEmail} · {b.priorCalls ? `Booked ${b.priorCalls} call${b.priorCalls > 1 ? 's' : ''} before` : 'First-time booking'}</div>
                  </div>
                  <div className="req-right">
                    <span className="price">{inr(b.price)}</span>
                    <span className="chip chip-orange"><Icon name="clock" size={12} />Respond in {hoursLeft(b.expiresAt)}h</span>
                  </div>
                </div>
                <div className="req-when"><Icon name="calendar" size={14} />{fmtDay(b.startsAt, tz)} · {fmtRange(b.startsAt, b.duration, tz)}</div>
                {sameSlot > 0 && <div className="req-conflict"><Icon name="clock" size={12} />{sameSlot} other request{sameSlot > 1 ? 's' : ''} for this time · the first one you accept gets the slot</div>}
                {b.message && <div className="req-msg">&quot;{b.message.length > 90 ? `${b.message.slice(0, 90)}…` : b.message}&quot;</div>}
                <div className="req-foot">
                  <button className="view-link" onClick={() => setDetail(b)}>View details <Icon name="chevronRight" size={14} /></button>
                  <div className="acts">
                    <button className="btn btn-light" onClick={() => setDeclining(b)}>Decline</button>
                    <button className="btn btn-dark" onClick={() => accept(b)}>Accept</button>
                  </div>
                </div>
              </div>
            );
          })}

          <div className="sec-head" style={{ marginTop: 24 }}><div className="sec-title">Upcoming <span className="n">{upcoming.length}</span></div></div>
          <div className="up-list">
            {upcoming.length === 0 && <div className="up-row" style={{ color: 'var(--muted)' }}>No upcoming calls. Share your booking link to get booked.</div>}
            {upcoming.map((b) => {
              const start = new Date(b.startsAt).getTime();
              const ms = start - Date.now();
              const live = ms <= 0;
              const today = isToday(b.startsAt, tz);
              const d = new Date(b.startsAt);
              return (
                <div className="up-row" key={b.id}>
                  <div className={`date-tile ${today ? 'today' : ''}`}>
                    <small>{today ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short', timeZone: tz })}</small>
                    <b>{d.toLocaleDateString('en-US', { day: 'numeric', timeZone: tz })}</b>
                  </div>
                  <div className="up-info">
                    <div className="nm"><span className="mini-av">{b.fanName[0]}</span>{b.fanName}{b.kind === 'brand' && <span className="chip">Brand</span>}</div>
                    <div className="mt"><Icon name={callIcon(b.callType)} size={13} />{fmtRange(b.startsAt, b.duration, tz)} · {callLabel(b)} · {inr(b.price)}</div>
                  </div>
                  <div className="up-right">
                    {live ? (
                      <><span className="live-chip"><i />Live</span><a className="btn btn-red btn-sm" href={meetUrl(b)} target="_blank" rel="noreferrer"><Icon name="video" size={14} />Join now</a></>
                    ) : ms <= 10 * 60000 ? (
                      <><span className="starts-in green"><Icon name="clock" size={12} />Starts in {relIn(ms)}</span><a className="btn btn-dark btn-sm" href={meetUrl(b)} target="_blank" rel="noreferrer"><Icon name="video" size={14} />Join</a></>
                    ) : today ? (
                      <span className="starts-in"><Icon name="clock" size={13} />Starts in {relIn(ms)}</span>
                    ) : (
                      <button className="btn btn-light btn-sm" onClick={() => setDetail(b)}>Details</button>
                    )}
                    <div className="menu-wrap" onClick={(e) => e.stopPropagation()}>
                      <button className="icon-btn" aria-label="More" onClick={() => setMenuFor(menuFor === b.id ? null : b.id)}><Icon name="more" size={16} /></button>
                      {menuFor === b.id && (
                        <div className="pop-menu">
                          <button onClick={() => { setMenuFor(null); setDetail(b); }}><Icon name="eye" size={14} />View details</button>
                          <button onClick={() => { setMenuFor(null); setDeclining(b); }}><Icon name="x" size={14} />Cancel this call</button>
                          <button className="danger" onClick={() => { setMenuFor(null); setConfirmAll(true); }}><Icon name="alert" size={14} />Cancel all upcoming calls</button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="side-col">
          <div className="mini-stats">
            <div className="mini-stat"><div className="l"><Icon name="bell" size={15} />Needs your response</div><div className="v">{String(s.needsResponse).padStart(2, '0')}</div><small>{s.needsFromFans} from fans · {s.needsFromBrands} from brands</small></div>
            <div className="mini-stat"><div className="l"><Icon name="calendar" size={15} />Upcoming this week</div><div className="v">{String(s.upcomingThisWeek).padStart(2, '0')}</div><small>{next ? `Next: ${isToday(next.startsAt, tz) ? 'Today' : fmtDay(next.startsAt, tz)}, ${fmtTime(next.startsAt, tz)}` : 'Nothing scheduled'}</small></div>
          </div>
          <div className="mini-stat earned"><div className="l"><Icon name="wallet2" size={15} />Earned from calls · {monthName}</div><div className="v">{inr(s.earnedThisMonth)}</div><small>{growth === null ? 'Your first month of calls' : `${growth >= 0 ? '+' : ''}${growth}% vs ${lastMonthName}`}</small></div>
          {next && <NextCall b={next} tz={tz} />}
          <div className="ai-card"><Icon name="sparkle" size={16} /><span className="t">{s.needsFromBrands ? `Your AI agent spoke with ${s.needsFromBrands} brand${s.needsFromBrands > 1 ? 's' : ''} — ${data.pending.filter((b) => b.kind === 'brand').map((b) => b.fanName).slice(0, 2).join(' and ')}` : 'Your AI agent has no new brand conversations'}</span><a onClick={() => setTab('brand')}>View all <Icon name="chevronRight" size={14} /></a></div>
          <BookingLinkCard user={user} />
        </div>
      </div>

      {detail && <DetailDrawer b={detail} tz={tz} onClose={() => setDetail(null)} onAccept={accept} onDecline={(b) => setDeclining(b)} />}
      {declining && <DeclineModal b={declining} tz={tz} onClose={() => setDeclining(null)} onConfirm={(body) => decline(declining, body)} />}
      {confirmAll && (
        <div className="modal-bg" onClick={() => setConfirmAll(false)}>
          <div className="modal confirm" onClick={(e) => e.stopPropagation()} role="dialog">
            <h3>Cancel all upcoming calls?</h3>
            <p>All {upcoming.length} upcoming calls will be cancelled. Everyone is refunded automatically and gets your booking link to pick another time.</p>
            <div className="two">
              <button className="btn btn-light" onClick={() => setConfirmAll(false)}>Keep calls</button>
              <button className="btn btn-red" onClick={cancelAll}>Cancel all calls</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function NextCall({ b, tz }) {
  const start = new Date(b.startsAt).getTime();
  const ms = start - Date.now();
  const live = ms <= 0;
  const canJoin = ms <= 10 * 60000;
  const opensAt = fmtTime(new Date(start - 10 * 60000), tz);
  const first = b.fanName.split(' ')[0];
  return (
    <div className="next-call">
      <div className="row1">
        {live ? <span className="pill"><i />Live now</span> : <span className="pill">Next call</span>}
        <span>{live ? `Started ${relIn(-ms)} ago` : `in ${relIn(ms)}`}</span>
      </div>
      <div className="who">
        <span className="av">{b.fanName[0]}</span>
        <div><b>{b.fanName}</b><small>{isToday(b.startsAt, tz) ? 'Today' : fmtDay(b.startsAt, tz)} · {fmtTime(b.startsAt, tz)} · {b.callType === 'video' ? 'Video' : 'Voice'} · {b.duration} min</small></div>
      </div>
      {live ? <a className="join live" href={meetUrl(b)} target="_blank" rel="noreferrer">Join now</a>
        : canJoin ? <a className="join" href={meetUrl(b)} target="_blank" rel="noreferrer">Join call</a>
          : <div className="join wait">Opens at {opensAt}</div>}
      <div className="foot">{live ? `${first} is waiting for you.` : canJoin ? `Check your camera and mic in the lobby before ${first} joins.` : 'You can join 10 minutes before the call.'}</div>
    </div>
  );
}

function DetailDrawer({ b, tz, onClose, onAccept, onDecline }) {
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const first = b.fanName.split(' ')[0];
  const pending = b.status === 'pending';
  return (
    <>
      <div className="drawer-bg" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-label={`${b.fanName} request`}>
        <div className="drawer-head">
          <span className="av">{b.fanName[0]}</span>
          <div>
            <b>{b.fanName}</b>
            <small>{b.fanHandle || b.fanEmail}{b.fanSince ? ` · Fan since ${b.fanSince}` : ''}</small>
            <div className="chips">
              <span className="chip">{b.priorCalls ? `Booked ${b.priorCalls} before` : 'First-time booking'}</span>
              {pending ? <span className="chip chip-orange"><Icon name="clock" size={12} />Respond in {hoursLeft(b.expiresAt)}h</span> : <span className="chip chip-green">Confirmed</span>}
            </div>
          </div>
          <button className="icon-btn close" onClick={onClose} aria-label="Close"><Icon name="x" size={18} /></button>
        </div>
        <div className="drawer-body">
          <div className="d-row"><span className="ic"><Icon name={callIcon(b.callType)} size={15} /></span><div><small>Call</small><b>{b.callType === 'video' ? 'Video call' : 'Voice call'} · {b.duration} min</b></div></div>
          <div className="d-row"><span className="ic"><Icon name="calendar" size={15} /></span><div><small>When</small><b>{fmtDay(b.startsAt, tz)} · {fmtRange(b.startsAt, b.duration, tz)} {tz === 'Asia/Kolkata' ? 'IST' : ''}</b>{pending && <p>The first request you accept for this time gets the slot.</p>}</div></div>
          <div className="d-row"><span className="ic"><Icon name="wallet2" size={15} /></span><div><small>Payment</small><b>{inr(b.price)} paid</b><p>{pending ? `Held safely until you accept. Refunded to ${first} automatically if you decline.` : `Released to you after the call. Refunded to ${first} if you cancel.`}</p></div></div>
          {b.message && <div className="d-msg"><small>Message from {first}</small><p>&ldquo;{b.message}&rdquo;</p></div>}
        </div>
        <div className="drawer-foot">
          {pending ? (
            <><button className="btn btn-light" style={{ color: 'var(--red)', borderColor: '#f0c9c9' }} onClick={() => onDecline(b)}>Decline</button><button className="btn btn-dark" onClick={() => onAccept(b)}>Accept</button></>
          ) : (
            <><button className="btn btn-light" style={{ color: 'var(--red)', borderColor: '#f0c9c9' }} onClick={() => onDecline(b)}>Cancel call</button><a className="btn btn-dark" href={meetUrl(b)} target="_blank" rel="noreferrer"><Icon name="video" size={14} />Open lobby</a></>
          )}
        </div>
      </aside>
    </>
  );
}

const REASONS = ["I'm not available then", 'Not something I offer', 'Fully booked this week', 'Other'];

function DeclineModal({ b, tz, onClose, onConfirm }) {
  const first = b.fanName.split(' ')[0];
  const cancelling = b.status === 'accepted';
  const [reason, setReason] = useState(REASONS[0]);
  const [msg, setMsg] = useState('');
  const [sendLink, setSendLink] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Decline request">
        <button className="icon-btn close" onClick={onClose} aria-label="Close"><Icon name="x" size={18} /></button>
        <h3>{cancelling ? `Cancel your call with ${first}?` : `Decline ${first}’s request?`}</h3>
        <div className="msub">{fmtDay(b.startsAt, tz)} · {fmtTime(b.startsAt, tz)} · {b.callType === 'video' ? 'Video' : 'Voice'} · {b.duration} min · {inr(b.price)}</div>
        <div className="m-label">Reason</div>
        <div className="pills">{REASONS.map((r) => <button key={r} className={`pill-opt ${reason === r ? 'on' : ''}`} onClick={() => setReason(r)}>{r}</button>)}</div>
        <div className="m-label">Message for {first} <span>(optional)</span></div>
        <div className="m-help">{first} will see this. A short note on why helps.</div>
        <div className="ta-wrap">
          <textarea value={msg} maxLength={300} onChange={(e) => setMsg(e.target.value)} placeholder={`e.g. “So sorry ${first}, I’m travelling that day — would love to chat another time!”`} rows={2} autoFocus />
          <div className="count">{msg.length} / 300</div>
        </div>
        <label className="check-line" onClick={() => setSendLink((v) => !v)}>
          <span className={`checkbox ${sendLink ? 'on' : ''}`} style={{ marginTop: 2 }}>{sendLink && <Icon name="check" size={12} stroke={3} />}</span>
          <span><b>Send my booking link so {first} can pick another time</b><small>They&apos;ll see your open times for the next 30 days.</small></span>
        </label>
        <div className="info-box"><Icon name="wallet2" size={15} />{first} gets {inr(b.price)} back automatically. The slot opens up for others.</div>
        <div className="modal-foot">
          <button className="btn btn-light" onClick={onClose}>Cancel</button>
          <button className="btn btn-red" disabled={busy} onClick={async () => { setBusy(true); await onConfirm({ reason, message: msg, sendLink }); setBusy(false); }}>
            {busy ? <span className="spinner" /> : cancelling ? 'Cancel call' : 'Decline request'}
          </button>
        </div>
      </div>
    </div>
  );
}

