import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, cached } from '../api.js';
import { useApp } from '../App.jsx';
import Icon from '../components/Icon.jsx';
import { Loading, Modal } from './ui.jsx';

const COURSES = [
  {
    id: 'bookings', title: 'Get booked for paid calls', reward: 'Unlocks a “Bookable” badge on your website', icon: 'calendar',
    lessons: [
      { id: 'b1', title: 'Set hours that protect your energy', min: 3, body: 'Start with two or three short windows a week rather than whole days. Fans book faster when there are fewer, clearer options, and you avoid burning out. Use “Break between calls” so you always have a buffer.', cta: ['Set your hours', '/dashboard/bookings/availability'] },
      { id: 'b2', title: 'Price your time with confidence', min: 4, body: 'Anchor with a 30-minute video call, then offer a shorter, cheaper voice call as the easy yes. Most creators start at ₹1,000–2,000 for 30 minutes and raise prices once they are booked two weeks out.', cta: ['Edit pricing', '/dashboard/bookings/availability'] },
      { id: 'b3', title: 'Share your booking link everywhere', min: 2, body: 'Put the link in your bio, pin a story highlight, and add it to your DM automation so anyone asking “can we talk?” gets it instantly.', cta: ['Set up an auto-reply', '/dashboard/dm-automation'] },
    ],
  },
  {
    id: 'brands', title: 'Work with brands', reward: 'Unlocks the media-kit template', icon: 'handshake',
    lessons: [
      { id: 'r1', title: 'Write a rate card brands understand', min: 5, body: 'List deliverables (reel, story set, YouTube integration) with a price each, plus usage rights and turnaround time. Brands compare creators quickly — a clear rate card wins.' },
      { id: 'r2', title: 'Negotiate without losing the deal', min: 4, body: 'Never drop your price without removing something: fewer revisions, shorter usage rights, or one less story. Keep notes on every deal so you know what you agreed to.', cta: ['Open your pipeline', '/dashboard/brands'] },
      { id: 'r3', title: 'When barter makes sense', min: 3, body: 'Barter is worth it when the product is something you would buy anyway and the brand is one you want on your portfolio. Track it like a paid deal so deliverables don’t slip.' },
    ],
  },
  {
    id: 'content', title: 'Grow with consistent content', reward: 'Unlocks advanced scheduling', icon: 'posts',
    lessons: [
      { id: 'c1', title: 'Batch a week of posts in one sitting', min: 4, body: 'Pick one theme, write five captions, and schedule them across the week. Consistency beats volume — three good posts a week will outgrow daily rushed ones.', cta: ['Schedule a post', '/dashboard/scheduling'] },
      { id: 'c2', title: 'Turn comments into conversations', min: 3, body: 'Reply to the first ten comments within an hour of posting, and move high-intent questions to DMs — that’s where bookings and brand leads start.', cta: ['Go to Messages', '/dashboard/messages'] },
    ],
  },
];

export default function Learn() {
  const { toast } = useApp();
  const [done, setDone] = useState(() => (cached('/learn') ? new Set(cached('/learn').completed) : null));
  const [open, setOpen] = useState(null);
  useEffect(() => { api('/learn').then((d) => setDone(new Set(d.completed))); }, []);
  if (!done) return <Loading />;

  const all = COURSES.flatMap((c) => c.lessons);
  const pct = Math.round((all.filter((l) => done.has(l.id)).length / all.length) * 100);

  async function mark(lesson, value) {
    const next = new Set(done); if (value) next.add(lesson.id); else next.delete(lesson.id);
    setDone(next);
    await api(`/learn/${lesson.id}`, { method: 'POST', body: { done: value } });
    const course = COURSES.find((c) => c.lessons.includes(lesson));
    if (value && course.lessons.every((l) => next.has(l.id))) toast(`Course complete · ${course.reward}`);
    else if (value) toast('Lesson completed');
  }

  return (
    <div>
      <div className="page-head">
        <div><h1>Learn &amp; Earn</h1><p>Short lessons to help you earn more from your audience.</p></div>
      </div>
      <div className="card progress-card">
        <div><b>Your progress</b><small>{all.filter((l) => done.has(l.id)).length} of {all.length} lessons completed</small></div>
        <div className="prog-track"><i style={{ width: `${pct}%` }} /></div>
        <b className="pct">{pct}%</b>
      </div>
      <div className="courses">
        {COURSES.map((c) => {
          const n = c.lessons.filter((l) => done.has(l.id)).length;
          const complete = n === c.lessons.length;
          return (
            <section className="card course" key={c.id}>
              <div className="course-head">
                <span className="ic"><Icon name={c.icon} size={17} /></span>
                <div><h3>{c.title}</h3><small>{n}/{c.lessons.length} lessons · {c.lessons.reduce((s, l) => s + l.min, 0)} min</small></div>
                {complete && <span className="chip chip-green"><Icon name="check" size={11} />Completed</span>}
              </div>
              {c.lessons.map((l, i) => (
                <button className="lesson" key={l.id} onClick={() => setOpen(l)}>
                  <span className={`gs-num ${done.has(l.id) ? 'done' : ''}`}>{done.has(l.id) ? <Icon name="check" size={12} stroke={2.6} /> : i + 1}</span>
                  <span className="ls-main"><b>{l.title}</b><small>{l.min} min read</small></span>
                  <Icon name="chevronRight" size={15} />
                </button>
              ))}
              <div className="reward"><Icon name="sparkle" size={14} />{c.reward}</div>
            </section>
          );
        })}
      </div>
      {open && (
        <Modal title={open.title} sub={`${open.min} min read`} onClose={() => setOpen(null)}
          footer={<>
            {open.cta && <Link className="btn btn-light" to={open.cta[1]}>{open.cta[0]}</Link>}
            {done.has(open.id)
              ? <button className="btn btn-light" onClick={() => { mark(open, false); setOpen(null); }}>Mark as not done</button>
              : <button className="btn btn-dark" onClick={() => { mark(open, true); setOpen(null); }}><Icon name="check" size={14} />Mark as complete</button>}
          </>}>
          <p className="lesson-body">{open.body}</p>
        </Modal>
      )}
    </div>
  );
}
