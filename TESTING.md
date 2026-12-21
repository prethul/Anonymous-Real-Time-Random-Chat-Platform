# Verifying Strangers Meet

Use a disposable **local** PostgreSQL database configured in apps/server/.env. The tests create sessions, aggregate counts, bans and reports and run real expiry sweeps. The browser test creates a temporary admin. Do not use a tunnel to a shared or production database. Keep ports 3000 and 4000 free and stop any running app first. Leave the database running.

With the example environment configured and PostgreSQL ready, run from the repository root in PowerShell

```powershell
npm.cmd install
npm.cmd run db:generate
npm.cmd run db:deploy
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run test:browser
```

Node's test runner and tsx exercise real Socket.IO clients against an ephemeral HTTP port. The suite shortens grace and interest fallback to one second. It verifies consent, session creation, duplicate joins, cancellation and disconnect removal, interest preference, random fallback, simultaneous joins, room isolation with four clients, stale and unauthorized sends, message length, acknowledgements, duplicate delivery prevention, typing, Next, resume and expiry, blocking, rate limits, safety filters, admin authorization, bans, resolution, logout and report evidence deletion.

Playwright starts both production builds and uses installed Google Chrome by default. With Microsoft Edge, set `$env:BROWSER_CHANNEL='msedge'`. The web app uses the URLs embedded when built. Use localhost as in the examples. Run the build again after changes. Browser checks cover language, theme, consent, cancellation, live chat in separate contexts, typing, refresh, submission, admin review, logout and blocking. It checks document width at 360, 390, 768, 1024 and 1440 pixels and captures screenshots under test-results. These are desktop Chrome viewport checks. Verify mobile keyboards on physical devices separately.

## Manual acceptance

1. Start the app. Open http://localhost:3000 in a normal window and a separate incognito window. Compare counts with /api/stats. Session counts include connected visitors on public pages. A duplicated tab must never displace the existing connection.
2. Change theme and language. Reload to verify preferences. Check Bangla font rendering and navigation by keyboard, including Escape in the consent dialog. Test reduced motion.
3. In the first window try to join without both confirmations. Select three interests. Check that a fourth is disabled. Join and cancel. The admin waiting count should return to zero after refresh.
4. Join with different interests and wait at least 15 seconds for both windows to become eligible. Check the fallback text and connection. Type English, Banglish and বাংলা, compose with an IME, insert an emoji, use Shift+Enter and send. Verify plain text display, timestamps, typing and the server acknowledgement. Try a phone number and edit the rejected message.
5. Open two more independent browser contexts. Pair them. Send unique text in each pair. Neither pair should see the other's messages or typing. Use Next in two different rooms. Verify that prior messages and drafts are cleared. Leave the chat.
6. Refresh one active participant within 15 seconds. Verify that the conversation resumes. Close a tab and wait beyond the grace period plus transport detection time. The other side should see an ended conversation.
7. Block one partner and search again. These two sessions must remain unmatched even after the two-minute recent-match cooldown. Use new contexts for a new test. Submit a report with harmless test messages. Verify the evidence notice and that both participants leave the room.
8. Visit /admin/dashboard without a login. Confirm that protected requests fail. Sign in using a locally bootstrapped account. Open the report, verify at most ten messages, temporarily ban and unban the still-connected reported session, then resolve or dismiss the report. Verify logout denies further access. There should be no live transcript viewer.
9. Test on real phones with a software keyboard open, rotated screens, slow network, offline mode and an interrupted request. Check safe-area padding, focus, scroll position and retry behaviour.
10. Repeat on a staging deployment with approved disposable data. Validate TLS, cross-origin allowlists, secure cookies, connection pooling and the actual proxy hop count. No cloud environment is needed for the local suite.

## Meet Again and PNG checks

Test with two contexts and use Leave after sending a message and adding a heart. Compare both cards, download each format, then choose Meet Again on one side and refresh that tab. The countdown and wait must continue. Accept on the other side and verify an empty chat. Repeat with cancellation, a new search and a 120-second wait. Verify no offer after reporting or blocking. Disconnect a participant longer than 15 seconds and reconnect in the original tab within the following two minutes.

The browser suite compares preview bytes with both PNG downloads and exercises an emulated Web Share API and unsupported-browser fallback. Check native Android and iOS sharing on real HTTPS devices separately, including cancellation. Integration tests shorten network grace and advance the in-memory offer deadline for expiry checks.
