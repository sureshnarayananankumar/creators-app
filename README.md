# Creators.app — Login & Bookings

Full-stack implementation of the **Creator Registration & Login** and **Bookings** flows from the Figma "Assignment" file.

**Stack:** React 19 + Vite (frontend) · Node.js + Express 5 (API) · PostgreSQL (Render) / embedded PGlite (local dev) · JWT cookie sessions · bcrypt.

## Features

**Registration & login**
- Sign in / sign up with email → existing accounts get the password step, new emails get "Create a password" (8+ chars, letter, number, symbol) with inline validation states.
- Sign in with mobile number → 6-digit OTP with resend timer and "code didn't match" state.
- Forgot password → reset link → "Check your inbox" → set a new password.
- Complete your profile: photo upload with crop & zoom, size/type validation, "upload failed" retry, username availability check with suggestions.
- "Here's your website" preview with colour and font customisation.

**Bookings**
- First-time intro (hero + Get started steps).
- Availability & pricing: weekly hours with multiple slots per day, time pickers that grey out times in use, copy hours to other days, booking rules, unavailable days calendar (warns about calls already booked), timezone, pricing per call type/duration, unsaved-changes guards (leaving the page or switching tabs), saving state + toast.
- Bookings dashboard: stats, Brands/Fans tabs, requests that need a response (accept, decline with reason/message + refund + Undo), side panel with request details, upcoming calls with Join / Live states, cancel one or all upcoming calls, next-call card, past calls, booking link card.
- Upcoming call notifications on any dashboard page (10 minutes before, and when the call goes live).
- Public booking page (`/book/:username`) where fans and brands pick a call type, day and slot — requests show up in the creator's dashboard.

**Rest of the dashboard (all dynamic, stored in PostgreSQL)**
- Home: live stats, requests needing a response, upcoming calls, scheduled posts, recent messages.
- Messages: inbox with search and filters, replies, quick replies; booking-page messages and decline notes land here.
- DM Automation: keyword → reply rules, on/off, edit/delete, a tester; rules auto-reply to incoming messages.
- Scheduling Posts: schedule, draft, edit, duplicate, publish and delete posts; list and 7-day view; per-platform caption limits.
- Brands & Work: deal pipeline board/list (new → negotiating → in progress → completed), barter deals, brand call requests.
- Wallet & Earnings: available/pending balances from calls and deals, transactions, withdrawals with validation.
- Analytics: revenue by month, requests by status, busiest days, call-type split, top fans.
- Learn & Earn: lessons with saved progress and course rewards.
- Sidebar badges (Messages, Brands & Work) are live counts.

New creators get a few sample requests and calls so the dashboard can be explored right away.

## Run locally

```bash
npm install
npm run dev        # API on :3000, Vite on :5173 (proxying /api)
# or production mode
npm run build && npm start   # http://localhost:3000
```

No database setup needed locally — without `DATABASE_URL` an embedded Postgres (PGlite) is stored in `./data`.

## Deploy (Render)

`render.yaml` is a Blueprint that creates the web service and a PostgreSQL database and wires `DATABASE_URL`, `JWT_SECRET` and `NODE_ENV`.

## Notes
- No SMS or email provider is connected, so with `OTP_DEMO=true` the OTP code and the reset link are shown on screen. Set it to `false` once a provider is wired in.
- Google / Apple sign-in buttons are present but need OAuth credentials to work.
- "Join call" opens a Jitsi Meet room for the booking; payments are simulated.
