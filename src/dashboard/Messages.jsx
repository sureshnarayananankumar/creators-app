import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, cached } from '../api.js';
import { useApp } from '../App.jsx';
import Icon from '../components/Icon.jsx';
import { Confirm, Empty, Loading, Seg, timeAgo } from './ui.jsx';
import { bookingUrl } from './shared.jsx';

export default function Messages() {
  const { user, toast } = useApp();
  const [params, setParams] = useSearchParams();
  const [threads, setThreads] = useState(() => cached('/threads')?.threads ?? null);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const endRef = useRef(null);
  const activeId = Number(params.get('t')) || null;

  const loadThreads = useCallback(() => api('/threads').then((d) => setThreads(d.threads)), []);
  useEffect(() => { loadThreads(); }, [loadThreads]);

  useEffect(() => {
    if (!activeId) { setActive(null); return; }
    api(`/threads/${activeId}`).then((d) => {
      setActive(d.thread); setMsgs(d.messages);
      setThreads((ts) => ts && ts.map((t) => (t.id === activeId ? { ...t, unread: 0 } : t)));
    }).catch(() => setParams({}));
  }, [activeId, setParams]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [msgs]);

  async function send(body) {
    const t = (body ?? text).trim();
    if (!t) return;
    setSending(true);
    try {
      const r = await api(`/threads/${active.id}/messages`, { method: 'POST', body: { body: t } });
      setMsgs((m) => [...m, r.message]); setText('');
      setThreads((ts) => [{ ...ts.find((x) => x.id === active.id), last_body: t, last_at: new Date().toISOString() }, ...ts.filter((x) => x.id !== active.id)]);
    } catch (e) { toast(e.message, { tone: 'error' }); } finally { setSending(false); }
  }

  async function remove() {
    await api(`/threads/${active.id}`, { method: 'DELETE' });
    setConfirmDel(false); setParams({}); toast('Conversation deleted'); loadThreads();
  }

  if (!threads) return <Loading />;
  const shown = threads.filter((t) => (filter === 'all' || (filter === 'unread' ? t.unread > 0 : t.kind === filter))
    && (!query || `${t.fan_name} ${t.fan_handle || ''} ${t.last_body || ''}`.toLowerCase().includes(query.toLowerCase())));
  const unread = threads.reduce((s, t) => s + t.unread, 0);

  return (
    <div>
      <div className="page-head">
        <div><h1>Messages</h1><p>Conversations with fans and brands. Booking messages land here automatically.</p></div>
        <div className="page-actions"><Link className="btn btn-light" to="/dashboard/dm-automation"><Icon name="bolt" size={15} />DM Automation</Link></div>
      </div>
      <div className={`inbox ${active ? 'has-active' : ''}`}>
        <aside className="inbox-list">
          <div className="inbox-tools">
            <div className="search-box"><Icon name="message" size={14} /><input placeholder="Search messages" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search messages" /></div>
            <Seg value={filter} onChange={setFilter} options={[['all', 'All'], ['unread', `Unread${unread ? ` (${unread})` : ''}`], ['fan', 'Fans'], ['brand', 'Brands']]} />
          </div>
          {shown.length === 0 && <p className="muted-line" style={{ padding: '0 16px' }}>No conversations here.</p>}
          {shown.map((t) => (
            <button key={t.id} className={`th-row ${t.id === activeId ? 'on' : ''}`} onClick={() => setParams({ t: t.id })}>
              <span className="mini-av lg">{t.fan_name[0]}</span>
              <span className="th-main">
                <span className="th-top"><b>{t.fan_name}</b><small>{timeAgo(t.last_at)}</small></span>
                <span className="th-sub"><span className="ellip">{t.last_body}</span>{t.unread > 0 && <i className="count">{t.unread}</i>}</span>
              </span>
            </button>
          ))}
        </aside>
        <section className="chat">
          {!active ? (
            <Empty icon="message" title="Select a conversation" text="Pick a conversation on the left to read and reply." />
          ) : (
            <>
              <div className="chat-head">
                <button className="icon-btn back-mobile" onClick={() => setParams({})} aria-label="Back"><Icon name="arrowLeft" size={16} /></button>
                <span className="mini-av lg">{active.fan_name[0]}</span>
                <div className="ch-main"><b>{active.fan_name}</b><small>{active.fan_handle || active.fan_email || ''}{active.kind === 'brand' ? ' · Brand' : ' · Fan'}</small></div>
                <button className="icon-btn" aria-label="Delete conversation" onClick={() => setConfirmDel(true)}><Icon name="x" size={16} /></button>
              </div>
              <div className="chat-body">
                {msgs.map((m) => (
                  <div key={m.id} className={`bubble-row ${m.sender === 'creator' ? 'me' : ''}`}>
                    <div className="bubble">
                      {m.body}
                      <small>{m.auto && <span className="auto-tag"><Icon name="bolt" size={10} />Auto-reply · </span>}{timeAgo(m.created_at)}</small>
                    </div>
                  </div>
                ))}
                <div ref={endRef} />
              </div>
              <div className="quick-replies">
                <button onClick={() => send(`You can book a 1:1 call with me here: ${bookingUrl(user)}`)}>Share booking link</button>
                <button onClick={() => send('Thank you so much! 🙏')}>Thank you 🙏</button>
                <button onClick={() => send('Let me check and get back to you shortly.')}>I&apos;ll get back to you</button>
              </div>
              <form className="composer" onSubmit={(e) => { e.preventDefault(); send(); }}>
                <textarea rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder={`Message ${active.fan_name.split(' ')[0]}…`} maxLength={2000}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} aria-label="Message" />
                <button className="btn btn-dark" disabled={!text.trim() || sending}>{sending ? <span className="spinner" /> : <><Icon name="send" size={14} />Send</>}</button>
              </form>
            </>
          )}
        </section>
      </div>
      {confirmDel && <Confirm title="Delete this conversation?" text="Messages in this conversation will be removed from your inbox." confirmLabel="Delete" danger onCancel={() => setConfirmDel(false)} onConfirm={remove} />}
    </div>
  );
}
