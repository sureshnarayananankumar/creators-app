import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import Icon from '../components/Icon.jsx';

const ShellCtx = createContext(null);
export const useShell = () => useContext(ShellCtx);

const NAV = [
  { group: 'Overview', items: [['Home', 'home', '/dashboard'], ['Bookings', 'calendar', '/dashboard/bookings'], ['Messages', 'message', '/dashboard/messages', 'messages'], ['Analytics', 'chart', '/dashboard/analytics']] },
  { group: 'Main', items: [['Brands & Work', 'handshake', '/dashboard/brands', 'brands'], ['DM Automation', 'bolt', '/dashboard/dm-automation'], ['Scheduling Posts', 'posts', '/dashboard/scheduling']] },
  { group: 'More', items: [['Wallet & Earnings', 'wallet', '/dashboard/wallet'], ['Learn & Earn', 'book', '/dashboard/learn']] },
];

export const initials = (u) => ((u.firstName?.[0] || '') + (u.lastName?.[0] || '') || u.username?.[0] || 'U').toUpperCase();

export default function Layout() {
  const { user, logout } = useApp();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const guard = useRef(null); // fn(path) -> true if navigation was intercepted
  const [note, setNote] = useState(null);
  const [badges, setBadges] = useState({});
  const dismissed = useRef(JSON.parse(sessionStorage.getItem('dismissedCalls') || '{}'));
  const snoozed = useRef({});

  useEffect(() => { setOpen(false); setMenu(false); }, [loc.pathname]);

  const go = useCallback((path) => {
    if (guard.current && guard.current(path)) return;
    nav(path);
  }, [nav]);

  // Upcoming-call notifications on any dashboard page: 10 minutes before, and once the call starts.
  useEffect(() => {
    let stop = false;
    async function check() {
      try {
        const [d, sum] = await Promise.all([api('/bookings'), api('/summary').catch(() => null)]);
        if (stop) return;
        if (sum) setBadges(sum.badges);
        const now = Date.now();
        let found = null;
        for (const b of d.upcoming) {
          const s = new Date(b.startsAt).getTime();
          const e = s + b.duration * 60000;
          if (now >= s && now < e) { found = { b, phase: 'live' }; break; }
          if (s - now <= 10 * 60000 && s > now) { found = { b, phase: 'soon' }; break; }
        }
        if (found) {
          const key = `${found.b.id}:${found.phase}`;
          if (dismissed.current[key] || (snoozed.current[key] && snoozed.current[key] > now)) found = null;
        }
        setNote(found);
      } catch { /* ignore */ }
    }
    check();
    const t = setInterval(check, 30000);
    return () => { stop = true; clearInterval(t); };
  }, []);

  useEffect(() => {
    const t = setTimeout(() => api('/summary').then((s) => setBadges(s.badges)).catch(() => {}), 1500);
    return () => clearTimeout(t);
  }, [loc.pathname, loc.search]);

  const dismissNote = (snoozeMin) => {
    if (!note) return;
    const key = `${note.b.id}:${note.phase}`;
    if (snoozeMin) snoozed.current[key] = Date.now() + snoozeMin * 60000;
    else { dismissed.current[key] = true; sessionStorage.setItem('dismissedCalls', JSON.stringify(dismissed.current)); }
    setNote(null);
  };

  const navClick = (e, path) => {
    if (guard.current && guard.current(path)) e.preventDefault();
  };

  return (
    <ShellCtx.Provider value={{ guard, go }}>
      <div className="shell">
        <div className="mobile-bar">
          <button className="icon-btn" onClick={() => setOpen(true)} aria-label="Open menu"><Icon name="menu" size={20} /></button>
          <div className="brand"><i />Creators.app</div>
          <span style={{ width: 32 }} />
        </div>
        {open && <div className="side-scrim" onClick={() => setOpen(false)} />}
        <aside className={`sidebar ${open ? 'open' : ''}`}>
          <Link to="/dashboard" className="brand" style={{ textDecoration: 'none' }} onClick={(e) => navClick(e, '/dashboard')}><i />Creators.app</Link>
          <div className="side-label">Your website</div>
          <Link className="site-link" to={`/book/${user.username}`} target="_blank">
            <span className="av">{user.avatar ? <img src={user.avatar} alt="" /> : initials(user)}</span>
            <span>creators.app/{user.username}</span>
            <Icon name="chevronRight" size={16} />
          </Link>
          {NAV.map((g) => (
            <div className="nav-group" key={g.group}>
              <div className="side-label">{g.group}</div>
              {g.items.map(([label, icon, to, badge]) => (
                <NavLink key={to} to={to} end={to === '/dashboard'} onClick={(e) => navClick(e, to)}
                  className={({ isActive }) => `nav-item ${isActive || (to === '/dashboard/bookings' && loc.pathname.startsWith(to)) ? 'active' : ''}`}>
                  <Icon name={icon} size={17} />{label}{badge && badges[badge] ? <span className="badge">{badges[badge] > 9 ? '9+' : badges[badge]}</span> : null}
                </NavLink>
              ))}
            </div>
          ))}
          <div className="side-user">
            {menu && (
              <div className="user-menu">
                <Link to={`/book/${user.username}`} target="_blank"><Icon name="arrowUpRight" size={15} />View booking page</Link>
                <button onClick={() => { setMenu(false); go('/onboarding/website'); }}><Icon name="image" size={15} />Customize website</button>
                <button onClick={async () => { await logout(); nav('/'); }}><Icon name="logout" size={15} />Log out</button>
              </div>
            )}
            <button onClick={() => setMenu((m) => !m)} aria-expanded={menu}>
              <span className="av">{user.avatar ? <img src={user.avatar} alt="" /> : initials(user)}</span>
              <span className="who"><b>{[user.firstName, user.lastName].filter(Boolean).join(' ')}</b><small>{user.email || user.phone}</small></span>
              <span className="chev"><Icon name="chevronUp" size={12} /><Icon name="chevronDown" size={12} /></span>
            </button>
          </div>
        </aside>
        <main className="main"><Outlet /></main>
      </div>
      {note && (
        <div className="call-note" role="alert">
          <button className="icon-btn x" onClick={() => dismissNote()} aria-label="Dismiss"><Icon name="x" size={14} /></button>
          <div className="top">
            <div className="av">{note.b.fanName[0]}</div>
            <div>
              {note.phase === 'live'
                ? <small className="live"><i />Live now</small>
                : <small>Starts in {Math.max(1, Math.round((new Date(note.b.startsAt) - Date.now()) / 60000))} min</small>}
              <b>{note.phase === 'live' ? `${note.b.fanName.split(' ')[0]} is waiting — your call has started` : `Your call with ${note.b.fanName.split(' ')[0]} is coming up`}</b>
              <div className="meta">{note.b.fanName} · {note.b.callType === 'video' ? 'Video' : 'Voice'} · {note.b.duration} min</div>
            </div>
          </div>
          <div className="acts">
            {note.phase === 'live' ? (
              <>
                <button className="btn btn-light" onClick={() => dismissNote()}>Dismiss</button>
                <button className="btn btn-red" onClick={() => { dismissNote(); go('/dashboard/bookings'); }}><Icon name="video" size={14} />Join now</button>
              </>
            ) : (
              <>
                <button className="btn btn-light" onClick={() => dismissNote(5)}>Remind me in 5 min</button>
                <button className="btn btn-dark" onClick={() => { dismissNote(); go('/dashboard/bookings'); }}><Icon name="video" size={14} />Open lobby</button>
              </>
            )}
          </div>
        </div>
      )}
    </ShellCtx.Provider>
  );
}
