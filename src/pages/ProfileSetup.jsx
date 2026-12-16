import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { AuthStage } from './Landing.jsx';
import Icon from '../components/Icon.jsx';

const MAX_BYTES = 5 * 1024 * 1024;

export default function ProfileSetup() {
  const nav = useNavigate();
  const { user, setUser } = useApp();
  const fileRef = useRef(null);
  const [first, setFirst] = useState(user.firstName || '');
  const [last, setLast] = useState(user.lastName || '');
  const [username, setUsername] = useState(user.username || '');
  const [avatar, setAvatar] = useState(user.avatar || null);
  const [avatarErr, setAvatarErr] = useState('');
  const [userErr, setUserErr] = useState('');
  const [sugg, setSugg] = useState([]);
  const [busy, setBusy] = useState(false);
  const [cropSrc, setCropSrc] = useState(null);
  const [failed, setFailed] = useState(false);
  const [lastFile, setLastFile] = useState(null);

  // live username availability
  useEffect(() => {
    if (!username || username.length < 3) { setUserErr(''); setSugg([]); return undefined; }
    const t = setTimeout(async () => {
      try {
        const r = await api(`/username-available?u=${encodeURIComponent(username)}`);
        if (r.invalid) { setUserErr('Use 3–30 lowercase letters, numbers, dots or underscores.'); setSugg([]); }
        else if (!r.available) { setUserErr('This username is already taken.'); setSugg(r.suggestions || []); }
        else { setUserErr(''); setSugg([]); }
      } catch { /* ignore */ }
    }, 350);
    return () => clearTimeout(t);
  }, [username]);

  function readFile(file) {
    setLastFile(file);
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type) || file.size > MAX_BYTES) {
      setAvatarErr('This file is too large. Please use a PNG or JPG under 5MB.');
      if (!/^image\//.test(file.type)) setAvatarErr('Please use a PNG or JPG under 5MB.');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setFailed(true);
    reader.onload = () => {
      const img = new Image();
      img.onload = () => { setAvatarErr(''); setCropSrc(reader.result); };
      img.onerror = () => setFailed(true);
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  const filled = first.trim() && username.trim();
  const ready = filled && avatar && !userErr;

  async function submit(e) {
    e.preventDefault();
    if (!avatar) { setAvatarErr('A profile photo is required'); return; }
    setBusy(true);
    try {
      const r = await api('/profile', { method: 'PUT', body: { firstName: first, lastName: last, username, avatar } });
      setUser(r.user);
      nav('/onboarding/website');
    } catch (err) {
      if (err.field === 'username') { setUserErr(err.message); setSugg(err.suggestions || []); }
      else if (err.field === 'avatar') setAvatarErr(err.message);
      else setUserErr(err.message);
    } finally { setBusy(false); }
  }

  const btnClass = ready ? 'btn-purple' : (avatarErr && filled ? 'btn-dark invalid' : 'btn-dark');

  return (
    <AuthStage>
      {cropSrc ? (
        <CropModal src={cropSrc} onCancel={() => setCropSrc(null)} onSave={(url) => { setAvatar(url); setAvatarErr(''); setCropSrc(null); }} />
      ) : failed ? (
        <div className="profile-card crop-card">
          <h2>Upload failed</h2>
          <p className="sub">Check your connection and try again.</p>
          <div className="upload-failed"><div className="ic"><Icon name="alert" size={18} /></div>Upload failed</div>
          <div className="crop-actions" style={{ marginTop: 14 }}>
            <button className="btn btn-ghost" onClick={() => setFailed(false)}>Cancel</button>
            <button className="btn btn-dark" onClick={() => { setFailed(false); if (lastFile) readFile(lastFile); else fileRef.current?.click(); }}>Try Again</button>
          </div>
        </div>
      ) : (
        <form className="profile-card" onSubmit={submit} noValidate>
          <h2>Complete your profile</h2>
          <p className="sub">This is how fans will see you.</p>
          <div className="avatar-pick">
            <button type="button" className={`avatar-btn ${avatarErr ? 'err' : ''}`} onClick={() => fileRef.current?.click()} aria-label="Upload profile photo">
              {avatar ? <img src={avatar} alt="Profile" /> : <Icon name="user" size={26} />}
              {!avatar && <span className="plus"><Icon name="plus" size={10} stroke={3} /></span>}
            </button>
            {avatar && <button type="button" className="replace" onClick={() => fileRef.current?.click()}>Replace Photo</button>}
            {avatarErr && <div className="err-text"><Icon name="alert" size={12} />{avatarErr}</div>}
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { readFile(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
          <div className="p-grid">
            <div className="p-field">
              <label htmlFor="pf-first">First Name</label>
              <input id="pf-first" className="field-input" placeholder="First name" value={first} onChange={(e) => setFirst(e.target.value)} autoComplete="given-name" />
            </div>
            <div className="p-field">
              <label htmlFor="pf-last">Last Name</label>
              <input id="pf-last" className="field-input" placeholder="Last name" value={last} onChange={(e) => setLast(e.target.value)} autoComplete="family-name" />
            </div>
          </div>
          <div className="p-field p-user">
            <label htmlFor="pf-user">Username</label>
            <input id="pf-user" className={`field-input ${userErr ? 'error' : ''}`} placeholder="Choose a username" value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ''))} autoComplete="username" />
            {userErr && <div className="err-text" style={{ fontSize: 11.5, marginTop: 6 }}><Icon name="alert" size={12} />{userErr}</div>}
            {sugg.length > 0 && (
              <div className="p-sugg">Try: {sugg.map((s) => <button type="button" key={s} onClick={() => setUsername(s)}>{s}</button>)}</div>
            )}
          </div>
          <div className="p-url">creators.app/{username || 'username'}</div>
          <button className={`btn btn-lg btn-block ${btnClass}`} disabled={!filled || busy}>{busy ? <span className="spinner" /> : 'Continue'}</button>
        </form>
      )}
    </AuthStage>
  );
}

function CropModal({ src, onCancel, onSave }) {
  const areaRef = useRef(null);
  const imgRef = useRef(null);
  const [nat, setNat] = useState(null);
  const [zoom, setZoom] = useState(1.3);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [box, setBox] = useState(320);
  const drag = useRef(null);

  useEffect(() => {
    const el = areaRef.current;
    const ro = new ResizeObserver(() => setBox(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const base = nat ? box / Math.min(nat.w, nat.h) : 1; // cover scale
  const scale = base * zoom;
  const w = nat ? nat.w * scale : 0; const h = nat ? nat.h * scale : 0;
  const clamp = (p) => ({ x: Math.min(0, Math.max(box - w, p.x)), y: Math.min(0, Math.max(box - h, p.y)) });

  useEffect(() => { if (nat) setPos((p) => clamp(p.x === 0 && p.y === 0 ? { x: (box - w) / 2, y: (box - h) / 2 } : p)); }, [nat, zoom, box]); // eslint-disable-line

  function onDown(e) { drag.current = { sx: e.clientX, sy: e.clientY, p: pos }; e.currentTarget.setPointerCapture(e.pointerId); }
  function onMove(e) { if (!drag.current) return; const d = drag.current; setPos(clamp({ x: d.p.x + e.clientX - d.sx, y: d.p.y + e.clientY - d.sy })); }
  function onUp() { drag.current = null; }

  function changeZoom(z) {
    const cx = box / 2; const cy = box / 2;
    const ratio = z / zoom;
    setPos(() => clamp({ x: cx - (cx - pos.x) * ratio, y: cy - (cy - pos.y) * ratio }));
    setZoom(z);
  }

  function save() {
    // Circle crop region is the centred 74% of the area.
    const c = 0.13 * box; const size = 0.74 * box;
    const sx = (c - pos.x) / scale; const sy = (c - pos.y) / scale; const ss = size / scale;
    const canvas = document.createElement('canvas');
    canvas.width = 320; canvas.height = 320;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(imgRef.current, sx, sy, ss, ss, 0, 0, 320, 320);
    onSave(canvas.toDataURL('image/jpeg', 0.88));
  }

  return (
    <div className="profile-card crop-card" role="dialog" aria-label="Crop your photo">
      <h2>Crop your photo</h2>
      <p className="sub">For best results, use a PNG or JPG image at least 300 × 300px.</p>
      <div className="crop-area" ref={areaRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <img ref={imgRef} src={src} alt="" onLoad={(e) => setNat({ w: e.target.naturalWidth, h: e.target.naturalHeight })}
          style={{ width: w || undefined, height: h || undefined, transform: `translate(${pos.x}px, ${pos.y}px)` }} />
        <div className="crop-mask" />
      </div>
      <div className="crop-zoom">
        <Icon name="imageSmall" size={13} />
        <input type="range" min="1" max="3" step="0.01" value={zoom} onChange={(e) => changeZoom(Number(e.target.value))} aria-label="Zoom" />
        <Icon name="imageSmall" size={17} />
      </div>
      <div className="crop-actions">
        <button className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        <button className="btn btn-dark" onClick={save} disabled={!nat}>Save Photo</button>
      </div>
    </div>
  );
}
