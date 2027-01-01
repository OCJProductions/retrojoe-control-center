# Architecture approval handoff

Assignment 001 establishes version `0.0.0`. David / OLDCOOT is the owner and approval authority. Joe (ChatGPT) is the architect. Silas (Codex) is the development agent.

## What is ready

- [Project requirements](PROJECT_REQUIREMENTS.md) and [Discord API matrix](DISCORD_API_MATRIX.md)
- [Verified research](RESEARCH_REPORT.md) and [reference project evidence](REFERENCE_PROJECTS.md)
- [Proposed architecture](ARCHITECTURE.md), [security](SECURITY.md), [hosting](DEPLOYMENT_PLAN.md) and [testing](TESTING_STRATEGY.md)
- [Roadmap](ROADMAP.md) and [Assignment 002 proposal](ASSIGNMENT_002.md)

JoeBot2's local identity and baseline tooling were verified. Restricted service inventory prevents confirmation of port/runtime isolation. Active Stoner Joe hosting, SparkHost status, Discord permissions, intent and credential custody remain open. No bot credentials were read, Discord was not contacted with the bot, and no deployment or live deletion testing occurred.

## Owner decisions

| ID | Needed by | Decision or information | Proposed starting point |
| --- | --- | --- | --- |
| D1 | Before Assignment 002 | Approve architecture and major technology choices. | Node LTS/TypeScript, Fastify, React/Vite, discord.js REST client, SQLite and REST/SSE. Approve the local fixture foundation described in Assignment 002. |
| D2 | Before identity integration | Confirm preferred owner authentication, fallback/recovery owner and access from LAN or VPN. | Private HTTPS and owner identity provider with MFA if available. Owner-local auth as a fallback. |
| D3 | Before sandbox integration | Confirm bot IDs, production hosting and secret custody, including current SparkHost involvement and other consumers. Provide approved disposable guild/bot/channel identities. | Use a separate disposable bot and guild during validation. Use existing Stoner Joe via REST-only under a coordinated request budget in production. |
| D4 | Before live reads | Approve target guilds/channel types and verify Discord effective permissions and `MESSAGE_CONTENT`. Confirm whether private/archived threads, forum/media posts or age-restricted channels are required. | Start with explicitly authorized text and announcement channels. Validate thread support in a sandbox. |
| D5 | Before Discord content persistence | Choose data processing and retention policy, data deletion contact, approved scope and backup retention. Share rough sizes/message counts to tune scan budgets. | Targeted bounded scans and ephemeral preview content. Defer any persistent content index pending separate approval. |
| D6 | Before sandbox/live write enablement | Approve pin policy, broad confirmations, old-message and job caps, reconciliation and operation windows. | Protect pins without override in the initial release. Require fresh owner authentication plus typed confirmation for entire-channel or high-impact jobs. |
| D7 | Before production deployment | Confirm Docker/service management, ports, proxy/TLS, resource limits, backups and operational change owner. Authorize any required configuration changes and the read-only pilot. | Keep a dedicated service on JoeBot2; choose Windows or container deployment after the host inventory. Leave deletes disabled in the pilot. |
| D8 | Before public release or reuse | Decide whether this repository will be shared and under what license. | Keep the project private and original. Assignment 001 includes no third-party project code and makes no project license decision. |

Approval can cover D1 and the local fixture scope independently of later production decisions. Stop here until architecture approval is recorded. The verified Git commit is obtainable from `git log -1 --format=%H` on the Assignment 001 checkout.
