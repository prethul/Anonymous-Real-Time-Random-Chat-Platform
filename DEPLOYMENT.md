# Deploying Strangers Meet

This is a guide for the operator. No provider account or external deployment is created by the repository. Review pricing, limits, availability and the [security checklist](SECURITY.md) first. Choose nearby regions where possible.

## 1. Prepare a GitHub repository

1. Install Node 24 and dependencies from the repository root. Complete the local checks in [Testing](TESTING.md).
2. Inspect `git status --short` and `git remote -v`. Use an operator-controlled private repository. Review the exact changes before committing. Include the root lockfile, apps, shared workspace, migrations and deployment files. Exclude .env files, .local, generated files, traces, passwords and database exports.
3. Push the reviewed branch when ready. Connect the same branch to both hosting projects. Use separate secrets, origins and databases for staging and production. Avoid exposing production secrets to untrusted previews.

## 2. Create a Supabase PostgreSQL database

1. Create a Supabase project. Choose a region and store its database password securely. Under Connect, select a Postgres connection string. URL-encode special password characters. These URLs are server secrets, distinct from frontend API keys.
2. Use an isolated database/project for Strangers Meet. Disable the Data API if unused or exclude the application schema from exposed schemas. The migration enables RLS and revokes table privileges from PUBLIC, anon and authenticated. Verify the Data API cannot read the original tables or the ten [Anonymous Wall tables](WALL.md). Never publish a service-role key. See [Supabase Data API controls](https://supabase.com/docs/guides/api/securing-your-api).
3. For the persistent backend, use a direct connection on port 5432 with IPv6 connectivity, or the shared **session** pooler on 5432 for IPv4. Copy the exact hostname, port, username and database shown for your project. A pooler username includes the project reference. Use TLS. Example shapes from the [connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres) and [Prisma guide](https://supabase.com/docs/guides/database/prisma) follow.

```dotenv
DATABASE_URL=postgresql://USER.PROJECT:ENCODED_PASSWORD@POOLER_HOST:5432/postgres?sslmode=require&connection_limit=5
DIRECT_URL=postgresql://USER:ENCODED_PASSWORD@db.PROJECT.supabase.co:5432/postgres?sslmode=require
```

4. DIRECT_URL is the migration connection. When the operator machine lacks IPv6, use the session pooler URL on 5432 here too. Avoid transaction pooling for migrations. Use a dedicated migration owner and restrict runtime access to required tables. With separate roles grant the runtime role the required schema usage, CRUD privileges and matching RLS policies. The migration installs no client policies. Initially the migration owner can run both functions, with the tradeoff of elevated backend access. Check the database connection limit and certificate requirements for your project.
5. To use Supabase for local development without Docker, configure the server .env with both hosted URLs and local CLIENT_URL. Run db:generate and db:deploy. Keep automated tests on a disposable local instance.

## 3. Migrate and bootstrap from a trusted workstation

Back up any existing database. Review the checked-in SQL. Make sure the two URLs target the intended project. Use the local environment generator on a fresh checkout and edit apps/server/.env privately, or supply process variables from a secure secret manager. Set CLIENT_URL and all three independent secrets as described in [README](README.md). Avoid writing passwords into command history.

```powershell
npm.cmd ci --include=dev
npm.cmd run db:generate
npm.cmd run db:deploy
```

Use the administrator creation sequence in README once against that database. Check the email and database before submitting. Clear all temporary variables and restore development connections afterwards. Do not run migrate dev, automated tests or database resets on production. Apply future backward-compatible migrations before rolling out the matching server release. On failure inspect the database and migration state before retrying.

## 4. Deploy one Render web service

1. Choose the final Vercel production hostname or custom domain first. If necessary update CLIENT_URL after Vercel assigns the domain.
2. Create a Blueprint from render.yaml, or configure a Node Web Service manually at the repository root. Review the [Blueprint specification](https://render.com/docs/blueprint-spec). The example requests the free plan in Singapore. Confirm availability and costs before proceeding. Keep one instance and disable autoscaling.
3. Build with `npm ci --include=dev && npm run db:generate && npm run build -w server`. Start with `npm start -w server`. Set health check to /health. Render assigns PORT. The server listens on 0.0.0.0 and serves HTTP and Socket.IO together.
4. Set NODE_ENV to production and NODE_VERSION to 24. Supply DATABASE_URL, DIRECT_URL, CLIENT_URL and ADMIN_PROXY_SECRET. Use the exact frontend HTTPS origin without a slash. The Blueprint generates SESSION_SECRET and ADMIN_SESSION_SECRET. For manual setup generate each separately. Keep bootstrap credentials off the service. Adjust optional limits using the [environment table](README.md). Verify TRUST_PROXY_HOPS against the actual forwarding chain and test that client-controlled headers cannot bypass limits.
5. Save the HTTPS service origin. Verify /health returns a successful JSON response and /api/stats returns an online count. Render terminates TLS. Use HTTPS in the client to negotiate secure WebSockets as described in [Render WebSockets](https://render.com/docs/websocket).

## 5. Deploy Next.js to Vercel

1. Import the same GitHub repository, select Next.js, Node 24 and **apps/web** as Root Directory. Keep access to files outside the app directory enabled so packages/shared and the root lockfile are available. See [Vercel monorepos](https://vercel.com/docs/monorepos) and [build settings](https://vercel.com/docs/builds/configure-a-build).
2. Use npm workspace detection or set Install Command to `cd ../.. && npm ci --include=dev`. Build Command from apps/web is `npm run build`. Leave Next's output defaults. The server-side admin proxy requires a dynamic Next runtime.
3. Set NEXT_PUBLIC_APP_NAME, NEXT_PUBLIC_CONTACT_EMAIL, NEXT_PUBLIC_API_URL and NEXT_PUBLIC_SOCKET_URL. Both URLs use the Render HTTPS origin, with no trailing slash or path. Set server-only ADMIN_API_URL to that same origin. Copy exactly the ADMIN_PROXY_SECRET configured on Render into a private Vercel variable. Do not put database credentials or visitor/admin session secrets here.
4. Deploy and update CLIENT_URL on Render if necessary. Redeploy the frontend when public values change. Verify the browser uses the canonical HTTPS host. The admin proxy requires matching origin and host for writes. Avoid forwarding admin cookies across domains.

## 6. Verify operations

Run the manual two-browser and admin checks in [Testing](TESTING.md). Confirm HTTPS, WebSocket upgrade, content privacy, rejection of unapproved origins, cleanup and logout. Check that logs omit request bodies, tokens and query credentials. Establish a monitoring, backup and restore procedure, rotate secrets and control access to both platforms. A rollback to a compatible commit can restore code. Review the schema separately before any database rollback.

Sleeping hosts may delay startup or suspend cleanup. [Render free service limits](https://render.com/docs/free) currently describe sleep after 15 minutes without inbound traffic. Database and frontend plans have independent quotas. Pricing and availability can change. Process restarts, deployments or outages end conversations and admin sessions. Sticky routing alone cannot coordinate multiple queues. Move presence, matching, session state, limits and inter-instance message delivery to coordinated storage before adding instances.
