import { useParams } from 'react-router-dom';

const TITLES = {
  messages: 'Messages', analytics: 'Analytics', brands: 'Brands & Work', 'dm-automation': 'DM Automation',
  scheduling: 'Scheduling Posts', wallet: 'Wallet & Earnings', learn: 'Learn & Earn',
};

export default function Placeholder() {
  const { section } = useParams();
  const title = TITLES[section] || 'Coming soon';
  return (
    <div>
      <div className="page-head"><div><h1>{title}</h1><p>This section isn&apos;t part of the current release.</p></div></div>
      <div className="placeholder-page">{title} is coming soon. Bookings and your website are live today.</div>
    </div>
  );
}
