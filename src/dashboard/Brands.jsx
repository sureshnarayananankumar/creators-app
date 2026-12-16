import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, cached, inr, fmtDay, fmtTime } from '../api.js';
import { useApp } from '../App.jsx';
import Icon from '../components/Icon.jsx';
import { Confirm, Empty, Field, Loading, Modal, Seg } from './ui.jsx';

const STAGES = [['new', 'New'], ['negotiating', 'Negotiating'], ['active', 'In progress'], ['completed', 'Completed'], ['declined', 'Declined']];
const stageLabel = Object.fromEntries(STAGES);
const BLANK = { brand: '', contact: '', deliverable: '', amount: '', barter: false, stage: 'new', dueDate: '', notes: '' };

export default function Brands() {
  const { toast } = useApp();
  const [data, setData] = useState(() => cached('/deals') ?? null);
  const [view, setView] = useState('board');
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const load = () => api('/deals').then(setData);
  useEffect(() => { load(); }, []);
  if (!data) return <Loading />;

  const { deals, brandCalls } = data;
  const open = deals.filter((d) => ['new', 'negotiating', 'active'].includes(d.stage));
  const pipeline = open.reduce((s, d) => s + d.amount, 0);
  const won = deals.filter((d) => d.stage === 'completed').reduce((s, d) => s + d.amount, 0);
  const pendingCalls = brandCalls.filter((b) => b.status === 'pending');

  async function move(d, stage) {
    setData((x) => ({ ...x, deals: x.deals.map((y) => (y.id === d.id ? { ...y, stage } : y)) }));
    try { await api(`/deals/${d.id}`, { method: 'PUT', body: { stage } }); toast(`${d.brand} moved to ${stageLabel[stage]}`); } catch (e) { toast(e.message, { tone: 'error' }); load(); }
  }

  return (
    <div>
      <div className="page-head">
        <div><h1>Brands &amp; Work</h1><p>Track collab enquiries, deliverables and payments in one place.</p></div>
        <div className="page-actions"><button className="btn btn-dark" onClick={() => setEdit(BLANK)}><Icon name="plus" size={15} />Add deal</button></div>
      </div>
      <div className="mini-stats three" style={{ marginBottom: 22 }}>
        <div className="mini-stat"><div className="l"><Icon name="handshake" size={15} />Open deals</div><div className="v">{String(open.length).padStart(2, '0')}</div><small>{deals.filter((d) => d.stage === 'new').length} new · {deals.filter((d) => d.stage === 'negotiating').length} negotiating</small></div>
        <div className="mini-stat"><div className="l"><Icon name="trendUp" size={15} />Pipeline value</div><div className="v">{inr(pipeline)}</div><small>Across open deals</small></div>
        <div className="mini-stat"><div className="l"><Icon name="wallet2" size={15} />Earned from brands</div><div className="v">{inr(won)}</div><small>Completed deals</small></div>
      </div>

      {pendingCalls.length > 0 && (
        <div className="card panel" style={{ marginBottom: 18 }}>
          <div className="panel-head"><h3>Brand call requests</h3><Link className="view-link" to="/dashboard/bookings">Respond in Bookings <Icon name="chevronRight" size={14} /></Link></div>
          {pendingCalls.map((b) => (
            <div className="list-row" key={b.id}>
              <span className="mini-av">{b.fan_name[0]}</span>
              <div className="lr-main"><b>{b.fan_name}</b><small>{b.call_type === 'video' ? 'Video' : 'Voice'} · {b.duration} min · {fmtDay(b.starts_at, 'Asia/Kolkata')}, {fmtTime(b.starts_at, 'Asia/Kolkata')}</small></div>
              <span className="chip chip-orange">Needs response</span>
            </div>
          ))}
        </div>
      )}

      <div className="toolbar"><Seg value={view} onChange={setView} options={[['board', 'Board'], ['list', 'List']]} /></div>
      {deals.length === 0 ? <Empty icon="handshake" title="No deals yet" text="Add a brand collab to track its deliverables, due date and payment." action={<button className="btn btn-dark" onClick={() => setEdit(BLANK)}>Add deal</button>} />
        : view === 'board' ? (
          <div className="board">
            {STAGES.filter(([s]) => s !== 'declined').map(([s, l]) => {
              const items = deals.filter((d) => d.stage === s);
              return (
                <div className="col" key={s}>
                  <div className="col-head"><b>{l}</b><span className="n">{items.length}</span></div>
                  {items.map((d) => <DealCard key={d.id} d={d} onOpen={() => setEdit(toForm(d))} onMove={move} />)}
                  {items.length === 0 && <div className="col-empty">No deals</div>}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="up-list">
            {deals.map((d) => (
              <div className="up-row" key={d.id}>
                <span className="mini-av lg">{d.brand[0]}</span>
                <div className="up-info"><div className="nm">{d.brand}</div><div className="mt" style={{ paddingLeft: 0 }}>{d.deliverable}{d.due_date ? ` · Due ${new Date(d.due_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : ''}</div></div>
                <div className="up-right">
                  <b>{d.barter ? 'Barter' : inr(d.amount)}</b>
                  <span className={`chip ${d.stage === 'completed' ? 'chip-green' : d.stage === 'declined' ? 'chip-red' : d.stage === 'new' ? 'chip-orange' : ''}`}>{stageLabel[d.stage]}</span>
                  <button className="btn btn-light btn-sm" onClick={() => setEdit(toForm(d))}>Open</button>
                </div>
              </div>
            ))}
          </div>
        )}
      {edit && <DealModal value={edit} onClose={() => setEdit(null)} onDelete={edit.id ? () => { setDel(edit); setEdit(null); } : null}
        onSaved={(m) => { setEdit(null); toast(m); load(); }} />}
      {del && <Confirm title={`Delete the ${del.brand} deal?`} text="This removes it from your pipeline." confirmLabel="Delete" danger onCancel={() => setDel(null)}
        onConfirm={async () => { await api(`/deals/${del.id}`, { method: 'DELETE' }); setDel(null); toast('Deal deleted'); load(); }} />}
    </div>
  );
}

const toForm = (d) => ({ id: d.id, brand: d.brand, contact: d.contact || '', deliverable: d.deliverable || '', amount: d.amount, barter: d.barter, stage: d.stage, dueDate: d.due_date ? new Date(d.due_date).toISOString().slice(0, 10) : '', notes: d.notes || '' });

function DealCard({ d, onOpen, onMove }) {
  const idx = STAGES.findIndex(([s]) => s === d.stage);
  const next = STAGES[idx + 1] && STAGES[idx + 1][0] !== 'declined' ? STAGES[idx + 1] : null;
  const overdue = d.due_date && d.stage !== 'completed' && new Date(d.due_date) < new Date(new Date().toDateString());
  return (
    <div className="deal" role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => e.key === 'Enter' && onOpen()}>
      <div className="dl-top"><span className="mini-av">{d.brand[0]}</span><b>{d.brand}</b><span className="dl-amt">{d.barter ? 'Barter' : inr(d.amount)}</span></div>
      <p>{d.deliverable}</p>
      <div className="dl-foot">
        {d.due_date ? <span className={`chip ${overdue ? 'chip-red' : ''}`}><Icon name="calendar" size={11} />{new Date(d.due_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span> : <span />}
        {next && <button className="linkish" onClick={(e) => { e.stopPropagation(); onMove(d, next[0]); }}>Move to {next[1]} <Icon name="chevronRight" size={12} /></button>}
      </div>
    </div>
  );
}

function DealModal({ value, onClose, onSaved, onDelete }) {
  const [f, setF] = useState(value);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function save() {
    setBusy(true); setErr('');
    try {
      if (f.id) await api(`/deals/${f.id}`, { method: 'PUT', body: f }); else await api('/deals', { method: 'POST', body: f });
      onSaved(f.id ? 'Deal updated' : 'Deal added');
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  return (
    <Modal title={f.id ? f.brand : 'Add a brand deal'} sub={f.id ? 'Update the deal details or move it along.' : 'Keep track of what you owe and what you’re owed.'} onClose={onClose}
      footer={<>{onDelete && <button className="btn btn-ghost" style={{ color: 'var(--red)', marginRight: 'auto' }} onClick={onDelete}>Delete</button>}<button className="btn btn-light" onClick={onClose}>Cancel</button><button className="btn btn-dark" onClick={save} disabled={busy}>{busy ? <span className="spinner" /> : f.id ? 'Save changes' : 'Add deal'}</button></>}>
      <div className="f-grid">
        <Field label="Brand"><input className="field-input sm" value={f.brand} onChange={set('brand')} placeholder="e.g. Nike" autoFocus={!f.id} /></Field>
        <Field label="Contact" optional><input className="field-input sm" value={f.contact} onChange={set('contact')} placeholder="name@brand.com" /></Field>
      </div>
      <Field label="Deliverables"><input className="field-input sm" value={f.deliverable} onChange={set('deliverable')} placeholder="e.g. 2 reels + 3 stories" /></Field>
      <div className="f-grid">
        <Field label="Fee (₹)"><input className="field-input sm" inputMode="numeric" value={f.barter ? '' : f.amount} disabled={f.barter} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/\D/g, '') })} placeholder={f.barter ? 'Product exchange' : '25000'} /></Field>
        <Field label="Due date" optional><input type="date" className="field-input sm" value={f.dueDate} onChange={set('dueDate')} /></Field>
      </div>
      <label className="check-line" onClick={(e) => { e.preventDefault(); setF({ ...f, barter: !f.barter, amount: !f.barter ? 0 : f.amount }); }}>
        <span className={`checkbox ${f.barter ? 'on' : ''}`} style={{ marginTop: 2 }}>{f.barter && <Icon name="check" size={12} stroke={3} />}</span>
        <span><b>Barter collaboration</b><small>Paid in products instead of money.</small></span>
      </label>
      <div className="m-label">Stage</div>
      <div className="pills">{STAGES.map(([s, l]) => <button key={s} className={`pill-opt ${f.stage === s ? 'on' : ''}`} onClick={() => setF({ ...f, stage: s })}>{l}</button>)}</div>
      <Field label="Notes" optional><textarea className="field-input sm ta" rows={3} value={f.notes} onChange={set('notes')} placeholder="Usage rights, revisions, payment terms…" /></Field>
      {err && <div className="err-text" style={{ marginTop: -6, marginBottom: 14 }}><Icon name="alert" size={13} />{err}</div>}
    </Modal>
  );
}
