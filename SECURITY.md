# Security and privacy notes

## Trust boundaries

Visitors confirm age and rules before matching. This is self-attestation. There is no identity verification, fingerprinting or account recovery. Never market Strangers Meet as completely anonymous. The service processes plaintext to deliver messages, apply simple safety checks and prepare report evidence. Production requires HTTPS and WSS. There is no end-to-end encryption.

The server issues independent random 256-bit resume tokens. It stores an HMAC identifier and the browser stores the token in sessionStorage. The token is a bearer credential. No tokens belong in URLs, support screenshots or logs. An active duplicate connection cannot take over a socket. A token copied from a compromised browser can still be used after disconnect. Expiry, process restart or an extended disconnect ends the visitor session. New anonymous sessions can evade bans, blocks and limits.

The in-memory matcher binds a single socket to its visitor. The server owns membership and compares room generations before processing events. Cancellation includes the queue timestamp. Only the two participant sockets receive private content. Acknowledgement means the server accepted and forwarded the message. It does not establish that the other person read it. Deduplication covers the bounded room buffer. Messages may be lost on disconnect.

## Data lifecycle

| Data | Location and default lifetime |
| --- | --- |
| Language and theme | Browser local storage until changed or cleared |
| Resume token and search intent | Tab session storage, subject to browser restore behaviour |
| Active queue, room, block pairs, recent partner cooldown | Process memory, two-minute cooldown, blocks last for the relevant sessions |
| Chat | Last 50 server messages per active room, up to 150 displayed in client memory. Cleared on end. A disconnected room may remain for 15 seconds after detection |
| Meet Again | In-memory summary and two independent session-bound 256-bit offers for up to 120 seconds after end. Mutual acceptance creates a fresh room. Cancellation, new search, reports, blocks, bans and expiry invalidate eligibility |
| Memory images | Browser only. Cards contain aggregate statistics, Dhaka date, a quote and the site name. Downloads and copies shared outside the site remain under the recipient's control |
| Visitor hash, random ID, timestamps, consent and status | PostgreSQL for 24 hours from creation |
| Reports | PostgreSQL for 7 days. Reason, optional description, timestamps, decision, temporary session references and up to ten recent messages from both participants |
| Temporary ban | Visitor hash, reason and status until chosen expiry, up to 24 hours |
| Admin | Email, Argon2id password hash and timestamps until operator removal. Session digest held in memory with one-hour validity |
| Aggregate daily counts and duration | PostgreSQL indefinitely. Dhaka date. Best effort on database failures |
| IP-based limits | Temporary memory counters. No IP column for visitors |

Cleanup runs at startup and every minute while the service is available. Expired sessions are detached from reports. Report deletion cascades to evidence. Downtime, backups, monitoring and provider access logs can extend physical retention. Do not collect request bodies, cookies, authorization headers or Socket.IO payloads in observability tools. Users can copy messages and capture screenshots outside the service.

## Controls and limits

- Express uses Helmet, JSON limits, CORS and REST throttling. Socket.IO checks the exact browser origin on handshake, limits payloads to 8 KiB, throttles handshakes, new sessions, events, typing, messages, matches and reports. Origin checks do not authenticate custom clients. Verify trusted proxy settings before launch.
- Zod validates strict payloads. UI messages render as text. Links, suspected personal information, repeated content and a small English and Bangla abuse list can cause rejection. Determined users can bypass these checks. False positives are possible. No report alone creates a permanent ban.
- The same-origin admin proxy restricts paths and forwards a private key. Writes require a matching origin and custom header. Production uses a host-only Secure, HttpOnly, SameSite Strict cookie. Express validates the proxy key and server-side admin session for each protected operation. Session tokens are revoked on logout or server restart. Admin access is limited to submitted evidence, metadata, counts and moderation actions. Login limits can be shared by requests from the same proxy.
- Public access to application tables is revoked and RLS enabled in the migration. Keep credentials on servers. Isolate the database, restrict privileges, encrypt backups and verify access with the deployed roles. A database owner can read retained evidence.
- Never reuse example database credentials in production. Protect .env files, rotate keys after exposure and invalidate administrator sessions by restarting the server. For an incident, restrict access, preserve only necessary evidence, rotate affected secrets, investigate and follow the operator's notification obligations.

## Launch review

Complete the draft policies and support contact. Verify retention values in both languages if settings change. Arrange human moderation, underage and emergency escalation procedures, legal review for the target jurisdiction, dependency monitoring and an incident response contact. Add independent security testing, MFA and audit logging before granting broad moderator access. Check resource use under load. The in-process matcher scans waiting visitors and is intended for a small single-instance service.
