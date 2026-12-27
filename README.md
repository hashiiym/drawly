<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/brand/logos/logo-white.svg">
    <img src="public/brand/logos/logo-black.svg" alt="Drawly" width="210">
  </picture>

  <h1>A simpler way to draw.</h1>

  <p><strong>Simple. Random. Fair.</strong></p>
  <p>Organize private, randomized name draws for any occasion.<br>
  Upload your people. Make it your own. Share one link.</p>

  <a href="https://drawlynow.vercel.app/"><img alt="Launch Drawly" src="https://img.shields.io/badge/Launch_Drawly-151515?style=for-the-badge&logo=vercel&logoColor=white"></a>
  <a href="https://github.com/hashiiym/drawly/issues"><img alt="Share feedback" src="https://img.shields.io/badge/Share_feedback-D7FA52?style=for-the-badge&logo=github&logoColor=151515"></a>

  <br>

  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-151515"></a>
  <img alt="Next.js 15" src="https://img.shields.io/badge/Next.js-15-151515?logo=nextdotjs">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white">
  <img alt="Google Sheets" src="https://img.shields.io/badge/Google_Sheets-backend-34A853?logo=googlesheets&logoColor=white">
  <a href="RANDOMNESS-REPORT.md"><img alt="Fairness audit" src="https://img.shields.io/badge/randomness-audit-151515"></a>

  <br><br>

  <a href="#how-it-works">How it works</a> ·
  <a href="#getting-started">Setup</a> ·
  <a href="#how-randomness-works">Fairness</a> ·
  <a href="#contributing">Contribute</a>

  <br><br>

  <img src="public/brand/social/og-image.png" alt="Drawly brand — digital name draws" width="720">
</div>

---

## What is Drawly?

Drawly replaces the traditional paper-based lucky draw with a simple, customizable digital experience. It is designed for classroom friend selections, Secret Santa, community events and other occasions where each person needs to receive one randomly assigned name.

Organizers sign in with Google, import a list of participants and publish a custom event page. Participants open the shared link and pick their assigned name without creating an account.

Unlike a basic random-name picker, Drawly assigns **every participant exactly one distinct recipient** and keeps the mapping fixed for the lifetime of the published draw.

**Try the hosted application:** [drawlynow.vercel.app](https://drawlynow.vercel.app/)

## How it works

| Organizer | Participant |
| :--- | :--- |
| 01 — Sign in and create an event | 01 — Open the shared event link |
| 02 — Import participants from a CSV | 02 — Search and select your own name |
| 03 — Customize the event page | 03 — Enter a private code if required |
| 04 — Publish and share the link | 04 — Reveal your assigned name |
| 05 — Track progress and export results | 05 — Revisit your result through authorized recovery |

### Features

| Capability | Description |
| :--- | :--- |
| Random name allocation | Server-side derangement; no self-assignments or duplicate recipients |
| CSV import & export | PapaParse, participant validation, identifiers and result exports |
| Custom event pages | Editable text, colours, fonts and live appearance preview |
| Account-free participation | Only organizers need a Google account to sign in |
| Optional private access codes | Per-participant verification for groups that need stronger identity checks |
| Result recovery | Browser-based recovery and organizer-assisted one-time recovery links |
| Organizer dashboard | Event management, participation tracking and private results |
| Multiple events | Independent participant lists, settings and allocation records |

## How randomness works

The core of Drawly is a **uniform random derangement**: a permutation in which no participant maps to themselves.

- Assignments are created once, on the server, when the organizer publishes an event.
- The engine uses Node.js `crypto.randomInt()` and Fisher–Yates shuffle with rejection sampling.
- Every valid complete derangement has equal probability under the algorithm.
- The mapping is validated before storage and checked again by the Apps Script backend.
- Drawing reveals a persisted result; it does not run another shuffle.

For an event with `n` participants, the probability of receiving any particular eligible recipient is `1 / (n - 1)`. For example, in a 73-person event each eligible recipient has a 1/72 chance (approximately 1.39%) before the draw.

> **Fairness audit:** The repository's [randomness report](RANDOMNESS-REPORT.md) documents 1.9 million allocation simulations, mathematical justification and statistical tests. It also documents the removal of the former Sattolo fallback. This is a report of the allocation engine, not an independent certification of the hosted service or proof of identity verification.

Read the implementation: [derangement.ts](src/lib/derangement.ts).

## Architecture

```mermaid
flowchart TD
    O[Organizer] --> W[Next.js application]
    P[Participant] --> W
    O -. Google OAuth .-> W
    W --> A[Server API routes]
    A --> R[Random allocation engine]
    A -->|HMAC-signed requests| G[Google Apps Script]
    G -->|Batch reads and writes| S[(Private Google Sheets)]
```

The browser never communicates directly with the private spreadsheet. The Next.js server verifies organizer sessions, handles participant requests and signs backend calls. Apps Script handles persistence, locking and validation.

| Layer | Technology |
| :--- | :--- |
| Frontend | Next.js App Router, React, TypeScript |
| Styling | Tailwind CSS, Lucide |
| CSV | PapaParse |
| Authentication | Google OAuth 2.0 with PKCE, encrypted HTTP-only sessions |
| Backend | Next.js server routes, Google Apps Script |
| Storage | Private Google Sheets |
| Deployment | Vercel |

## Getting started

### Prerequisites

- Git, Node.js 22 (recommended) and npm
- A Google account and Google Cloud project
- A private Google spreadsheet for development
- Your own OAuth credentials and Apps Script deployment

Use a separate test spreadsheet for development. Never point contributor tests at the hosted production database.

### 01 — Clone & install

Fork the repository on GitHub if you intend to contribute, then clone your fork. To explore the upstream repository directly:

```bash
git clone https://github.com/hashiiym/drawly.git
cd drawly
npm ci
```

Copy the environment template:

```bash
cp .env.example .env.local
```

PowerShell alternative: `Copy-Item .env.example .env.local`.

### 02 — Set up the Google Sheets backend

1. Create a [Google spreadsheet](https://sheets.google.com/) and keep it private. Copy the ID from the URL between `/d/` and `/edit`.
2. Open **Extensions → Apps Script**, or create a new [Apps Script project](https://script.google.com/).
3. Copy the contents of [Setup.gs](apps-script/Setup.gs), [Validation.gs](apps-script/Validation.gs) and [Code.gs](apps-script/Code.gs) into three matching script files in the same project.
4. Generate an HMAC secret using the command in the environment section below.
5. In **Project Settings → Script Properties**, add:

| Property | Value |
| :--- | :--- |
| `SPREADSHEET_ID` | Your private spreadsheet ID |
| `APPS_SCRIPT_HMAC_SECRET` | The same HMAC secret used by the Next.js server |

6. Select `initializeDatabase` from the function dropdown, click **Run**, and authorize the script.
7. Verify that the following tabs exist with their initialized headers: `Organizers`, `Events`, `Participants`, `Assignments`, `Appearance`.
8. Select **Deploy → New deployment → Web app**. Set **Execute as: Me** and **Who has access: Anyone**. The backend requires signed requests; keep the signing secret private.
9. Copy the deployment URL ending in `/exec`.

When changing Apps Script code, update the existing web app deployment to a new version so the frontend and backend remain compatible.

### 03 — Configure Google OAuth

1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Create a project and configure Google Auth Platform branding and audience (External for general public organizers).
3. Use the identity scopes `openid`, `email` and `profile`. Add your test account if the app is in testing mode.
4. Create an OAuth client of type **Web application**.
5. Add these authorized redirect URIs:

```text
http://localhost:3000/api/auth/google/callback
https://YOUR-DEPLOYMENT.vercel.app/api/auth/google/callback
```

Replace the production hostname with your own. Copy the client ID and client secret to your local environment.

### 04 — Environment variables

The canonical list is [.env.example](.env.example).

Generate **three independent secrets**, one for each secret field below, by running this command separately three times:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

| Variable | Value |
| :--- | :--- |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` for development |
| `GOOGLE_CLIENT_ID` | OAuth web client ID |
| `GOOGLE_CLIENT_SECRET` | OAuth web client secret |
| `SESSION_SECRET` | Independent random 32-byte hex secret |
| `ACCESS_CODE_HASH_SECRET` | Independent random 32-byte hex secret |
| `APPS_SCRIPT_URL` | Deployed Apps Script URL ending in /exec |
| `APPS_SCRIPT_HMAC_SECRET` | Independent random 32-byte hex secret, matching Script Properties |

> **Never commit credentials.** Keep secrets in `.env.local`, Vercel server-side environment variables and Apps Script Properties where required. Do not add real participant data to issues, tests or screenshots.

### 05 — Run locally

```bash
npm run dev
```

Open [localhost:3000](http://localhost:3000), sign in as an organizer and create a dummy event using the [sample CSV](public/sample-participants.csv).

Example CSV format:

```csv
name,identifier
Participant A,01
Participant B,02
Participant C,03
```

The name column is required; an identifier may be used to distinguish participants with identical names.

### 06 — Deploy

Import your own repository into [Vercel](https://vercel.com/new), select the Next.js preset and configure the same environment variables. Set `NEXT_PUBLIC_APP_URL` to your deployment's HTTPS URL and register the matching Google OAuth callback. Verify both organizer and participant flows using test data.

## Project structure

```text
drawly/
├── apps-script/              # Sheets backend and request validation
│   ├── Setup.gs
│   ├── Validation.gs
│   └── Code.gs
├── public/
│   ├── brand/                # Web-ready brand assets
│   └── sample-participants.csv
├── src/
│   ├── app/
│   │   ├── api/              # Auth, event management, public draw APIs
│   │   ├── create/           # Event creation wizard
│   │   ├── dashboard/        # Organizer dashboards
│   │   └── draw/[slug]/      # Participant experience
│   ├── components/           # Reusable UI and appearance editor
│   ├── lib/                  # Crypto, CSV, sessions, validation, backend
│   └── types/                # Shared TypeScript interfaces
├── tests/                    # Automated tests
├── drawly-brand-kit/          # Brand guidelines and source assets
├── CONTRIBUTING.md
├── RANDOMNESS-REPORT.md
├── LICENSE
└── .env.example
```

## Quality checks

Before submitting a change, run:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

For allocation changes, check self-assignment prevention, recipient uniqueness, full coverage and distribution uniformity. For backend changes, test retries, simultaneous draws, organizer isolation and recovery with a disposable event. Automated tests are not a substitute for a live integration test.

## Security & limitations

- Organizer access is authenticated; private results must not be exposed in public endpoints.
- Google Apps Script uses HMAC-signed requests, replay checks and script-level locks for shared writes.
- Private access codes are hashed; keep the original access-code CSV secure if codes are enabled.
- With access codes disabled, anyone with the event link can impersonate an unclaimed participant. Browser recovery is not proof of identity and does not replace verification.
- Google Sheets and Apps Script have quotas and are intended for small-to-medium events in this implementation (up to 500 participants per event).
- An explicit event reset clears the existing mapping. Never reset a live event just to troubleshoot recovery.
- The organizer and underlying spreadsheet owner can access stored assignment data; this is not an end-to-end anonymous protocol.

Report security-sensitive findings privately to the maintainer rather than posting secrets, participant data or working exploit details in a public issue.

## Contributing

**Open source. Open to ideas.**

Whether you are fixing a bug, improving the design, strengthening fairness or documenting the setup, contributions are welcome.

| I want to… | Start here |
| :--- | :--- |
| Report a bug | [Open an issue](https://github.com/hashiiym/drawly/issues/new) |
| Propose a feature | [Share a suggestion](https://github.com/hashiiym/drawly/issues) |
| Improve the code | [Read the contribution guide](CONTRIBUTING.md) |
| Review current changes | [Pull requests](https://github.com/hashiiym/drawly/pulls) |
| Understand the allocation engine | [Randomness report](RANDOMNESS-REPORT.md) |

### Your first pull request

1. Fork the repository and clone your fork.
2. Create a focused branch, e.g. `git switch -c feat/improve-name-search`.
3. Make the change and add tests where appropriate.
4. Run all quality checks.
5. Commit and push your branch, then open a PR against `main`.
6. Explain the problem, the solution, testing evidence and any remaining limitations. Include anonymized screenshots for UI changes.

### Ideas for future improvements

These are suggested contribution areas, not promises of scheduled releases. Check existing issues before starting.

| Area | Possible contribution |
| :--- | :--- |
| Accessibility | Keyboard navigation, screen-reader testing and contrast checks |
| Participant experience | Search ranking, mobile usability and recovery guidance |
| Localization | Multilingual UI and international name handling |
| Verification | Convenient, privacy-conscious participant verification options |
| Reliability | Repeatable end-to-end tests, quota handling and concurrency tests |
| Documentation | Setup walkthroughs, troubleshooting and reproducible fairness tests |

Keep changes scoped, preserve the organizer's customized event design, and do not compromise allocation fairness or participant privacy.

## License

Drawly is released under the [MIT License](LICENSE).

<div align="center">
  <br>
  <img src="public/brand/logos/mark-black.png" alt="Drawly symbol" width="36">
  <p><strong>Your event. Your people. Your draw.</strong></p>
  <p>Built by <a href="https://github.com/hashiiym">Muhammed Hashim C H</a> · Open to contributions.</p>
  <p><a href="https://drawlynow.vercel.app/">Website</a> · <a href="https://github.com/hashiiym/drawly">GitHub</a> · <a href="https://github.com/hashiiym/drawly/issues">Feedback</a></p>
</div>
