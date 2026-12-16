import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { api } from './api.js';
import Landing from './pages/Landing.jsx';
import AuthFlow from './pages/AuthFlow.jsx';
import ProfileSetup from './pages/ProfileSetup.jsx';
import WebsiteSetup from './pages/WebsiteSetup.jsx';
import ResetPassword from './pages/ResetPassword.jsx';
import PublicBooking from './pages/PublicBooking.jsx';
import Layout from './dashboard/Layout.jsx';
import Home from './dashboard/Home.jsx';
import Bookings from './dashboard/Bookings.jsx';
import Availability from './dashboard/Availability.jsx';
import Placeholder from './dashboard/Placeholder.jsx';
import Messages from './dashboard/Messages.jsx';
import Analytics from './dashboard/Analytics.jsx';
import Brands from './dashboard/Brands.jsx';
import DmAutomation from './dashboard/DmAutomation.jsx';
import Posts from './dashboard/Posts.jsx';
import Wallet from './dashboard/Wallet.jsx';
import Learn from './dashboard/Learn.jsx';
import Icon from './components/Icon.jsx';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export default function App() {
  const [user, setUser] = useState(undefined);
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    api('/me').then((d) => setUser(d.user)).catch(() => setUser(null));
  }, []);

  const toast = useCallback((text, opts = {}) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, text, ...opts }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), opts.duration || 5000);
    return id;
  }, []);
  const dismissToast = (id) => setToasts((t) => t.filter((x) => x.id !== id));

  const logout = async () => { await api('/auth/logout', { method: 'POST' }); setUser(null); };

  if (user === undefined) return <div className="full-center">Loading…</div>;

  return (
    <Ctx.Provider value={{ user, setUser, toast, logout }}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<GuestOnly><AuthFlow /></GuestOnly>} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/onboarding/profile" element={<RequireAuth><ProfileSetup /></RequireAuth>} />
        <Route path="/onboarding/website" element={<RequireAuth><WebsiteSetup /></RequireAuth>} />
        <Route path="/book/:username" element={<PublicBooking />} />
        <Route path="/dashboard" element={<RequireAuth profile><Layout /></RequireAuth>}>
          <Route index element={<Home />} />
          <Route path="bookings" element={<Bookings />} />
          <Route path="bookings/availability" element={<Availability />} />
          <Route path="messages" element={<Messages />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="brands" element={<Brands />} />
          <Route path="dm-automation" element={<DmAutomation />} />
          <Route path="scheduling" element={<Posts />} />
          <Route path="wallet" element={<Wallet />} />
          <Route path="learn" element={<Learn />} />
          <Route path=":section" element={<Placeholder />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.tone || ''}`}>
            {t.tone !== 'error' && t.tone !== 'dark' && <Icon name="check" size={14} stroke={2.2} />}
            <span>{t.text}</span>
            {t.action && <button onClick={() => { t.action.onClick(); dismissToast(t.id); }}>{t.action.label}</button>}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function nextStepFor(user) {
  if (!user) return '/login';
  if (!user.profileComplete) return '/onboarding/profile';
  if (!user.onboarded) return '/onboarding/website';
  return '/dashboard';
}

function RequireAuth({ children, profile }) {
  const { user } = useApp();
  const loc = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (profile && !user.profileComplete) return <Navigate to="/onboarding/profile" replace />;
  return children;
}

function GuestOnly({ children }) {
  const { user } = useApp();
  if (user) return <Navigate to={nextStepFor(user)} replace />;
  return children;
}
