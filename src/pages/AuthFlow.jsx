import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useApp, nextStepFor } from '../App.jsx';
import { AuthStage } from './Landing.jsx';
import Icon, { GoogleIcon, AppleIcon } from '../components/Icon.jsx';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

function ErrText({ children }) {
  return <div className="err-text"><Icon name="alert" size={13} />{children}</div>;
}

function PasswordInput({ value, onChange, placeholder, error, autoFocus, onBlur }) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw-wrap">
      <input
        className={`field-input ${error ? 'error' : ''}`}
        type={show ? 'text' : 'password'}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        autoFocus={autoFocus}
        autoComplete={placeholder.startsWith('Create') ? 'new-password' : 'current-password'}
      />
      <button type="button" className="pw-eye" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
        <Icon name={show ? 'eyeOff' : 'eye'} size={18} />
      </button>
    </div>
  );
}

function formatPhone(raw) {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('91') && d.length > 10) d = d.slice(2);
  d = d.slice(0, 10);
  if (!d) return '';
  return `+91 ${d.slice(0, 5)}${d.length > 5 ? ` ${d.slice(5)}` : ''}`;
}

export default function AuthFlow() {
  const nav = useNavigate();
  const { setUser, toast } = useApp();
  const [step, setStep] = useState('start');
  const [mode, setMode] = useState('email');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pwTouched, setPwTouched] = useState(false);
  const [demo, setDemo] = useState(null);

  const done = (user) => { setUser(user); nav(nextStepFor(user), { replace: true }); };
  const go = (s) => { setError(''); setPassword(''); setPwTouched(false); setDemo(null); setStep(s); };

  async function submitEmail(e) {
    e.preventDefault();
    const v = email.trim();
    if (!EMAIL_RE.test(v)) { setError('Please enter a valid email address.'); return; }
    setBusy(true);
    try {
      const r = await api('/auth/check-email', { method: 'POST', body: { email: v } });
      go(r.exists ? 'password' : 'create');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function submitLogin(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try { const r = await api('/auth/login', { method: 'POST', body: { email, password } }); done(r.user); } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function submitCreate(e) {
    e.preventDefault();
    if (!PASSWORD_RE.test(password)) { setPwTouched(true); return; }
    setBusy(true); setError('');
    try { const r = await api('/auth/register', { method: 'POST', body: { email, password } }); done(r.user); } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function sendReset(e) {
    e?.preventDefault();
    setBusy(true);
    try { const r = await api('/auth/forgot', { method: 'POST', body: { email } }); setDemo(r.demoLink || null); setStep('inbox'); if (e === 'resend') toast('Reset link sent again'); } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function sendCode(e) {
    e?.preventDefault?.();
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 12) { setError('Please enter a valid mobile number.'); return; }
    setBusy(true); setError('');
    try {
      const r = await api('/auth/phone/send', { method: 'POST', body: { phone } });
      setDemo(r.demoCode || null); setStep('otp');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  const social = (name) => toast(`${name} sign-in isn't connected yet — continue with email or mobile.`, { tone: 'dark' });

  const weak = pwTouched && password && !PASSWORD_RE.test(password);

  return (
    <AuthStage>
      {step === 'start' && (
        <form className="auth-card" onSubmit={mode === 'email' ? submitEmail : sendCode} noValidate>
          <div className="logo-dot" />
          <h2>Welcome to Creators.app</h2>
          <p className="sub">Please sign in or sign up below.</p>
          <div className="auth-row">
            <label htmlFor="auth-id">{mode === 'email' ? 'Email' : 'Mobile number'}</label>
            <button type="button" className="auth-switch" onClick={() => { setMode(mode === 'email' ? 'phone' : 'email'); setError(''); }}>
              <Icon name={mode === 'email' ? 'phone' : 'mail'} size={15} />
              {mode === 'email' ? 'Use Mobile Number' : 'Use Email'}
            </button>
          </div>
          {mode === 'email' ? (
            <input id="auth-id" className={`field-input ${error ? 'error' : ''}`} type="email" placeholder="you@email.com" value={email} autoComplete="email"
              onChange={(e) => { setEmail(e.target.value); setError(''); }} autoFocus />
          ) : (
            <input id="auth-id" className={`field-input ${error ? 'error' : ''}`} type="tel" inputMode="tel" placeholder="+91 00000 00000" value={phone}
              onChange={(e) => { setPhone(formatPhone(e.target.value)); setError(''); }} autoFocus />
          )}
          {error && <ErrText>{error}</ErrText>}
          <button className={`btn btn-dark btn-lg btn-block ${busy ? 'busy' : ''}`} disabled={busy || (mode === 'email' ? !email.trim() : phone.replace(/\D/g, '').length < 12)}>
            {busy ? <span className="spinner" /> : mode === 'email' ? 'Continue with Email' : 'Send Code'}
          </button>
          {mode === 'email' && (
            <>
              <div className="auth-divider" />
              <button type="button" className="social-btn" onClick={() => social('Google')}><GoogleIcon /> Sign in with Google</button>
              <button type="button" className="social-btn" onClick={() => social('Apple')}><AppleIcon /> Sign in with Apple</button>
            </>
          )}
        </form>
      )}

      {step === 'password' && (
        <form className="auth-card" onSubmit={submitLogin} noValidate>
          <button type="button" className="back-btn" onClick={() => go('start')} aria-label="Back"><Icon name="arrowLeft" size={16} /></button>
          <div className="email-chip"><span>{email}</span><button type="button" onClick={() => go('start')}>Edit</button></div>
          <h3 className="step-title">Enter your password</h3>
          <p className="step-sub">Welcome back! Enter your password to continue.</p>
          <PasswordInput value={password} onChange={(v) => { setPassword(v); setError(''); }} placeholder="Enter your password" error={!!error} autoFocus />
          {error && <ErrText>{error}</ErrText>}
          <div className="forgot-row"><button type="button" onClick={() => go('forgot')}>Forgot password?</button></div>
          <button className={`btn btn-dark btn-lg btn-block ${busy ? 'busy' : ''}`} disabled={!password || busy}>{busy ? <span className="spinner" /> : 'Log In'}</button>
        </form>
      )}

      {step === 'create' && (
        <form className="auth-card" onSubmit={submitCreate} noValidate>
          <button type="button" className="back-btn" onClick={() => go('start')} aria-label="Back"><Icon name="arrowLeft" size={16} /></button>
          <div className="email-chip"><span>{email}</span><button type="button" onClick={() => go('start')}>Edit</button></div>
          <h3 className="step-title">Create a password</h3>
          <p className="step-sub">You&apos;re creating a new Creators.app account.</p>
          <PasswordInput value={password} onChange={(v) => { setPassword(v); setError(''); if (v.length >= 8) setPwTouched(true); }} onBlur={() => password && setPwTouched(true)}
            placeholder="Create a password" error={weak || !!error} autoFocus />
          {weak ? <ErrText>Password must be 8+ characters and include a letter, a number, and a symbol.</ErrText>
            : error ? <ErrText>{error}</ErrText>
              : <div className="pw-hint">Use 8+ characters with a mix of letters, numbers &amp; symbols.</div>}
          <button className={`btn btn-dark btn-lg btn-block ${busy ? 'busy' : ''}`} disabled={!PASSWORD_RE.test(password) || busy}>{busy ? <span className="spinner" /> : 'Create Account'}</button>
        </form>
      )}

      {step === 'forgot' && (
        <form className="auth-card" onSubmit={sendReset}>
          <button type="button" className="back-btn" onClick={() => go('password')} aria-label="Back"><Icon name="arrowLeft" size={16} /></button>
          <div className="email-chip"><span>{email}</span><button type="button" onClick={() => go('start')}>Edit</button></div>
          <h3 className="step-title">Reset your password</h3>
          <p className="step-sub">We&apos;ll send a reset link to the email above.</p>
          <button className={`btn btn-dark btn-lg btn-block ${busy ? 'busy' : ''}`} style={{ marginTop: 0 }} disabled={busy}>{busy ? <span className="spinner" /> : 'Send Reset Link'}</button>
        </form>
      )}

      {step === 'inbox' && (
        <div className="auth-card">
          <button type="button" className="back-btn" onClick={() => go('forgot')} aria-label="Back"><Icon name="arrowLeft" size={16} /></button>
          <div className="email-chip"><span>{email}</span><button type="button" onClick={() => go('start')}>Edit</button></div>
          <h3 className="step-title">Check your inbox</h3>
          <p className="step-sub">We&apos;ve sent a password reset link to {email}.</p>
          <button className="btn btn-dark btn-lg btn-block" style={{ marginTop: 0 }} onClick={() => go('password')}>Back to Log In</button>
          <div className="resend-line">Didn&apos;t get it? <button onClick={() => sendReset('resend')}>Resend link</button></div>
          {demo && <div className="demo-hint">Demo mode (no email service connected): <a href={demo}>open your reset link</a></div>}
        </div>
      )}

      {step === 'otp' && (
        <OtpStep phone={phone} demoCode={demo} onBack={() => go('start')} onResend={sendCode} onDone={done} />
      )}
    </AuthStage>
  );
}

function OtpStep({ phone, demoCode, onBack, onResend, onDone }) {
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(30);
  const refs = useRef([]);

  useEffect(() => { refs.current[0]?.focus(); }, []);
  useEffect(() => {
    if (left <= 0) return undefined;
    const t = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const code = digits.join('');
  const setAt = (i, v) => {
    const clean = v.replace(/\D/g, '');
    if (clean.length > 1) { // paste
      const arr = clean.slice(0, 6).split('');
      setDigits((d) => d.map((_, k) => arr[k] ?? ''));
      refs.current[Math.min(arr.length, 5)]?.focus();
      setError('');
      return;
    }
    setDigits((d) => d.map((x, k) => (k === i ? clean : x)));
    setError('');
    if (clean && i < 5) refs.current[i + 1]?.focus();
  };

  async function verify(e) {
    e.preventDefault();
    setBusy(true);
    try { const r = await api('/auth/phone/verify', { method: 'POST', body: { phone, code } }); onDone(r.user); } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return (
    <form className="auth-card" onSubmit={verify}>
      <button type="button" className="back-btn" onClick={onBack} aria-label="Back"><Icon name="arrowLeft" size={16} /></button>
      <h3 className="step-title">Enter verification code</h3>
      <p className="step-sub">We sent a 6-digit code to {phone}.</p>
      <div className={`otp-row ${error ? 'error' : ''}`}>
        {digits.map((d, i) => (
          <input key={i} ref={(el) => { refs.current[i] = el; }} inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'} maxLength={6} value={d}
            aria-label={`Digit ${i + 1}`}
            onChange={(e) => setAt(i, e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Backspace' && !digits[i] && i > 0) refs.current[i - 1]?.focus(); }} />
        ))}
      </div>
      {error && <ErrText>{error}</ErrText>}
      <div className="otp-meta">
        Didn&apos;t get a code?{' '}
        {left > 0 ? <b>Resend in 00:{String(left).padStart(2, '0')}</b>
          : <button type="button" onClick={() => { setLeft(30); setDigits(['', '', '', '', '', '']); onResend(); }}>Resend code</button>}
      </div>
      <button className={`btn btn-dark btn-lg btn-block ${busy ? 'busy' : ''}`} disabled={code.length < 6 || busy}>{busy ? <span className="spinner" /> : 'Verify'}</button>
      {demoCode && <div className="demo-hint">Demo mode (no SMS provider connected): your code is <b>{demoCode}</b></div>}
    </form>
  );
}
