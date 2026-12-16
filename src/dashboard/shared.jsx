import { useState } from 'react';
import { useApp } from '../App.jsx';
import Icon from '../components/Icon.jsx';

export const bookingUrl = (u) => `${window.location.origin}/book/${u.username}`;
export const shortUrl = (u) => `${window.location.host}/book/${u.username}`;

function useCopy() {
  const { toast } = useApp();
  const [copied, setCopied] = useState(false);
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); } catch {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    setCopied(true); toast('Booking link copied'); setTimeout(() => setCopied(false), 1500);
  };
  return [copied, copy];
}

export function BookingLinkCard({ user }) {
  const [copied, copy] = useCopy();
  return (
    <div className="link-card">
      <h5>Your booking link</h5>
      <p>One link for everyone — bio, stories, emails, media kit. Fans and brands book from the same hours and tell us who they are when booking.</p>
      <div className="link-box"><Icon name="link" size={14} /><span>{shortUrl(user)}</span><button className="btn btn-light" onClick={() => copy(bookingUrl(user))}>{copied ? 'Copied' : 'Copy'}</button></div>
      <a className="prev" href={`/book/${user.username}`} target="_blank" rel="noreferrer"><Icon name="arrowUpRight" size={13} />Preview booking page</a>
    </div>
  );
}

export function LinkFloat({ user }) {
  const [copied, copy] = useCopy();
  return (
    <div className="link-float">
      <Icon name="globe" size={15} />
      <div className="t"><small>Your booking page</small><b>{shortUrl(user)}</b></div>
      <button className="btn btn-light" onClick={() => copy(bookingUrl(user))}>{copied ? 'Copied' : 'Copy'}</button>
      <a className="btn btn-dark" href={`/book/${user.username}`} target="_blank" rel="noreferrer"><Icon name="arrowUpRight" size={13} />Open</a>
    </div>
  );
}
