import { useEffect, useState } from 'react';
import { api, cached } from '../api.js';
import { useApp } from '../App.jsx';
import Icon from '../components/Icon.jsx';
import { Confirm, Empty, Field, Loading, Modal, PLATFORM } from './ui.jsx';

const BLANK = { name: '', keywords: '', reply: '', channel: 'instagram' };

export default function DmAutomation() {
  const { toast } = useApp();
  const [list, setList] = useState(() => cached('/automations')?.automations ?? null);
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const [test, setTest] = useState('');
  const [result, setResult] = useState(undefined);

  const load = () => api('/automations').then((d) => setList(d.automations));
  useEffect(() => { load(); }, []);

  async function toggle(a) {
    setList((l) => l.map((x) => (x.id === a.id ? { ...x, enabled: !a.enabled } : x)));
    try { await api(`/automations/${a.id}`, { method: 'PUT', body: { enabled: !a.enabled } }); toast(`${a.name} ${a.enabled ? 'paused' : 'turned on'}`); } catch (e) { toast(e.message, { tone: 'error' }); load(); }
  }
  async function runTest(e) {
    e.preventDefault();
    if (!test.trim()) return;
    const r = await api('/automations/test', { method: 'POST', body: { text: test } });
    setResult(r.match);
  }

  if (!list) return <Loading />;
  const active = list.filter((a) => a.enabled).length;
  const runs = list.reduce((s, a) => s + a.runs, 0);

  return (
    <div>
      <div className="page-head">
        <div><h1>DM Automation</h1><p>Reply instantly when a fan or brand messages you with certain words.</p></div>
        <div className="page-actions"><button className="btn btn-dark" onClick={() => setEdit(BLANK)}><Icon name="plus" size={15} />New automation</button></div>
      </div>
      <div className="mini-stats three" style={{ marginBottom: 22 }}>
        <div className="mini-stat"><div className="l"><Icon name="bolt" size={15} />Active automations</div><div className="v">{String(active).padStart(2, '0')}</div><small>{list.length - active} paused</small></div>
        <div className="mini-stat"><div className="l"><Icon name="send" size={15} />Auto-replies sent</div><div className="v">{runs}</div><small>All time</small></div>
        <div className="mini-stat"><div className="l"><Icon name="clock" size={15} />Avg. reply time</div><div className="v">&lt; 1s</div><small>vs. hours by hand</small></div>
      </div>
      <div className="b-grid">
        <div>
          {list.length === 0 && <Empty icon="bolt" title="No automations yet" text="Create one to answer common DMs — like booking requests or collab enquiries — automatically." action={<button className="btn btn-dark" onClick={() => setEdit(BLANK)}>New automation</button>} />}
          {list.map((a) => (
            <div className={`card auto-card ${a.enabled ? '' : 'off'}`} key={a.id}>
              <div className="ac-top">
                <div>
                  <b>{a.name}</b>
                  <small>{PLATFORM[a.channel]} · {a.runs} repl{a.runs === 1 ? 'y' : 'ies'} sent</small>
                </div>
                <button className={`toggle ${a.enabled ? 'on' : ''}`} onClick={() => toggle(a)} aria-label={`${a.name} ${a.enabled ? 'on' : 'off'}`} aria-pressed={a.enabled} />
              </div>
              <div className="ac-label">When a message contains</div>
              <div className="kw">{a.keywords.split(',').map((k) => k.trim()).filter(Boolean).map((k) => <span className="chip" key={k}>{k}</span>)}</div>
              <div className="ac-label">Reply with</div>
              <div className="ac-reply">{a.reply}</div>
              <div className="ac-foot">
                <button className="linkish" onClick={() => setEdit(a)}>Edit</button>
                <button className="linkish danger" onClick={() => setDel(a)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
        <div className="side-col">
          <form className="card rc" onSubmit={runTest}>
            <h3>Test your automations</h3>
            <p className="desc">Type a message a fan might send and see which reply goes out.</p>
            <input className="field-input sm" value={test} onChange={(e) => { setTest(e.target.value); setResult(undefined); }} placeholder="e.g. Can I book a call this week?" aria-label="Test message" />
            <button className="btn btn-dark btn-block" style={{ marginTop: 10 }} disabled={!test.trim()}>Run test</button>
            {result !== undefined && (
              result ? <div className="test-out ok"><small><Icon name="check" size={12} />Matches “{result.name}”</small>{result.reply}</div>
                : <div className="test-out">No automation matches — this message would wait for you in Messages.</div>
            )}
          </form>
          <div className="card rc">
            <h3>How it works</h3>
            <p className="desc" style={{ margin: 0 }}>Messages from your booking page and connected channels are checked against your active automations, in order. The first match replies instantly and the conversation still appears in Messages.</p>
          </div>
        </div>
      </div>
      {edit && <AutoModal value={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
      {del && <Confirm title={`Delete “${del.name}”?`} text="This automation will stop replying to new messages." confirmLabel="Delete" danger onCancel={() => setDel(null)}
        onConfirm={async () => { await api(`/automations/${del.id}`, { method: 'DELETE' }); setDel(null); toast('Automation deleted'); load(); }} />}
    </div>
  );
}

function AutoModal({ value, onClose, onSaved }) {
  const { toast } = useApp();
  const [f, setF] = useState(value);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function save() {
    setBusy(true); setErr('');
    try {
      if (f.id) await api(`/automations/${f.id}`, { method: 'PUT', body: f }); else await api('/automations', { method: 'POST', body: f });
      toast(f.id ? 'Automation updated' : 'Automation created'); onSaved();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  return (
    <Modal title={f.id ? 'Edit automation' : 'New automation'} sub="Pick trigger words and the reply that goes out automatically." onClose={onClose}
      footer={<><button className="btn btn-light" onClick={onClose}>Cancel</button><button className="btn btn-dark" onClick={save} disabled={busy}>{busy ? <span className="spinner" /> : f.id ? 'Save changes' : 'Create automation'}</button></>}>
      <div className="f-grid">
        <Field label="Name"><input className="field-input sm" value={f.name} onChange={set('name')} placeholder="e.g. Booking link" maxLength={80} autoFocus /></Field>
        <Field label="Channel">
          <span className="select-pill full"><select value={f.channel} onChange={set('channel')}>{['instagram', 'whatsapp', 'email'].map((c) => <option key={c} value={c}>{PLATFORM[c]}</option>)}</select><Icon name="chevronDown" size={13} /></span>
        </Field>
      </div>
      <Field label="Trigger words" hint="Separate with commas. Matching ignores upper/lower case."><input className="field-input sm" value={f.keywords} onChange={set('keywords')} placeholder="book, call, session" /></Field>
      <Field label="Reply"><textarea className="field-input sm ta" value={f.reply} onChange={set('reply')} rows={4} maxLength={1000} placeholder="Hey! You can book a call with me here…" /></Field>
      {err && <div className="err-text" style={{ marginTop: -6, marginBottom: 14 }}><Icon name="alert" size={13} />{err}</div>}
    </Modal>
  );
}
