import { useNavigate } from 'react-router-dom';
import { useApp, nextStepFor } from '../App.jsx';

export function LandingPage({ onSignIn, onJoin }) {
  return (
    <div className="landing">
      <nav className="landing-nav">
        <div className="landing-logo" />
        <div className="landing-links">
          <span>Nav 1</span><span>Nav 2</span><span>Nav 3</span><span>Nav 4</span>
        </div>
        <div className="landing-actions">
          <button className="signin" onClick={onSignIn}>Sign In</button>
          <button className="join" onClick={onJoin}>Join as a Creator</button>
        </div>
      </nav>
      <section className="landing-hero">
        <div className="eyebrow">Placeholder eyebrow text</div>
        <h1>Lo-Fi Dummy Headline Goes Here</h1>
        <p>Placeholder supporting copy for the dummy landing page. This text stands in for real messaging until content is finalized.</p>
        <div className="cta">
          <button className="primary" onClick={onJoin}>Get Started</button>
          <button className="secondary" onClick={() => document.getElementById('lp-img')?.scrollIntoView({ behavior: 'smooth' })}>Learn More</button>
        </div>
      </section>
      <div className="landing-image" id="lp-img">IMAGE PLACEHOLDER</div>
    </div>
  );
}

export default function Landing() {
  const nav = useNavigate();
  const { user } = useApp();
  const go = () => nav(user ? nextStepFor(user) : '/login');
  return <LandingPage onSignIn={go} onJoin={go} />;
}

// Blurred landing page behind auth / onboarding cards (as in the design).
export function AuthStage({ children, top }) {
  return (
    <div className="auth-stage">
      <LandingPage />
      <div className={`auth-overlay ${top ? 'top' : ''}`}>{children}</div>
    </div>
  );
}
