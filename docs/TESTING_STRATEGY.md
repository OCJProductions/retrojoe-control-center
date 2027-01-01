# Testing strategy

Assignment 001 is documentation-only. The following tests are proposed for the approved implementation. No destructive testing is allowed on production or any live server carrying real messages.

## Environments

| Environment | Allowed use | Write controls |
| --- | --- | --- |
| Unit and integration | Deterministic fixtures, a mock Discord REST service, temporary SQLite, controllable clocks and rate-limit buckets | Egress blocked or mocked. Verify no delete call is made from a preview path. |
| Local browser end-to-end | Synthetic guild/category/channel data, media fixtures, keyboard/mouse workflows, auth and SSE | Mock adapter records dispatches. No real credential is configured. |
| Disposable Discord validation | Owner-authorized dedicated bot, guild, channels and seeded disposable messages. Begin read-only. | Separately authorize synthetic deletes once allowlist and dry run are verified. Runtime checks bind the sandbox bot/guild/channel identities and default writes off. |
| JoeBot2 validation after deployment approval | Confirm private reachability, status, read-only auth and impact on existing services | Live delete gate remains disabled throughout verification. Production deletes require distinct operational approval. |

## Requirements verification

| Requirement | Key scenarios |
| --- | --- |
| R1–R2 catalog and browsing | Missing history permission vs genuine empty channel, deleted/renamed channel, nested category display, pagination boundaries and overlapping pages, duplicate/stalled cursor, ID > 2^53, unsupported channel, forum and archived thread discovery, expired image links and unavailable embeds. |
| R3 filters | Mixed author kinds and webhook precedence, author ID vs display name, absent bot intent vs genuine empty content, combined MIME/extension/unknown and message-type predicates, UTC and DST boundaries, literal substring semantics, edit and delete during backfill. |
| R4–R5 selection | Pointer and keyboard, Ctrl/Meta toggle, Shift across pages in both directions, incomplete range coverage, browser row recycling, query/order reset and ID stability. Loaded/matching/entire counts stay distinct on filter, sort and page changes. New messages after cutoff stay outside all prior scopes. |
| R6–R7 preview and pin safety | Plan/confirm counts, replayed and expired previews, altered IDs, wrong channel, changed policies, pins added post-preview, multiple pages of pins, permission lost before dispatch, history gaps and preview render with no delete calls. Document the unavoidable pin race. |
| R8 age and routing | Singletons, 2 and 100 recent IDs, 101 split, duplicates, messages near/exactly/over 14 days and aging while queued, known ineligible message types, mixed pre-absent IDs, bulk acknowledgement without per-ID status, old-message route and cap. |
| R9 operations | Shared/global `429` with retry timing, search `202` vs empty results, short search pages/offset cap, lost response after remote success, durable attempt journal, `401`, `403`, unknown message vs unknown channel, `5xx`, worker crash before/after dispatch, duplicate confirmation, cancellation at queue/wait/in-flight boundaries, event replay and stale-cursor fallback. |
| R10 audit | Correlate owner action, preview and job; verify counts and redaction. Assert request headers, token-shaped data, content, signed URLs and session values never enter logs or audit. |
| R11 security | Unauthenticated/expired/revoked session access including SSE, swapped origin/CSRF, login throttling, setup/recovery and reauth, allowlist/ID mismatch, untrusted forwarding, script and external media rendering, browser response/cookie/headers, cache exposure after permission loss. |
| R12 boundaries | A second stub module uses its own routes/jobs and permissions. Verify Discord requests share the approved adapter and job quotas. |

## Execution details

- Unit-test planner and worker state transitions with a fake clock. Assert operation sequences and exact ID sets, including zero writes before explicit authorization and zero writes after cancellation except requests already in flight.
- Integration-test transactions with a temporary database, concurrent requests, migrations from a prior schema, disk/DB failures, crash windows and restore-disabled job reconciliation. Verify event IDs advance with transaction commits.
- Use a synthetic large channel for load or replay tests. Report requests per scanned message, browse/first-result latency, queue wait, memory, disk usage, filter time and cancellation latency. Benchmark fast browse with a background scan, exact substring queries and optional FTS against the same ground truth. Agree release thresholds and an API budget using owner-estimated channel size and host capacity.
- Browser-test keyboard order, visible focus, state announcements, sensible narrow-screen layout, reconnect and per-scope review. Verify CDN requests exclude owner session and unrelated remote embed loads.
- In the sandbox, verify bot discovery, `MESSAGE_CONTENT` behavior, Discord search status and pin pagination under the actual permissions. Use fixture clocks for the two-week boundary. For an end-to-end older-message test, use a disposable message known to be older than two weeks. A fixture clock cannot alter Discord's actual eligibility. Test archived thread operations only after explicit scope approval, and test permission revocation with synthetic data.
- Release evidence should include synthetic fixtures and redacted logs, no real message exports. Verify canary read-only and rollback using the [deployment plan](DEPLOYMENT_PLAN.md).
