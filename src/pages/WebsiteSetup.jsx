import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import Icon from '../components/Icon.jsx';

export const COLORS = { purple: '#5b34f5', charcoal: '#0b0b0c', orange: '#f25a0f', red: '#e4302b' };
const FONTS = ['Geist', 'Figtree', 'DM Sans', 'Urbanist'];

export function SitePreview({ user, color, font }) {
  const accent = COLORS[color] || COLORS.purple;
  return (
    <div className="site" style={{ '--accent': accent, fontFamily: `'${font}', sans-serif` }}>
      <div className="site-nav">
        <div className="tabs"><span className="on">Home</span><span>Exclusive</span></div>
        <div className="right"><span>Log In</span><span className="join">Join</span><Icon name="send" size={12} /></div>
      </div>
      <div className="site-cols">
        <div>
          <div className="site-profile">
            <div className="site-cover" />
            <div className="site-avatar" style={user.avatar ? { backgroundImage: `url(${user.avatar})` } : undefined} />
            <div className="site-name">{[user.firstName, user.lastName].filter(Boolean).join(' ') || 'Your Name'} <Icon name="verified" size={9} /></div>
            <div className="site-bio">Creator on Creators.app · sharing what&apos;s helping me build a life that feels good, one mindful step at a time <b>see more</b></div>
            <div className="site-btns"><span className="p">Send Enquiry</span><span className="s">Connect ⌄</span></div>
          </div>
          <div className="site-high">Highlights<div className="row"><span /><span /><span /><span /></div></div>
        </div>
        <div className="site-feed">
          <div className="filters"><span className="on">All</span><span>Members Only</span><span>Public</span></div>
          <h6>Recent</h6>
          <div className="meta">📌 Pinned · 1h ago</div>
          <div className="mosaic"><span><Icon name="image" size={12} /></span><span><Icon name="image" size={10} /></span><span><Icon name="image" size={10} /></span><span><Icon name="image" size={10} /></span><span className="more">+3</span></div>
          <div className="site-post">Sunday market haul + what&apos;s in my studio bag this week</div>
          <div className="meta">2h ago</div>
          <div className="site-post">Three things I wish someone told me before my first year of teaching yoga: your body will not look like your students&apos; bodies, rest is a practice not a reward, and the… <b>see more</b></div>
          <div className="meta">5h ago</div>
          <div className="mosaic three"><span><Icon name="image" size={12} /></span><span><Icon name="image" size={10} /></span><span><Icon name="image" size={10} /></span></div>
          <div className="site-post">Studio shoot</div>
        </div>
        <div>
          <div className="site-event"><span className="pill">● UPCOMING EVENT</span><div>Live Q&amp;A: Building a Slow Morning Routine</div><span className="rem">Set Reminder</span></div>
          <div className="site-subs">
            <h6><span>Subscriptions</span><span>View all ›</span></h6>
            <div className="site-sub">Community<b>₹199 <small>/mo</small></b>Community posts &amp; Lives<span>Subscribe</span></div>
            <div className="site-sub">Inner Circle<b>₹599 <small>/mo</small></b>Everything + 1:1 access<span>Subscribe</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function WebsiteSetup() {
  const nav = useNavigate();
  const { user, setUser, toast } = useApp();
  const [color, setColor] = useState(user.siteColor || 'purple');
  const [font, setFont] = useState(user.siteFont || 'Geist');
  const [busy, setBusy] = useState('');

  async function finish(to, which) {
    setBusy(which);
    try {
      const r = await api('/website', { method: 'PUT', body: { color, font } });
      setUser(r.user);
      if (which === 'build') toast('Your website is ready');
      nav(to);
    } catch (e) { toast(e.message, { tone: 'error' }); } finally { setBusy(''); }
  }

  return (
    <div className="website-page">
      <h1>Here&apos;s your website</h1>
      <p>Preview and customize the look — you can always change this later.</p>
      <div className="website-grid">
        <div className="browser">
          <div className="browser-bar"><i /><i /><i /><span className="url">creators.app/{user.username}</span></div>
          <div className="browser-body"><SitePreview user={user} color={color} font={font} /></div>
        </div>
        <div>
          <div className="mk-card">
            <h3>Make it yours</h3>
            <p className="desc">Pick a look for your site. You can change this anytime.</p>
            <div className="mk-label">Color</div>
            <div className="swatches">
              {Object.entries(COLORS).map(([k, v]) => (
                <button key={k} className={`swatch ${color === k ? 'on' : ''}`} onClick={() => setColor(k)} aria-pressed={color === k}>
                  <i style={{ background: v }} />{k[0].toUpperCase() + k.slice(1)}
                </button>
              ))}
            </div>
            <div className="mk-label">Font</div>
            <div className="fonts">
              {FONTS.map((f) => (
                <button key={f} className={`font-opt ${font === f ? 'on' : ''}`} onClick={() => setFont(f)} style={{ fontFamily: `'${f}', sans-serif` }} aria-pressed={font === f}>
                  <b>Aa</b>{f}
                </button>
              ))}
            </div>
          </div>
          <div className="mk-perks">
            <div><Icon name="image" size={15} />Post exclusive content for your subscribers</div>
            <div><Icon name="card" size={15} />Sell memberships &amp; one-off unlocks</div>
            <div><Icon name="link" size={15} />Replace every other bio link with this one</div>
          </div>
        </div>
      </div>
      <div className="website-actions">
        <button className="btn btn-purple" style={{ background: COLORS[color] }} onClick={() => finish('/dashboard/bookings', 'build')} disabled={!!busy}>
          {busy === 'build' ? <span className="spinner" /> : 'Complete Building the Website'}
        </button>
        <button className="btn btn-light" onClick={() => finish('/dashboard', 'skip')} disabled={!!busy}>Skip to Dashboard</button>
      </div>
    </div>
  );
}
