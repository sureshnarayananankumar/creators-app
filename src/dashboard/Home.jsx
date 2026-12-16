import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, inr } from '../api.js';
import { useApp } from '../App.jsx';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function Home() {
  const { user } = useApp();
  const [data, setData] = useState(null);
  useEffect(() => { api('/bookings').then(setData).catch(() => setData({ error: true })); }, []);

  return (
    <div>
      <div className="home-greet">
        <h1>{greeting()}, {user.firstName}</h1>
        <p>Here&apos;s what&apos;s happening with your page today.</p>
      </div>
      {!data ? (
        <>
          <div className="sk-row">{[0, 1, 2, 3].map((i) => <div className="sk-card" key={i}><div className="sk" style={{ width: '45%' }} /><div className="sk g" /></div>)}</div>
          <div className="sk-2">{[0, 1].map((i) => (
            <div className="sk-big" key={i}>
              {[70, 45, 70, 45, 70, 45].map((w, k) => <div key={k} className="sk" style={{ width: `${w}%`, background: k ? '#ececee' : '#e3e2de' }} />)}
            </div>
          ))}</div>
        </>
      ) : data.error ? (
        <div className="placeholder-page">Couldn&apos;t load your dashboard. Refresh to try again.</div>
      ) : (
        <>
          <div className="home-quick">
            <Link className="quick" to="/dashboard/bookings"><small>Needs your response</small><b>{String(data.stats.needsResponse).padStart(2, '0')}</b><small>Booking requests waiting</small></Link>
            <Link className="quick" to="/dashboard/bookings"><small>Upcoming this week</small><b>{String(data.stats.upcomingThisWeek).padStart(2, '0')}</b><small>Calls on your calendar</small></Link>
            <Link className="quick" to="/dashboard/bookings"><small>Earned from calls</small><b>{inr(data.stats.earnedThisMonth)}</b><small>This month</small></Link>
          </div>
          <div className="sk-2">{[0, 1].map((i) => (
            <div className="sk-big" key={i}>
              {[70, 45, 70, 45, 70, 45].map((w, k) => <div key={k} className="sk" style={{ width: `${w}%`, background: k ? '#ececee' : '#e3e2de' }} />)}
            </div>
          ))}</div>
        </>
      )}
    </div>
  );
}
