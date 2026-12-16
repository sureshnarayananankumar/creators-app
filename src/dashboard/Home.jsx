import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, cached, inr, fmtDay, fmtTime, isToday } from '../api.js';
import { useApp } from '../App.jsx';
import Icon from '../components/Icon.jsx';
import { BookingLinkCard } from './shared.jsx';
import { PLATFORM, fmtDateTime, timeAgo } from './ui.jsx';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function Skeleton() {
  return (
    <>
      <div className="sk-row">{[0, 1, 2, 3].map((i) => <div className="sk-card" key={i}><div className="sk" style={{ width: '45%' }} /><div className="sk g" /></div>)}</div>
      <div className="sk-2">{[0, 1].map((i) => (
        <div className="sk-big" key={i}>{[70, 45, 70, 45, 70, 45].map((w, k) => <div key={k} className="sk" style={{ width: `${w}%`, background: k ? '#ececee' : '#e3e2de' }} />)}</div>
      ))}</div>
    </>
  );
}

export default function Home() {
  const { user } = useApp();
  const [b, setB] = useState(() => cached('/bookings') ?? null);
  const [s, setS] = useState(() => cached('/summary') ?? null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    Promise.all([api('/bookings'), api('/summary')]).then(([x, y]) => { setB(x); setS(y); }).catch(() => setErr(true));
  }, []);

  const head = (
    <div className="home-greet">
      <h1>{greeting()}, {user.firstName}</h1>
      <p>Here&apos;s what&apos;s happening with your page today.</p>
    </div>
  );
  if (err) return <div>{head}<div className="placeholder-page">Couldn&apos;t load your dashboard. Refresh to try again.</div></div>;
  if (!b || !s) return <div>{head}<Skeleton /></div>;

  const tz = b.timezone;
  const next = b.upcoming[0];
  return (
    <div>
      {head}
      <div className="home-stats">
        <Link className="quick" to="/dashboard/bookings"><span className="ql"><Icon name="bell" size={14} />Needs your response</span><b>{String(b.stats.needsResponse).padStart(2, '0')}</b><small>Booking requests waiting</small></Link>
        <Link className="quick" to="/dashboard/bookings"><span className="ql"><Icon name="calendar" size={14} />Upcoming this week</span><b>{String(b.stats.upcomingThisWeek).padStart(2, '0')}</b><small>Calls on your calendar</small></Link>
        <Link className="quick" to="/dashboard/wallet"><span className="ql"><Icon name="wallet2" size={14} />Available balance</span><b>{inr(s.wallet.available)}</b><small>{inr(s.wallet.pending)} pending</small></Link>
        <Link className="quick" to="/dashboard/messages"><span className="ql"><Icon name="message" size={14} />Unread messages</span><b>{String(s.badges.messages).padStart(2, '0')}</b><small>{s.automations.runs} auto-replies sent</small></Link>
      </div>

      <div className="b-grid">
        <div className="home-col">
          <section className="card panel">
            <div className="panel-head"><h3>Needs your response</h3><Link to="/dashboard/bookings" className="view-link">Open Bookings <Icon name="chevronRight" size={14} /></Link></div>
            {b.pending.length === 0 ? <p className="muted-line">You&apos;re all caught up.</p> : b.pending.slice(0, 3).map((r) => (
              <div className="list-row" key={r.id}>
                <span className="mini-av">{r.fanName[0]}</span>
                <div className="lr-main"><b>{r.fanName}{r.kind === 'brand' && <span className="chip" style={{ marginLeft: 8 }}>Brand</span>}</b><small>{r.callType === 'video' ? 'Video' : 'Voice'} · {r.duration} min · {fmtDay(r.startsAt, tz)}, {fmtTime(r.startsAt, tz)}</small></div>
                <span className="lr-right"><b>{inr(r.price)}</b></span>
              </div>
            ))}
          </section>

          <section className="card panel">
            <div className="panel-head"><h3>Upcoming calls</h3><Link to="/dashboard/bookings" className="view-link">See all <Icon name="chevronRight" size={14} /></Link></div>
            {b.upcoming.length === 0 ? <p className="muted-line">No calls booked yet. Share your booking link to get started.</p> : b.upcoming.slice(0, 4).map((u) => {
              const d = new Date(u.startsAt); const today = isToday(u.startsAt, tz);
              return (
                <div className="list-row" key={u.id}>
                  <div className={`date-tile sm ${today ? 'today' : ''}`}><small>{today ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short', timeZone: tz })}</small><b>{d.toLocaleDateString('en-US', { day: 'numeric', timeZone: tz })}</b></div>
                  <div className="lr-main"><b>{u.fanName}</b><small>{fmtTime(u.startsAt, tz)} · {u.callType === 'video' ? 'Video' : 'Voice'} · {u.duration} min</small></div>
                  <span className="lr-right">{inr(u.price)}</span>
                </div>
              );
            })}
          </section>

          <section className="card panel">
            <div className="panel-head"><h3>Scheduled posts</h3><Link to="/dashboard/scheduling" className="view-link">Planner <Icon name="chevronRight" size={14} /></Link></div>
            {s.nextPosts.length === 0 ? <p className="muted-line">Nothing scheduled. <Link to="/dashboard/scheduling">Schedule a post</Link></p> : s.nextPosts.map((p) => (
              <div className="list-row" key={p.id}>
                <span className="mini-av sq"><Icon name="posts" size={13} /></span>
                <div className="lr-main"><b className="ellip">{p.caption}</b><small>{PLATFORM[p.platform]} · {p.format} · {fmtDateTime(p.scheduled_at)}</small></div>
              </div>
            ))}
          </section>
        </div>

        <div className="side-col">
          {next && (
            <div className="next-call">
              <div className="row1"><span className="pill">Next call</span><span>{isToday(next.startsAt, tz) ? 'Today' : fmtDay(next.startsAt, tz)}</span></div>
              <div className="who"><span className="av">{next.fanName[0]}</span><div><b>{next.fanName}</b><small>{fmtTime(next.startsAt, tz)} · {next.callType === 'video' ? 'Video' : 'Voice'} · {next.duration} min</small></div></div>
              <Link className="join" to="/dashboard/bookings">Go to Bookings</Link>
            </div>
          )}
          <section className="card panel">
            <div className="panel-head"><h3>Recent messages</h3><Link to="/dashboard/messages" className="view-link">Inbox <Icon name="chevronRight" size={14} /></Link></div>
            {s.recentThreads.map((t) => (
              <Link to={`/dashboard/messages?t=${t.id}`} className="list-row link" key={t.id}>
                <span className="mini-av">{t.fan_name[0]}</span>
                <div className="lr-main"><b>{t.fan_name}{t.unread > 0 && <i className="dot" />}</b><small className="ellip">{t.last_body}</small></div>
                <span className="lr-time">{timeAgo(t.last_at)}</span>
              </Link>
            ))}
          </section>
          <BookingLinkCard user={user} />
        </div>
      </div>
    </div>
  );
}
