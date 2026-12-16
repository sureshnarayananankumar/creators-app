import { useEffect } from 'react';
import Icon from '../components/Icon.jsx';

export function Modal({ title, sub, onClose, children, footer, width = 560 }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" style={{ width }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <button className="icon-btn close" onClick={onClose} aria-label="Close"><Icon name="x" size={18} /></button>
        <h3>{title}</h3>
        {sub ? <div className="msub">{sub}</div> : <div style={{ height: 18 }} />}
        {children}
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, optional, children, hint }) {
  return (
    <label className="f-field">
      <span className="f-label">{label}{optional && <em> (optional)</em>}</span>
      {children}
      {hint && <span className="f-hint">{hint}</span>}
    </label>
  );
}

export function Confirm({ title, text, confirmLabel, danger, onCancel, onConfirm }) {
  return (
    <div className="modal-bg" onClick={onCancel}>
      <div className="modal confirm" onClick={(e) => e.stopPropagation()} role="dialog">
        <h3>{title}</h3>
        <p>{text}</p>
        <div className="two">
          <button className="btn btn-light" onClick={onCancel}>Cancel</button>
          <button className={`btn ${danger ? 'btn-red' : 'btn-dark'}`} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

export function Seg({ value, onChange, options }) {
  return (
    <div className="b-tabs" role="tablist">
      {options.map(([v, l]) => <button key={v} role="tab" className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}

export function Empty({ icon = 'sparkle', title, text, action }) {
  return (
    <div className="empty-state">
      <span className="ic"><Icon name={icon} size={18} /></span>
      <b>{title}</b>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function Loading() {
  return <div className="full-center" style={{ minHeight: 300 }}>Loading…</div>;
}

export function timeAgo(d) {
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function fmtDateTime(d) {
  return new Date(d).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

// value for <input type="datetime-local">
export function toLocalInput(d) {
  const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 16);
}

export const PLATFORM = { instagram: 'Instagram', youtube: 'YouTube', x: 'X', linkedin: 'LinkedIn', whatsapp: 'WhatsApp', email: 'Email' };
