import { useEffect, useMemo, useState } from 'react';
import { api, cached } from '../api.js';
import { useApp } from '../App.jsx';
import Icon from '../components/Icon.jsx';
import { Confirm, Empty, Field, Loading, Modal, PLATFORM, Seg, fmtDateTime, toLocalInput } from './ui.jsx';

const LIMITS = { instagram: 2200, youtube: 5000, x: 280, linkedin: 3000 };
const FORMATS = { instagram: ['post', 'reel', 'story'], youtube: ['video'], x: ['post'], linkedin: ['post'] };

export default function Posts() {
  const { toast } = useApp();
  const [posts, setPosts] = useState(() => cached('/posts')?.posts ?? null);
  const [tab, setTab] = useState('scheduled');
  const [view, setView] = useState('list');
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const load = () => api('/posts').then((d) => setPosts(d.posts));
  useEffect(() => { load(); }, []);

  const counts = useMemo(() => (posts ? { scheduled: posts.filter((p) => p.status === 'scheduled').length, draft: posts.filter((p) => p.status === 'draft').length, published: posts.filter((p) => p.status === 'published').length } : {}), [posts]);
  if (!posts) return <Loading />;
  const shown = posts.filter((p) => p.status === tab);
  if (tab === 'published') shown.reverse();
  const blank = () => { const d = new Date(Date.now() + 864e5); d.setMinutes(0, 0, 0); d.setHours(18); return { caption: '', platform: 'instagram', format: 'post', status: 'scheduled', scheduledAt: toLocalInput(d) }; };

  async function publish(p) { await api(`/posts/${p.id}/publish`, { method: 'POST' }); toast('Marked as published'); load(); }

  return (
    <div>
      <div className="page-head">
        <div><h1>Scheduling Posts</h1><p>Plan your content and keep every platform on schedule.</p></div>
        <div className="page-actions"><button className="btn btn-dark" onClick={() => setEdit(blank())}><Icon name="plus" size={15} />Schedule a post</button></div>
      </div>
      <div className="toolbar">
        <Seg value={tab} onChange={setTab} options={[['scheduled', `Scheduled (${counts.scheduled})`], ['draft', `Drafts (${counts.draft})`], ['published', `Published (${counts.published})`]]} />
        {tab === 'scheduled' && <Seg value={view} onChange={setView} options={[['list', 'List'], ['week', 'Next 7 days']]} />}
      </div>
      {tab === 'scheduled' && view === 'week' ? <Week posts={shown} onOpen={(p) => setEdit(toForm(p))} /> : (
        shown.length === 0 ? <Empty icon="posts" title={tab === 'draft' ? 'No drafts' : tab === 'published' ? 'Nothing published yet' : 'Nothing scheduled'} text="Write a caption, pick a platform and a time — we’ll keep it in your queue." action={<button className="btn btn-dark" onClick={() => setEdit(blank())}>Schedule a post</button>} /> : (
          <div className="up-list">
            {shown.map((p) => (
              <div className="up-row" key={p.id}>
                <span className={`plat ${p.platform}`}>{PLATFORM[p.platform][0]}</span>
                <div className="up-info">
                  <div className="nm ellip" style={{ display: 'block' }}>{p.caption}</div>
                  <div className="mt" style={{ paddingLeft: 0 }}>{PLATFORM[p.platform]} · {p.format}{p.scheduled_at ? ` · ${fmtDateTime(p.scheduled_at)}` : ' · No date'}</div>
                </div>
                <div className="up-right">
                  <span className={`chip ${p.status === 'published' ? 'chip-green' : p.status === 'draft' ? '' : 'chip-orange'}`}>{p.status === 'scheduled' ? 'Scheduled' : p.status === 'draft' ? 'Draft' : 'Published'}</span>
                  {p.status !== 'published' && <button className="btn btn-light btn-sm" onClick={() => setEdit(toForm(p))}>Edit</button>}
                  <RowMenu p={p} onPublish={() => publish(p)} onDelete={() => setDel(p)} onDuplicate={() => setEdit({ ...toForm(p), id: undefined, status: 'draft' })} />
                </div>
              </div>
            ))}
          </div>
        )
      )}
      {edit && <PostModal value={edit} onClose={() => setEdit(null)} onSaved={(msg) => { setEdit(null); toast(msg); load(); }} />}
      {del && <Confirm title="Delete this post?" text="It will be removed from your schedule." confirmLabel="Delete" danger onCancel={() => setDel(null)}
        onConfirm={async () => { await api(`/posts/${del.id}`, { method: 'DELETE' }); setDel(null); toast('Post deleted'); load(); }} />}
    </div>
  );
}

const toForm = (p) => ({ id: p.id, caption: p.caption, platform: p.platform, format: p.format, status: p.status, scheduledAt: p.scheduled_at ? toLocalInput(p.scheduled_at) : '' });

function RowMenu({ p, onPublish, onDelete, onDuplicate }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!open) return undefined; const c = () => setOpen(false); setTimeout(() => window.addEventListener('click', c), 0); return () => window.removeEventListener('click', c); }, [open]);
  return (
    <div className="menu-wrap">
      <button className="icon-btn" aria-label="More" onClick={() => setOpen((o) => !o)}><Icon name="more" size={16} /></button>
      {open && (
        <div className="pop-menu">
          {p.status !== 'published' && <button onClick={onPublish}><Icon name="check" size={14} />Publish now</button>}
          <button onClick={onDuplicate}><Icon name="copy" size={14} />Duplicate</button>
          <button className="danger" onClick={onDelete}><Icon name="x" size={14} />Delete</button>
        </div>
      )}
    </div>
  );
}

function Week({ posts, onOpen }) {
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; });
  return (
    <div className="week">
      {days.map((d) => {
        const items = posts.filter((p) => p.scheduled_at && new Date(p.scheduled_at).toDateString() === d.toDateString());
        return (
          <div className="week-day" key={d.toISOString()}>
            <div className="wd-head"><small>{d.toLocaleDateString('en-US', { weekday: 'short' })}</small><b>{d.getDate()}</b></div>
            {items.length === 0 && <span className="wd-empty">—</span>}
            {items.map((p) => (
              <button key={p.id} className={`wd-item ${p.platform}`} onClick={() => onOpen(p)}>
                <small>{new Date(p.scheduled_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} · {PLATFORM[p.platform]}</small>
                <span className="ellip2">{p.caption}</span>
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function PostModal({ value, onClose, onSaved }) {
  const [f, setF] = useState(value);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const limit = LIMITS[f.platform];
  const setPlatform = (platform) => setF({ ...f, platform, format: FORMATS[platform].includes(f.format) ? f.format : FORMATS[platform][0] });
  async function save(status) {
    setErr('');
    if (f.caption.length > limit) { setErr(`${PLATFORM[f.platform]} captions can be up to ${limit} characters.`); return; }
    setBusy(true);
    const body = { ...f, status, scheduledAt: f.scheduledAt ? new Date(f.scheduledAt).toISOString() : null };
    try {
      if (f.id) await api(`/posts/${f.id}`, { method: 'PUT', body }); else await api('/posts', { method: 'POST', body });
      onSaved(status === 'draft' ? 'Saved as draft' : `Scheduled for ${fmtDateTime(body.scheduledAt)}`);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  return (
    <Modal title={f.id ? 'Edit post' : 'Schedule a post'} sub="Write once, pick a platform and a time." onClose={onClose}
      footer={<><button className="btn btn-light" onClick={() => save('draft')} disabled={busy}>Save as draft</button><button className="btn btn-dark" onClick={() => save('scheduled')} disabled={busy}>{busy ? <span className="spinner" /> : 'Schedule'}</button></>}>
      <div className="m-label">Platform</div>
      <div className="pills">{Object.keys(LIMITS).map((p) => <button key={p} className={`pill-opt ${f.platform === p ? 'on' : ''}`} onClick={() => setPlatform(p)}>{PLATFORM[p]}</button>)}</div>
      {FORMATS[f.platform].length > 1 && (<><div className="m-label">Format</div><div className="pills">{FORMATS[f.platform].map((x) => <button key={x} className={`pill-opt ${f.format === x ? 'on' : ''}`} onClick={() => setF({ ...f, format: x })}>{x[0].toUpperCase() + x.slice(1)}</button>)}</div></>)}
      <Field label="Caption">
        <div className={`ta-wrap ${f.caption.length > limit ? 'err' : ''}`} style={{ marginBottom: 0 }}>
          <textarea rows={4} value={f.caption} onChange={(e) => setF({ ...f, caption: e.target.value })} placeholder="What do you want to share?" autoFocus />
          <div className="count">{f.caption.length} / {limit}</div>
        </div>
      </Field>
      <Field label="Date & time"><input type="datetime-local" className="field-input sm" value={f.scheduledAt} onChange={(e) => setF({ ...f, scheduledAt: e.target.value })} /></Field>
      {err && <div className="err-text" style={{ marginTop: -6, marginBottom: 14 }}><Icon name="alert" size={13} />{err}</div>}
    </Modal>
  );
}
