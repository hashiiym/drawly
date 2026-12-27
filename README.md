# Drawly — Universal Customizable Lucky Draw Platform

**Drawly** is a lightweight, private, and customizable platform for conducting fair, randomized name allocation events (Secret Santa, classroom draws, team pairings, and gift exchanges).

- **Organizer workflow:** Sign in with Google → Create event → Import CSV → Customize appearance → Publish → Share link → Monitor & export results.
- **Participant workflow:** Open shared link → Search name → Enter access code (if enabled) → Draw → View assigned name → Done.

---

## Architecture & Tech Stack

- **Frontend & API:** Next.js (App Router, TypeScript) + Tailwind CSS + Lucide icons
- **CSV Processing & Export:** PapaParse (`papaparse`) with leading-zero preservation, Unicode normalization, duplicate detection, and spreadsheet formula-injection protection
- **Database:** Private Google Spreadsheet (`Organizers`, `Events`, `Participants`, `Assignments`, `Appearance`)
- **Backend Data Engine:** Google Apps Script Web App (`LockService.getScriptLock()`, batch reads/writes, staged writes, HMAC-SHA256 verification, replay protection)
- **Authentication:** Google OAuth 2.0 (Authorization Code + PKCE) with AES-256-GCM encrypted HTTP-only server sessions
- **Deployment:** Vercel

---

## Project Structure

```text
drawly/
├── apps-script/
│   ├── Code.gs            # Apps Script Web App router, lock protection & batch sheet ops
│   ├── Setup.gs           # initializeDatabase() script for creating sheets & headers
│   └── Validation.gs      # HMAC signature verification, replay cache & derangement check
├── public/
│   └── sample-participants.csv
├── src/
│   ├── app/
│   │   ├── api/           # Next.js server API routes (auth, organizer events, public draw)
│   │   ├── create/        # 4-step Event Creation Wizard
│   │   ├── dashboard/     # Organizer main & per-event dashboards
│   │   ├── draw/[slug]/   # Dynamic participant website
│   │   └── page.tsx       # Minimal Drawly homepage
│   ├── components/        # AppearanceEditor, CsvParticipantImporter, ParticipantDrawView, etc.
│   ├── lib/               # Derangement, crypto, CSV, validation, rate-limit, Apps Script client
│   └── types/drawly.ts    # Shared TypeScript interfaces
├── tests/drawly.test.ts   # Automated unit & integration tests
├── .env.example
└── vercel.json
```

---

## Setup Guide

### 1. Create the Google Spreadsheet

1. Go to [Google Sheets](https://sheets.google.com) and create a **new blank spreadsheet** (e.g., `Drawly Database`).
2. Keep the spreadsheet **private** (do not share publicly or publish to the web).
3. Copy its Spreadsheet ID from the URL:
   `https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`

### 2. Deploy the Google Apps Script Backend

1. Go to [Google Apps Script](https://script.google.com) and click **New project** (or open **Extensions → Apps Script** from your spreadsheet).
2. Create three script files matching `apps-script/`:
   - `Setup.gs` (paste contents of `apps-script/Setup.gs`)
   - `Validation.gs` (paste contents of `apps-script/Validation.gs`)
   - `Code.gs` (paste contents of `apps-script/Code.gs`)
3. Generate a strong shared HMAC secret (at least 32 random bytes):
   ```bash
   openssl rand -hex 32
   ```
4. In Apps Script, open **Project Settings (gear icon) → Script Properties** and add:
   - `SPREADSHEET_ID`: your spreadsheet ID from step 1
   - `APPS_SCRIPT_HMAC_SECRET`: the 64-char hex secret you generated
5. In the Apps Script editor, select **`initializeDatabase`** from the function dropdown and click **Run**. Authorize the script when prompted. Verify your spreadsheet now has 5 sheets with bold frozen headers:
   - `Organizers`
   - `Events`
   - `Participants`
   - `Assignments`
   - `Appearance`
6. Click **Deploy → New deployment**:
   - **Select type:** Web app
   - **Execute as:** Me
   - **Who has access:** Anyone *(requests are cryptographically authenticated via HMAC-SHA256 + timestamp + nonce replay protection; never share the Web App URL publicly)*
7. Copy the deployed **Web app URL** (`https://script.google.com/macros/s/.../exec`).

### 3. Configure Google OAuth 2.0

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Go to **Google Auth Platform / APIs & Services → OAuth consent screen**:
   - Choose **External**, fill in App name (`Drawly`), support email, and developer contact.
   - Add scopes: `openid`, `email`, `profile`.
3. Go to **Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**
   - Authorized redirect URIs:
     - Local development: `http://localhost:3000/api/auth/google/callback`
     - Production (Vercel): `https://your-project.vercel.app/api/auth/google/callback`
4. Copy the **Client ID** and **Client Secret**.

### 4. Configure Environment Variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Fill in all values:

```env
NEXT_PUBLIC_APP_URL=http://localhost:3000
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
SESSION_SECRET=<openssl rand -hex 32>
ACCESS_CODE_HASH_SECRET=<openssl rand -hex 32>
APPS_SCRIPT_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
APPS_SCRIPT_HMAC_SECRET=<exact same secret set in Apps Script Properties>
```

### 5. Local Development & Verification

```bash
npm install
npm run typecheck
npm run lint
npm test
npm run build
npm run dev
```

Open `http://localhost:3000`.

### 6. Deploy to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket and import it into [Vercel](https://vercel.com).
2. Add all environment variables from `.env.example` in **Vercel Project Settings → Environment Variables**, setting `NEXT_PUBLIC_APP_URL` to your production `https://...` URL.
3. Ensure your production callback URL (`https://your-domain/api/auth/google/callback`) is added to your Google OAuth Authorized redirect URIs.
4. Deploy. `vercel.json` automatically configures security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).

---

## Security Highlights

- **Server-side derangement:** Generated using Node `crypto.randomInt` upon publishing; validated again inside Google Apps Script before activating the event.
- **Staged writes & rollback:** Assignments are written and verified in Google Sheets before `Events.status` transitions to `active`.
- **Concurrency control:** `LockService.getScriptLock()` guards all state-mutating operations and draw completions, flushing writes before releasing the lock.
- **Idempotency:** Each draw attempt carries a unique `draw_request_id` so network retries cannot double-consume or mutate results.
- **Access code verification:** Enabled by default; hashed via keyed HMAC-SHA256 scoped per `(event_id, participant_id)` and protected by rate limits. When disabled for trusted groups, name-only result recovery is blocked.
- **Formula injection defense:** Leading `=`, `+`, `-`, `@`, tab, and CR characters are blocked on participant input, stored as plain text (`@`) in Google Sheets, and escaped on CSV exports.
