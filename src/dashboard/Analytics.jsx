import { useEffect, useState } from 'react';
import { api, cached, inr } from '../api.js';
import Icon from '../components/Icon.jsx';
import { Loading, Seg } from './ui.jsx';

export default function Analytics() {
  const [months, setMonths] = useState(6);
  const [d, setD] = useState(() => cached('/analytics?months=6') ?? null);
  const [hover, setHover] = useState(null);
  useEffect(() => { const c = cached(`/analytics?months=${months}`); if (c) setD(c); api(`/analytics?months=${months}`).then(setD); }, [months]);
  if (!d) return <Loading />;

  const max = Math.max(1, ...d.series.map((s) => s.calls + s.deals));
  const t = d.totals;
  const statusMax = Math.max(1, ...d.status.map((s) => s.count));
  const wdMax = Math.max(1, ...d.weekday.map((w) => w.count));
  const callTotal = d.split.video + d.split.voice || 1;
  const mLabel = (m) => new Date(`${m}-15`).toLocaleDateString('en-US', { month: 'short' });

  return (
    <div>
      <div className="page-head">
        <div><h1>Analytics</h1><p>How your bookings, brand deals and content are performing.</p></div>
        <div className="page-actions"><Seg value={months} onChange={setMonths} options={[[3, '3 months'], [6, '6 months'], [12, '12 months']]} /></div>
      </div>
      <div className="stats">
        {[
          ['Revenue', inr(t.revenue), 'wallet2', `Last ${months} months`],
          ['Booking requests', t.requests, 'calendar', `${t.acceptance}% accepted`],
          ['Average call value', inr(t.avgCall), 'video', 'Per accepted call'],
          ['Auto-replies sent', t.autoReplies, 'bolt', `${t.published} post${t.published === 1 ? '' : 's'} published`],
        ].map(([l, v, ic, sub]) => (
          <div className="stat" key={l}>
            <div className="top"><div className="lbl"><span className="ic"><Icon name={ic} size={12} /></span>{l}</div><div className="val">{v}</div></div>
            <div className="delta" style={{ color: 'var(--muted)' }}>{sub}</div>
          </div>
        ))}
      </div>
      <div className="b-grid">
        <div className="home-col">
          <section className="card panel">
            <div className="panel-head"><h3>Revenue by month</h3><span className="legend"><i className="lg-calls" />Calls<i className="lg-deals" />Brand deals</span></div>
            <div className="bars" role="img" aria-label="Revenue by month">
              {d.series.map((s) => {
                const total = s.calls + s.deals;
                return (
                  <div className="bar-col" key={s.month} onMouseEnter={() => setHover(s)} onMouseLeave={() => setHover(null)}>
                    <div className="bar-stack" style={{ height: `${(total / max) * 100}%` }}>
                      <span className="b-deals" style={{ flex: s.deals || 0.0001 }} />
                      <span className="b-calls" style={{ flex: s.calls || 0.0001 }} />
                    </div>
                    <small>{mLabel(s.month)}</small>
                    {hover === s && <div className="bar-tip"><b>{inr(total)}</b>Calls {inr(s.calls)}<br />Deals {inr(s.deals)}</div>}
                  </div>
                );
              })}
            </div>
          </section>
          <section className="card panel">
            <div className="panel-head"><h3>Requests by status</h3></div>
            {d.status.map((s) => (
              <div className="hbar" key={s.status}>
                <span className="hl">{s.status[0].toUpperCase() + s.status.slice(1)}</span>
                <span className="track"><i className={`st-${s.status}`} style={{ width: `${(s.count / statusMax) * 100}%` }} /></span>
                <b>{s.count}</b>
              </div>
            ))}
          </section>
          <section className="card panel">
            <div className="panel-head"><h3>Busiest days</h3><small className="muted-line" style={{ margin: 0 }}>Accepted calls by weekday</small></div>
            <div className="bars small">
              {d.weekday.map((w) => (
                <div className="bar-col" key={w.day}><div className="bar-stack" style={{ height: `${(w.count / wdMax) * 100}%` }}><span className="b-calls" style={{ flex: 1 }} /></div><small>{w.day}</small></div>
              ))}
            </div>
          </section>
        </div>
        <div className="side-col">
          <section className="card panel">
            <div className="panel-head"><h3>Call types</h3></div>
            <div className="split-bar"><i style={{ width: `${(d.split.video / callTotal) * 100}%` }} /></div>
            <div className="split-legend"><span><i className="lg-calls" />Video · {d.split.video}</span><span><i className="lg-deals" />Voice · {d.split.voice}</span></div>
            <div className="split-legend" style={{ marginTop: 12 }}><span>Fan requests · <b>{d.split.fans}</b></span><span>Brand requests · <b>{d.split.brands}</b></span></div>
          </section>
          <section className="card panel">
            <div className="panel-head"><h3>Top fans</h3></div>
            {d.topFans.length === 0 ? <p className="muted-line">No completed calls yet.</p> : d.topFans.map((f, i) => (
              <div className="list-row" key={f.name}>
                <span className="rank">{i + 1}</span>
                <div className="lr-main"><b>{f.name}</b><small>{f.calls} call{f.calls > 1 ? 's' : ''}</small></div>
                <span className="lr-right"><b>{inr(f.spent)}</b></span>
              </div>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}
