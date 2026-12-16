import { useEffect, useState } from 'react';
import { api, cached, inr } from '../api.js';
import { useApp } from '../App.jsx';
import Icon from '../components/Icon.jsx';
import { Empty, Field, Loading, Modal, Seg } from './ui.jsx';

export default function Wallet() {
  const { toast } = useApp();
  const [w, setW] = useState(() => cached('/wallet') ?? null);
  const [filter, setFilter] = useState('all');
  const [withdraw, setWithdraw] = useState(false);
  const load = () => api('/wallet').then(setW);
  useEffect(() => { load(); }, []);
  if (!w) return <Loading />;
  const tx = w.transactions.filter((t) => filter === 'all' || (filter === 'in' ? t.amount > 0 : t.amount < 0));

  return (
    <div>
      <div className="page-head">
        <div><h1>Wallet &amp; Earnings</h1><p>Money from calls and brand deals, and your payouts.</p></div>
        <div className="page-actions"><button className="btn btn-dark" disabled={w.available < 100} onClick={() => setWithdraw(true)}><Icon name="arrowUpRight" size={15} />Withdraw</button></div>
      </div>
      <div className="wallet-top">
        <div className="balance">
          <small>Available to withdraw</small>
          <b>{inr(w.available)}</b>
          <span>{inr(w.pending)} pending from upcoming calls and active deals</span>
        </div>
        <div className="mini-stats three">
          <div className="mini-stat"><div className="l"><Icon name="video" size={15} />From calls</div><div className="v">{inr(w.earnedCalls)}</div><small>Completed calls</small></div>
          <div className="mini-stat"><div className="l"><Icon name="handshake" size={15} />From brand deals</div><div className="v">{inr(w.earnedDeals)}</div><small>Completed deals</small></div>
          <div className="mini-stat"><div className="l"><Icon name="wallet2" size={15} />Paid out</div><div className="v">{inr(w.paidOut)}</div><small>Lifetime {inr(w.lifetime)}</small></div>
        </div>
      </div>
      <div className="sec-head" style={{ marginTop: 26 }}>
        <div className="sec-title">Transactions <span className="n">{w.transactions.length}</span></div>
        <Seg value={filter} onChange={setFilter} options={[['all', 'All'], ['in', 'Money in'], ['out', 'Payouts']]} />
      </div>
      {tx.length === 0 ? <Empty icon="wallet" title="No transactions yet" text="Completed calls and brand deals will show up here." /> : (
        <div className="up-list">
          {tx.map((t) => (
            <div className="up-row" key={t.id}>
              <span className={`tx-ic ${t.amount < 0 ? 'out' : ''}`}><Icon name={t.type === 'payout' ? 'arrowUpRight' : t.type === 'deal' ? 'handshake' : 'video'} size={14} /></span>
              <div className="up-info"><div className="nm">{t.title}</div><div className="mt" style={{ paddingLeft: 0 }}>{new Date(t.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</div></div>
              <div className="up-right">
                <span className={`chip ${t.status === 'paid' || t.status === 'cleared' ? 'chip-green' : t.status === 'failed' ? 'chip-red' : 'chip-orange'}`}>{t.status[0].toUpperCase() + t.status.slice(1)}</span>
                <b className={t.amount < 0 ? '' : 'pos'} style={{ minWidth: 90, textAlign: 'right' }}>{t.amount < 0 ? `−${inr(-t.amount)}` : `+${inr(t.amount)}`}</b>
              </div>
            </div>
          ))}
        </div>
      )}
      {withdraw && <WithdrawModal max={w.available} onClose={() => setWithdraw(false)} onDone={(a) => { setWithdraw(false); toast(`Withdrawal of ${inr(a)} is processing`); load(); }} />}
    </div>
  );
}

function WithdrawModal({ max, onClose, onDone }) {
  const [amount, setAmount] = useState(String(max));
  const [method, setMethod] = useState('HDFC Bank ••4821');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true); setErr('');
    try { await api('/wallet/withdraw', { method: 'POST', body: { amount: Number(amount), method } }); onDone(Number(amount)); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  return (
    <Modal title="Withdraw to bank" sub={`Available: ${inr(max)} · Arrives in 1–2 working days`} onClose={onClose} width={460}
      footer={<><button className="btn btn-light" onClick={onClose}>Cancel</button><button className="btn btn-dark" onClick={go} disabled={busy || !Number(amount)}>{busy ? <span className="spinner" /> : `Withdraw ${amount ? inr(amount) : ''}`}</button></>}>
      <Field label="Amount (₹)" hint="Minimum ₹100.">
        <div className="money full"><span>₹</span><input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} autoFocus /><button className="linkish" style={{ padding: '0 12px' }} onClick={() => setAmount(String(max))}>Max</button></div>
      </Field>
      <Field label="Send to">
        <span className="select-pill full"><select value={method} onChange={(e) => setMethod(e.target.value)}><option>HDFC Bank ••4821</option><option>UPI · aanya@okhdfc</option></select><Icon name="chevronDown" size={13} /></span>
      </Field>
      <div className="info-box"><Icon name="shield" size={15} />Demo payout — no real money is moved.</div>
      {err && <div className="err-text" style={{ marginTop: -10, marginBottom: 14 }}><Icon name="alert" size={13} />{err}</div>}
    </Modal>
  );
}
