import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useApp, nextStepFor } from '../App.jsx';
import { AuthStage } from './Landing.jsx';
import Icon from '../components/Icon.jsx';

const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

export default function ResetPassword() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { setUser } = useApp();
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const r = await api('/auth/reset', { method: 'POST', body: { token: params.get('token'), password: pw } });
      setUser(r.user); nav(nextStepFor(r.user), { replace: true });
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }

  const weak = pw.length >= 8 && !PASSWORD_RE.test(pw);
  return (
    <AuthStage>
      <form className="auth-card" onSubmit={submit}>
        <h3 className="step-title">Choose a new password</h3>
        <p className="step-sub">You&apos;ll be signed in right after.</p>
        <div className="pw-wrap">
          <input className={`field-input ${weak || err ? 'error' : ''}`} type={show ? 'text' : 'password'} placeholder="Create a password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus autoComplete="new-password" />
          <button type="button" className="pw-eye" onClick={() => setShow((s) => !s)} aria-label="Toggle password"><Icon name={show ? 'eyeOff' : 'eye'} size={18} /></button>
        </div>
        {weak ? <div className="err-text"><Icon name="alert" size={13} />Password must be 8+ characters and include a letter, a number, and a symbol.</div>
          : err ? <div className="err-text"><Icon name="alert" size={13} />{err}</div>
            : <div className="pw-hint">Use 8+ characters with a mix of letters, numbers &amp; symbols.</div>}
        <button className="btn btn-dark btn-lg btn-block" disabled={!PASSWORD_RE.test(pw) || busy}>{busy ? <span className="spinner" /> : 'Save password'}</button>
      </form>
    </AuthStage>
  );
}
