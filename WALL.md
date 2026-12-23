# Anonymous Wall

Open `/wall` from the home card or navigation. The existing chat button still opens consent and interest selection. The Wall uses the same Socket.IO connection as random chat. It never queues a guest or puts Wall messages into the matcher's history or memory cards.

## Run locally

Use Node 24 and npm from the repository root. **Check both database hosts first.** A pre-existing .env may point to a hosted database. Use separate disposable PostgreSQL for tests. The server starts background cleanup at startup.

1. Run `npm ci --include=dev`. On a fresh checkout, run `node scripts/configure.mjs` and `docker compose up -d`. With existing environment files keep them private and supply local overrides to the process. See [README](README.md) for administrator creation.
2. Set the variables below. Verify both database URLs target the same local database.
3. Run `npm run db:generate`, then `npm run db:deploy`. Inspect the datasource printed by Prisma. Never reset a shared database.
4. Run `npm run dev`. Open http://localhost:3000/wall in two independent browser profiles. Tabs on one origin normally share the Wall identity. To review reports, sign into `/admin` and choose **Anonymous Wall · Review**.
5. Stop dev servers before running `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `npm run test:browser`. Install Chrome for the existing Playwright configuration. Export a disposable loopback DATABASE_URL and DIRECT_URL in the test shell. Tests create fixtures including administrators and reports. Run the server in development or test mode locally, with CLIENT_URL set to http://localhost:3000. Use separate production settings for hosting.

## Configuration

| Scope | Variable | Value |
|---|---|---|
| Server | DATABASE_URL, DIRECT_URL | PostgreSQL runtime and migration connections |
| Server | CLIENT_URL | Exact web origin, no trailing slash |
| Server | PORT, TRUST_PROXY_HOPS | Normally 4000 locally and zero trusted proxies. Match the real proxy chain in hosting |
| Server | SESSION_SECRET | Stable high-entropy secret. Rotating it disconnects existing Wall identities from their content |
| Server | ADMIN_SESSION_SECRET | Independent high-entropy secret |
| Server and server-side Next.js | ADMIN_PROXY_SECRET | Same on both, distinct from the other two secrets. Use at least 32 characters per secret |
| Server | WALL_POST_LIMIT, WALL_COMMENT_LIMIT | Optional defaults 2000 and 500 Unicode code points. Maximums 2000 and 1000 within the socket packet budget |
| Server | REPORT_RETENTION_DAYS | Evidence lifetime, seven days by default |
| Web | NEXT_PUBLIC_SOCKET_URL, NEXT_PUBLIC_API_URL | Public backend origin, http://localhost:4000 locally |
| Server-side Next.js | ADMIN_API_URL | Backend origin used by the existing admin proxy |
| One-time bootstrap | ADMIN_EMAIL, ADMIN_PASSWORD | Only for `npm run admin:create` when a moderator is needed |

Keep the existing settings in both .env.example files for all other features. No new provider, privileged browser key or paid service is required.

## Database and behavior

[Migration SQL](apps/server/prisma/migrations/20261223000000_wall/migration.sql) follows the existing init migration. It creates ten tables, indexes, constraints and ten category rows. It enables RLS and revokes public and Supabase client role access. The trusted Prisma connection needs table owner access or equivalent grants and policies. There are no direct browser queries. The migration does not change existing chat tables.

| Models | Purpose |
|---|---|
| WallUser, WallBlock | Guest credential hash, public alias and avatar, preferences, activity, suspension and directional blocks applied both ways |
| WallCategory, WallEntry | Posts have a category. Comments refer to a root post. A reply also references one top-level comment in that thread |
| WallReaction | One reaction per guest and entry, enforced by a composite key |
| WallReport, WallAction | Evidence and report status, audited admin actions. User deletion clears the body and fingerprint. Only moderator removals can be restored |
| WallNotice | Private notification list and unread state |
| WallRoom, WallMessage | A unique open pair, pending consent, expiry, room membership and private text |

The server issues a 256-bit random bearer token on first use. Only its HMAC is stored in the database. The origin's local storage holds the token across visits. Never log socket payloads or share browser storage. Scripts executing on the origin can read the token. Clearing storage, changing origins or losing the secret may permanently lose editing access. Nicknames can repeat and are never ownership credentials.

The socket accepts validated Wall commands after random guest session initialization. Wall identity is checked again for each operation. Only public entry IDs, scoped room and notice references, public display data and viewer-specific flags are returned in user-facing results. The shared socket carries invalidation events. The client re-reads authorized data, coalesces feed refreshes and unregisters listeners on exit. The feed and comments use 12-item cursor pages. Latest uses creation time and ID. Trending is equivalent to ranking by (1 + reactions + twice the comment count) multiplied by exponential decay with a 24-hour time constant. Live changes can move items between pages.

Requests expire after 24 hours. Acceptance starts a fresh 24-hour chat. One sender may request five times per hour, with a one-hour cooldown per recipient. Ending, reporting a chat or blocking closes it. The minute sweep clears closed-room messages, expires invitations, removes notifications older than 30 days and scrubs expired evidence. Chat reports retain up to ten recent messages. Identity records, public content, blocks, room metadata, reports and audit logs persist. Chats are server-readable. No end-to-end encryption is implied.

## Preview and rollback

1. Follow [Deployment](DEPLOYMENT.md) for the existing persistent Node service and Vercel web app. Use an isolated preview database, a stable preview hostname, separate secrets and a matching preview backend. Back up any data you intend to keep. Apply migrations with `npm run db:deploy` to the preview database only.
2. Generate Prisma and build the server with `npm run db:generate` and `npm run build -w server`. Start one instance with `npm start -w server`. Verify its HTTPS /health route and WebSocket support. Set CLIENT_URL to the exact preview origin. A different generated URL requires updating this setting.
3. Keep the existing Vercel project root and workspace settings. Scope web variables to Preview. Build with `npm run build -w web` from the repository root or `npm run build` from apps/web. The Vercel app serves the UI and admin proxy. Persistent sockets connect to the Node backend.
4. Verify two separate browser profiles, Bangla text, anonymous recovery on reload, reporting and moderator access, consent and room closure, mobile themes and random matchmaking. Check that the database client roles cannot access Wall tables. Review community rules, privacy text, moderation staffing and retention before public launch. Obtain approval before production changes.
5. To roll back, restore both applications to the previous compatible revision, web first. Preserve the database, migration records and secrets. The previous code ignores Wall tables. If the previous server stays online, Wall retention jobs stop, so arrange continued cleanup. Do not reset Prisma or drop tables. Use a reviewed forward migration for corrections.

## Operating limits

- This follows the existing single-process architecture. Throttles, socket subscriptions, random matches and admin sessions are process-local. Scaling out requires shared state, a socket adapter and consistent rate limits.
- Pattern filtering, duplicate checks and creation quotas are partial abuse controls. No external CAPTCHA or AI moderation service is configured. A fresh browser can obtain another identity. Review reports manually and add a challenge if abuse warrants it.
- The inbox shows the latest 40 notices and up to 100 open invitations and rooms. Mark all read includes older notices. Chats show the latest 60 messages. Live updates require the Wall to be open.
- Trending computes engagement on demand. Benchmark against expected volume before scaling. Consider materialized counters if the query or live refresh fanout becomes costly.
- The Wall controls are English-first. Bangla and English content use the existing fonts. Browser checks cover desktop Chrome with simulated viewports, not physical devices, load testing or a hosted preview.

## File inventory

New files

- `apps/server/prisma/migrations/20261223000000_wall/migration.sql`
- `apps/server/src/wall.ts`, `wall-rules.ts`, `wall-social.ts`, `wall-admin.ts`
- `apps/server/tests/wall.test.ts` and `browser/wall.spec.ts`
- `apps/web/app/wall/page.tsx`, `client.ts`, `inbox.tsx`, `wall.css`
- `apps/web/app/admin/dashboard/wall-review.tsx` and `WALL.md`

Updated files

- `apps/server/.env.example`, `apps/server/prisma/schema.prisma`
- `apps/server/src/admin.ts`, `app.ts`, `config.ts`, `sockets.ts`
- `apps/web/app/admin/dashboard/page.tsx`, `apps/web/app/api/admin/[...path]/route.ts`, `apps/web/app/globals.css`
- `apps/web/components/home.tsx`, `shell.tsx`, `apps/web/lib/copy.ts`, `store.ts`
- `packages/shared/index.ts`, `README.md` and `DEPLOYMENT.md`
