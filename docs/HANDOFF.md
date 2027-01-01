# Local acceptance handoff

Assignment 002 delivers version `0.1.0` on the owner-approved stack. David / OLDCOOT is the owner and approval authority. Joe (ChatGPT) is the architect. Silas (Codex) is the development agent.

## What is ready

- [Local startup and sign-in](../README.md#start-on-windows) at `http://127.0.0.1:4317`.
- Fixture-backed browsing, filtering, persistent selection across loaded pages, deletion previews, live simulated progress, cancellation, final counts, administrative activity and display settings.
- [Architecture and Discord boundary](ARCHITECTURE.md), [API matrix](DISCORD_API_MATRIX.md) and [deployment gates](DEPLOYMENT_PLAN.md).

Fixture deletions persist locally. Views expire after 20 minutes, previews after five, and the fixture catalog does not reflect Discord. Only the fixture image files are openable attachments. SQLite is provided by Node.js, which emits an experimental-feature warning on the tested Node 22.17 host. Tests use an independent data directory.

Assignment 001 verified JoeBot2's hostname and baseline tooling. Active Stoner Joe hosting, SparkHost status, port/service inventory, credentials, permissions and privileged-intent status remain open. No bot credentials were accessed and no connections to Discord, deployments or live deletions occurred.

## Owner decisions

| ID | Needed by | Decision or information | Proposed starting point |
| --- | --- | --- | --- |
| D1 | Approved for Assignment 002 | Node.js/TypeScript, Fastify, React/Vite, SQLite, REST and SSE. | Local fixture application delivered. Live Discord client adoption remains subject to integration review. |
| D2 | Before identity integration | Confirm preferred owner authentication, fallback/recovery owner and access from LAN or VPN. | Private HTTPS and owner identity provider with MFA if available. Owner-local auth as a fallback. |
| D3 | Before sandbox integration | Confirm bot IDs, production hosting and secret custody, including current SparkHost involvement and other consumers. Provide approved disposable guild/bot/channel identities. | Use a separate disposable bot and guild during validation. Use existing Stoner Joe via REST-only under a coordinated request budget in production. |
| D4 | Before live reads | Approve target guilds/channel types and verify Discord effective permissions and `MESSAGE_CONTENT`. Confirm whether private/archived threads, forum/media posts or age-restricted channels are required. | Start with explicitly authorized text and announcement channels. Validate thread support in a sandbox. |
| D5 | Before Discord content persistence | Choose data processing and retention policy, data deletion contact, approved scope and backup retention. Share rough sizes/message counts to tune scan budgets. | Targeted bounded scans and ephemeral preview content. Defer any persistent content index pending separate approval. |
| D6 | Before sandbox/live write enablement | Approve pin policy, broad confirmations, old-message and job caps, reconciliation and operation windows. | Protect pins without override in the initial release. Require fresh owner authentication plus typed confirmation for entire-channel or high-impact jobs. |
| D7 | Before production deployment | Confirm Docker/service management, ports, proxy/TLS, resource limits, backups and operational change owner. Authorize any required configuration changes and the read-only pilot. | Keep a dedicated service on JoeBot2; choose Windows or container deployment after the host inventory. Leave deletes disabled in the pilot. |
| D8 | Before public release or reuse | Decide whether this repository will be shared and under what license. | Keep the project private and original. Assignment 001 includes no third-party project code and makes no project license decision. |

## Next assignment

Accept the local application, then authorize a read-only sandbox pilot using a separate disposable bot and guild. Verify bot identity, history visibility, content intent, threads and rate-limit behavior using the official API. Resolve hosting, token custody and shared-runtime dependencies separately before considering an existing-bot connection. Keep all live writes disabled.
