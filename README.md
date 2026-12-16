# Creators.app — Creator Login, Bookings & Dashboard

A full-stack web app built from the Figma **"Assignment"** file. It covers the **Creator Registration & Login** flow, the **Bookings** flow, and a working creator dashboard.

- **Live app:** https://creators-app.onrender.com
- **Repository:** https://github.com/sureshnarayananankumar/creators-app

> The app runs on Render's free plan. After a period of inactivity the first request can take up to ~50 seconds while the instance wakes up.

---

## Contents

1. [Tech stack](#tech-stack)
2. [Features](#features)
3. [Screens and routes](#screens-and-routes)
4. [Project structure](#project-structure)
5. [Database](#database)
6. [API reference](#api-reference)
7. [Running locally](#running-locally)
8. [Environment variables](#environment-variables)
9. [Deployment (Render)](#deployment-render)
10. [Testing](#testing)
11. [Demo mode and limitations](#demo-mode-and-limitations)

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, React Router 7, Vite, plain CSS (design tokens taken from the Figma file) |
| Fonts | Geist and Inter, self-hosted via `@fontsource` (plus Figtree, DM Sans and Urbanist for the website font picker) |
| Backend | Node.js 22, Express 5 |
| Auth | JWT stored in an httpOnly cookie, passwords hashed with bcrypt |
| Database | PostgreSQL in production. Locally the app falls back to an embedded Postgres (PGlite), so no database setup is needed |
| Hosting | Render (Node web service plus Render PostgreSQL) |

---

## Features

### 1. Creator registration and login (Figma: *01 — Creator Registration & Login*)

- **Landing page** with "Sign In" and "Join as a Creator". All sign-in and onboarding cards appear over a blurred landing page, as in the design.
- **Continue with Email**
  - Existing account: "Enter your password" step, with a show/hide toggle and a "Forgot password?" link.
  - New email: "Create a password" step. The rule is 8+ characters with a letter, a number and a symbol, and the strength is checked as you type.
  - Error states: invalid email, incorrect password, weak password.
- **Use Mobile Number** (+91 formatting) → **6-digit code** screen.
  - Supports paste, auto-advance between boxes and backspace navigation.
  - "Resend in 00:30" countdown, and a "That code didn't match" error state.
- **Forgot password:** "Reset your password" → "Check your inbox" → reset link → choose a new password, after which you're signed in.
- **Sign in with Google / Apple** buttons are present. They show a notice until OAuth keys are configured.
- **Complete your profile**
  - Photo upload with a **crop & zoom** modal (drag to position, slider to zoom).
  - Validation: "A profile photo is required", "This file is too large. Please use a PNG or JPG under 5MB." and an "Upload failed" screen with "Try Again".
  - Live **username availability** check. Taken names show suggestions you can click ("Try: aanya.kapoor …").
- **Here's your website:** live preview of the creator page with colour (Purple / Charcoal / Orange / Red) and font (Geist / Figtree / DM Sans / Urbanist) choices. "Complete Building the Website" or "Skip to Dashboard".

### 2. Bookings (Figma: *Bookings*)

- **First-time intro:** hero ("Get paid for your time, and let brands come to you") and the Get started steps.
- **Availability & pricing** (two tabs)
  - **Weekly hours**
    - Several time slots per day, with checkboxes per day.
    - Add or edit a slot with start/end time pickers; times already in use are greyed out.
    - Overlap validation.
  - **Copy hours** popover: copy one day's hours to other days. Days with identical hours are detected ("already have these hours"), and copying to Sunday turns it on.
  - **Unavailable days:** calendar range picker with a note field. Days already blocked are disabled, and the modal warns when booked calls fall on the chosen days.
  - **Booking rules:** break between calls, notice before a booking, how far ahead people can book, and "Reset to recommended".
  - **Barter collaborations** card and timezone selector.
  - **Pricing tab:** video and voice calls can each be turned on or off, with several durations and prices.
  - **Saving:** "Saving…" state, then a toast: "Availability saved · Your booked calls stay as they are".
  - **Unsaved-changes guards:**
    - Leaving the page: Discard / Save and leave / Keep editing.
    - Switching to the Pricing tab: Discard / Save availability / Stay on Availability.
    - Closing or reloading the browser tab.
- **Bookings dashboard**
  - Stat cards; Brands / Fans tabs; Past calls.
  - **Needs your response** cards:
    - Price, "Respond in Xh" countdown, and a conflict note when two requests ask for the same slot.
    - Requests expire after 48h, or 2h before the call.
  - **Accept:** accepting a request automatically declines any other pending request for the same slot.
  - **Decline modal:**
    - A reason, a message of up to 300 characters, and "Send my booking link", with a refund note.
    - After declining, a toast offers **Undo**.
  - **View details** side panel: call, when, payment and the fan's message, with Accept / Decline.
  - **Upcoming list**
    - Labels per call: Today, "Starts in …", a green "Join" button within 10 minutes, and "Live" with "Join now" once the call starts.
    - "…" menu: view details, cancel one call, or cancel all upcoming calls.
  - **Right column:** needs response / upcoming this week, earned this month, next-call card ("Opens at", "Join call", "Live now"), AI agent card, booking link card.
- **Call notifications on any dashboard page**
  - 10 minutes before a call: "Your call with Kabir is coming up" (Remind me in 5 min / Open lobby).
  - When the call starts: "Kabir is waiting — your call has started" (Dismiss / Join now).
- **Public booking page** (`/book/:username`)
  - Fans and brands choose a call type, day and time. Times are calculated from the creator's hours, rules, unavailable days and existing bookings.
  - Requests appear in the creator's dashboard, and the visitor's message goes to the creator's Messages inbox.

### 3. Creator dashboard (all sections store their data in the database)

| Section | What it does |
|---|---|
| **Home** | Greeting, live stats (requests, calls this week, available balance, unread messages), requests needing a reply, upcoming calls, scheduled posts, recent messages, next call, booking link |
| **Messages** | Inbox with search and filters (All / Unread / Fans / Brands), conversation view, reply box, quick replies (share booking link…), delete conversation, unread counts |
| **DM Automation** | Keyword → auto-reply rules: create, edit, pause or delete. A tester shows which rule matches a sample message. Active rules really reply to incoming messages and count how many replies they've sent |
| **Scheduling Posts** | Schedule, draft, edit, duplicate, publish now and delete posts for Instagram / YouTube / X / LinkedIn. Per-platform caption limits, no times in the past, list view and next-7-days view |
| **Brands & Work** | Deal pipeline board or list (New → Negotiating → In progress → Completed / Declined), fee or barter, due dates (overdue shown in red), notes, brand call requests, pipeline value |
| **Wallet & Earnings** | Available and pending balance from completed calls and deals, totals, transaction history with filters, withdrawals (₹100 minimum, can't exceed the balance) |
| **Analytics** | Revenue by month (calls and deals; 3, 6 or 12 months), requests by status, busiest weekdays, video vs voice, fan vs brand requests, top fans |
| **Learn & Earn** | Three courses with lessons. Progress is saved per user, and completing a course shows its reward |

The sidebar badges (Messages, Brands & Work) show live counts. The layout is responsive: on phones the sidebar collapses into a menu, Messages switches between the list and the chat, and grids stack.

---

## Screens and routes

| Route | Screen |
|---|---|
| `/` | Landing page |
| `/login` | Sign in / sign up (email, password, create password, forgot password, check inbox, mobile number, verification code) |
| `/reset-password?token=…` | Choose a new password |
| `/onboarding/profile` | Complete your profile (+ crop photo / upload failed) |
| `/onboarding/website` | Here's your website |
| `/dashboard` | Home |
| `/dashboard/bookings` | Bookings intro or Bookings dashboard |
| `/dashboard/bookings/availability` | Availability & pricing |
| `/dashboard/messages` | Messages |
| `/dashboard/dm-automation` | DM Automation |
| `/dashboard/scheduling` | Scheduling Posts |
| `/dashboard/brands` | Brands & Work |
| `/dashboard/wallet` | Wallet & Earnings |
| `/dashboard/analytics` | Analytics |
| `/dashboard/learn` | Learn & Earn |
| `/book/:username` | Public booking page |

---

## Project structure

```
creators-app/
├── index.html
├── vite.config.js
├── render.yaml                # Render Blueprint (web service + env vars)
├── server/
│   ├── index.js               # Express app: auth, profile, website, availability, bookings, public booking, static files
│   ├── extra.js               # Home summary, messages, automations, posts, deals, wallet, analytics, learn
│   ├── db.js                  # PostgreSQL (DATABASE_URL) or embedded PGlite; migrations
│   └── time.js                # Timezone helpers (Intl-based)
└── src/
    ├── main.jsx, App.jsx      # Routing, session, toasts
    ├── api.js                 # fetch wrapper + formatting helpers
    ├── styles.css             # Design tokens and all component styles (responsive)
    ├── components/Icon.jsx    # Icon set
    ├── pages/                 # Landing, AuthFlow, ProfileSetup, WebsiteSetup, ResetPassword, PublicBooking
    └── dashboard/             # Layout (sidebar + notifications), Home, Bookings, Availability,
                               # Messages, DmAutomation, Posts, Brands, Wallet, Analytics, Learn, shared UI
```

---

## Database

Tables are created automatically at startup.

| Table | Purpose |
|---|---|
| `users` | Email / phone, bcrypt password hash, name, username, avatar, website colour and font |
| `otps`, `reset_tokens` | Phone verification codes and password-reset tokens (they expire) |
| `availability` | Timezone, weekly hours (JSON), unavailable days, booking rules, pricing |
| `bookings` | Fan and brand call requests and their status (pending / accepted / declined / cancelled / expired) |
| `threads`, `messages` | Messages inbox |
| `automations` | DM automation rules |
| `posts` | Scheduled, draft and published posts |
| `deals` | Brand deal pipeline |
| `payouts` | Withdrawals |
| `lesson_progress` | Learn & Earn progress |

New accounts get realistic sample data (requests, calls, conversations, deals, posts, past earnings) so every screen can be explored right away. All of it can be edited or deleted.

---

## API reference

All endpoints are under `/api`. The ones marked 🔒 need the session cookie.

**Auth:** `POST /auth/check-email`, `POST /auth/register`, `POST /auth/login`, `POST /auth/phone/send`, `POST /auth/phone/verify`, `POST /auth/forgot`, `POST /auth/reset`, `POST /auth/logout`, 🔒 `GET /me`

**Profile & website:** 🔒 `GET /username-available?u=`, 🔒 `PUT /profile`, 🔒 `PUT /website`

**Availability & bookings:** 🔒 `GET|PUT /availability`, 🔒 `GET /bookings`, 🔒 `POST /bookings/:id/accept`, 🔒 `POST /bookings/:id/decline`, 🔒 `POST /bookings/:id/undo`, 🔒 `POST /bookings/cancel-all`

**Public booking:** `GET /public/:username`, `GET /public/:username/slots?date=&duration=`, `POST /public/:username/book`

**Dashboard:** 🔒 `GET /summary`
- Messages: 🔒 `GET /threads`, 🔒 `GET|DELETE /threads/:id`, 🔒 `POST /threads/:id/messages`
- DM Automation: 🔒 `GET|POST /automations`, 🔒 `PUT|DELETE /automations/:id`, 🔒 `POST /automations/test`
- Posts: 🔒 `GET|POST /posts`, 🔒 `PUT|DELETE /posts/:id`, 🔒 `POST /posts/:id/publish`
- Deals: 🔒 `GET|POST /deals`, 🔒 `PUT|DELETE /deals/:id`
- Wallet: 🔒 `GET /wallet`, 🔒 `POST /wallet/withdraw`
- Analytics: 🔒 `GET /analytics?months=`
- Learn & Earn: 🔒 `GET /learn`, 🔒 `POST /learn/:lesson`

**Health:** `GET /health`

---

## Running locally

Requirements: Node.js 20+.

```bash
git clone https://github.com/sureshnarayananankumar/creators-app.git
cd creators-app
npm install

# Development: API on :3000, Vite dev server on :5173 (proxies /api)
npm run dev

# Production build
npm run build
npm start            # http://localhost:3000
```

Without `DATABASE_URL`, data is stored in an embedded Postgres in `./data`. Delete that folder to start fresh.

---

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Production | PostgreSQL connection string |
| `PG_SCHEMA` | No | Keep this app's tables in their own schema (used on Render, where the database is shared) |
| `JWT_SECRET` | Production | Secret used to sign session tokens |
| `OTP_DEMO` | No (default `true`) | When `true`, verification codes and reset links are shown on screen because no SMS or email provider is connected |
| `NODE_ENV` | Production | `production` turns on secure cookies |
| `PORT` | No | Defaults to `3000` |

See `.env.example`.

---

## Deployment (Render)

`render.yaml` is a Render Blueprint. It defines:

- **Web service** `creators-app` (Node 22, free plan)
  - Build: `npm ci --include=dev && npm run build`
  - Start: `npm start`
  - Health check: `/api/health`
- **Environment variables:** `NODE_ENV`, `NODE_VERSION`, a generated `JWT_SECRET`, `OTP_DEMO`, `DATABASE_URL` and `PG_SCHEMA=creators_app`.
  - `DATABASE_URL` is linked to the workspace's existing PostgreSQL instance.
  - Because of `PG_SCHEMA`, all of the app's tables live in the separate `creators_app` schema.

To redeploy after pushing changes, open the service in Render and choose **Manual Deploy → Deploy latest commit**. Alternatively, connect the GitHub account in Render to turn on auto-deploy.

---

## Testing

The flows were tested end to end in headless Chrome at desktop (1440px) and mobile (390px) widths:

- sign-up, every validation error, phone code, forgot / reset password;
- profile with photo crop, website customisation;
- availability editing, copy hours, unsaved-changes prompts, unavailable days, pricing;
- accept / decline / undo, side panel, cancel calls;
- public booking, which feeds both Bookings and Messages;
- messages and replies, automation create and test, post scheduling and the week view;
- deal pipeline moves, withdrawals and their limits, analytics, lesson progress.

Every dashboard page was also checked for horizontal overflow at mobile width.

---

## Demo mode and limitations

- **SMS / email:** no provider is connected. With `OTP_DEMO=true` the verification code and the reset link are shown on screen.
- **Google / Apple sign-in:** the UI is in place, but OAuth client credentials are needed.
- **Payments and payouts** are simulated; no real money moves.
- **"Join call"** opens a Jitsi Meet room for the booking.
- **AI agent and connected social channels** are represented in the UI. DM automations apply to messages that arrive through the booking page.
- **Free hosting:** Render's free plan sleeps when idle, and the free database has Render's free-tier limits.
