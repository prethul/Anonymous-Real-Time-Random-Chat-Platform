# Strangers Meet

See the [Anonymous Wall guide](WALL.md) for guest identities, feed and chat behavior, migrations, testing and preview setup.

An English-first, text-only stranger chat for adults. No account required. The web app uses Next.js App Router, Tailwind, Motion, Lucide and Zustand. Express and Socket.IO run in a single persistent Node process. Prisma uses PostgreSQL. There are no bots or simulated people.

## Quick start on Windows

Use Node 24 with npm, Git and Docker Desktop, or substitute a Supabase database as described in [Deployment](DEPLOYMENT.md). From this folder in PowerShell run

```powershell
npm.cmd install
node scripts/configure.mjs
docker compose up -d
npm.cmd run db:generate
npm.cmd run db:migrate
npm.cmd run dev
```

The configuration helper creates two ignored .env files with fresh secrets. It refuses to overwrite existing files. If you already have them, check the database addresses and skip configuration. Wait for PostgreSQL to be ready before migrating. The local Compose password is only for loopback development. For an existing hosted database use db:deploy instead of db:migrate. Never approve a migration reset against valuable data.

Open [localhost:3000](http://localhost:3000) and a separate private window. Accept both checkboxes in each. The [health check](http://localhost:4000/health) queries PostgreSQL. Use exactly localhost in the browser to satisfy origin checks.

### Optional administrator

With the intended database configured, use a unique 14–128 character password from a password manager. Run in a private PowerShell window

```powershell
$env:ADMIN_EMAIL = Read-Host 'Administrator email'
$credential = Get-Credential -UserName $env:ADMIN_EMAIL -Message 'New administrator password'
$env:ADMIN_PASSWORD = $credential.GetNetworkCredential().Password
try { npm.cmd run admin:create } finally {
  Remove-Item Env:ADMIN_PASSWORD, Env:ADMIN_EMAIL
  $credential = $null
}
```

Sign in at /admin. Sessions last one hour. Review, dismiss or resolve reports and temporarily ban the reported session. Admins cannot inspect ordinary conversations.

## Repository map

| Directory | Contents |
| --- | --- |
| apps/web/app | Landing, /chat, policy routes, admin UI and same-origin proxy |
| apps/web/components | Original SVG, consent, search controls and chat |
| apps/web/lib | Brand copy, translations, socket lifecycle and state |
| apps/server/src | Express, admin API, safety, session handlers, matching and retention |
| apps/server/prisma | Schema and versioned SQL |
| packages/shared | Event contracts, interests, report categories and Zod schemas |
| apps/server/tests and browser | Node integration tests and Playwright |
| scripts | Local environment generator |

Use npm run build followed by npm start for a local production preview. npm run lint, npm run typecheck, npm test and npm run test:browser are covered in [Testing](TESTING.md). See [Security](SECURITY.md) before serving real users.

## Environment reference

Use the examples in each app. Never place server secrets in NEXT_PUBLIC variables.

| Variable | Purpose |
| --- | --- |
| NEXT_PUBLIC_APP_NAME | English wordmark. Other brand copy live in apps/web/lib/copy.ts |
| NEXT_PUBLIC_API_URL | Public REST base address for integrations. Live web counts use sockets |
| NEXT_PUBLIC_SOCKET_URL | Origin of the Socket.IO service |
| NEXT_PUBLIC_CONTACT_EMAIL | Public support mailbox. Required before launch |
| ADMIN_API_URL | Next server's backend origin |
| ADMIN_PROXY_SECRET | Same random server-only key on Next and Express |
| NODE_ENV, PORT | Backend mode and HTTP port. Render supplies PORT |
| CLIENT_URL | One exact browser origin without a trailing slash |
| DATABASE_URL, DIRECT_URL | Runtime and migration Postgres connections |
| SESSION_SECRET, ADMIN_SESSION_SECRET | Separate keys for hashing visitor and admin tokens |
| ADMIN_EMAIL, ADMIN_PASSWORD | Bootstrap only. Remove after use |
| REPORT_RETENTION_DAYS | Report and evidence lifetime, default 7 |
| SESSION_HOURS | Visitor lifetime, default 24 |
| RECONNECT_GRACE_SECONDS | Active chat network recovery in seconds, default and maximum 15 |
| MATCH_FALLBACK_SECONDS | Interest preference window, default 15 |
| MESSAGES_PER_MINUTE, MATCHES_PER_MINUTE | Per session, defaults 40 and 10 |
| REPORTS_PER_HOUR | Per session, default 5 |
| LOGIN_ATTEMPTS | Failed admin logins per ten minutes per upstream address, default 10 |
| TRUST_PROXY_HOPS | Trusted reverse proxy count. Zero locally, check production topology |

Each secret must have at least 32 characters. For one fresh value run `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Generate each independently.

## Before launch

Finalize the operator identity, contact, effective date, retention values and policy text. Staff moderation and verify local requirements. Next improvements include stronger abuse detection with native Bangla reviewers, administrator MFA, load testing, accessibility testing on physical devices and a shared room coordinator before scaling out.

## Meet Again and memories

Use Leave to finish and preview the memory. Both participants can independently choose Meet Again within 120 seconds. A new private room starts only with both approvals. Next still skips directly to matchmaking. It declines the old offer, as do Find Someone New and Back home. Reports and blocks disable mutual reconnection. A 15-second grace period allows a brief network interruption to restore an active room before the two-minute offer starts. Use the same browser tab to resume.

Click the heart on a received message to add or remove your reaction. The last 50 messages support changes. The card counts active hearts across the entire conversation and unique recipient acknowledgements received by the server before the room closes. An acknowledgement confirms browser receipt, not reading. Existing daily analytics continue to count accepted sends.

The browser draws a full-size PNG from the server summary and date in Asia/Dhaka. Choose square (1080 × 1080) or story (1080 × 1920). Share uses the OS file picker where supported and downloads the image otherwise. The site never uploads the image. Closing the tab can lose the preview.

Deploy the server and web app from the same revision, backend first, and refresh older open pages. No new database migration, dependency or service is required. For the standard grace period, leave RECONNECT_GRACE_SECONDS unset or set it to 15. Deploying the server ends in-memory sessions.
