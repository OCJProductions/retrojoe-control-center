# Assignment 001 research report

Research date is 2027-01-01. Public documentation and source review, plus read-only local host inspection, support the recommendation. No Stoner Joe API calls, Developer Portal inspection, SparkHost account inspection, dependency installation or live Discord tests were performed.

## Recommendation for approval

Build an owner-only, same-origin modular web application with a single durable worker. Use Node.js LTS and strict TypeScript, the discord.js REST client, a small schema-validated HTTP server, React/Vite, SQLite and REST plus server-sent events. Use the existing Stoner Joe bot identity. Start in REST-only mode and add Gateway integration only if real-time invalidation is needed and the existing runtime can support it safely.

Start with live paginated browsing and targeted complete-history scans for previews. Add Discord's documented search as an optional interactive accelerator after verifying access and behavior in the sandbox. Defer persistent message content indexing until policy, storage and query measurements justify it. The [architecture](ARCHITECTURE.md) specifies scope, state and safeguards.

## Findings

| Finding | Consequence |
| --- | --- |
| Discord supports bot-authenticated channel history and documents guild search restricted by the message-content privileged intent. | Search can reduce exploratory API work. Indexing delays, limited offsets, inconsistent totals and semantic differences make a search response insufficient evidence for broad deletion. Verify coverage by channel and cutoff. [Message resource](https://docs.discord.com/developers/resources/message) |
| History pages reach 100 records and expose descending cursors. Content, embeds and attachments may be empty when the intent is unavailable. | Cursor-based loads and bounded history scans work without account automation. Verify intent and effective channel permissions before advertising full functionality. [Message API](https://docs.discord.com/developers/resources/message#get-channel-messages), [privileged intents](https://docs.discord.com/developers/events/gateway#privileged-intents) |
| Discord separates bulk delete from individual delete. Bulk requests contain 2–100 unique same-channel IDs under the two-week limit. Discord applies changing route and global limits. | Persist a plan, recheck age and pins, and make individual work visible. Apply one shared request budget and explicit retry outcomes. [Bulk delete](https://docs.discord.com/developers/resources/message#bulk-delete-messages), [rate limits](https://docs.discord.com/developers/topics/rate-limits) |
| PurgeBot is an active recent MIT backend reference. Classic is an MIT legacy UI reference. Current Discrub is an active recently updated source-visible successor with restrictive terms. | Use PurgeBot's operational concepts and Classic's distinction between search and filtering loaded rows. Implement independent UI, semantics, authentication and job durability. [Reference project evidence](REFERENCE_PROJECTS.md) |
| The local shell matches JoeBot2 and the given address. Windows, Node and Docker CLI were observed. Runtime inventory access was partial. | Consider an isolated Windows process or an isolated container once the owner verifies available services, supported runtime, service ownership, networking and credential custody. [Host evidence](DEPLOYMENT_PLAN.md#verified-local-observations) |

## Stack evaluation

| Layer | Recommended candidate | Alternatives and decision criteria |
| --- | --- | --- |
| Runtime/language | A supported Node.js LTS with strict TypeScript for shared DTOs and ecosystem compatibility. Node 24 and 26 are candidates. Pin a supported patch after verifying the chosen dependency engines and target packaging. | Python/FastAPI is viable for an established Python service or team. Go provides simple binary deployment and strong concurrency but adds a language boundary and more Discord and UI contract work. Neither has a demonstrated advantage on JoeBot2. [Node release status](https://nodejs.org/en/about/previous-releases) |
| Discord | `@discordjs/rest` plus official route types and a small adapter first. Add `discord.js` client integration only for approved Gateway needs. | Direct HTTP avoids SDK coupling but would require implementing and validating Discord bucket coordination and retry behavior. An isolated bot process gateway is viable if already available. Verify SDK support for guild search and pins, using documented routes through the same REST client when typed helpers lag. [discord.js REST](https://discord.js.org/docs/packages/rest/main) |
| HTTP | Fastify for compiled schemas and a small plugin/module boundary. | Express is familiar and viable with explicit validation and serialization. Choose it if the host/team already has a vetted baseline. Keeping app contracts framework-neutral preserves either option. [Fastify validation and serialization](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/) |
| Dashboard | React and Vite for complex selection state, composable rows and a same-origin static release. | Vue and Svelte can support the same UI. A server-rendered/HTMX approach reduces client tooling but still needs substantial client behavior for cross-page selection and interactive list rows. A full SSR framework adds deployment complexity without a demonstrated private-dashboard benefit. [Vite guide](https://vite.dev/guide/) |
| Persistence | SQLite on local disk for one owner, one worker and transactional job state. Evaluate `node:sqlite` versus a maintained SQLite binding after checking FTS support, WAL patch status, blocking behavior and Windows/container builds. | PostgreSQL is appropriate if multi-host or concurrent writes become important. An external queue or Redis adds operations and backup work before requirements establish a need. [SQLite WAL](https://www.sqlite.org/wal.html), [SQLite FTS5](https://www.sqlite.org/fts5.html), [Node SQLite API](https://nodejs.org/api/sqlite.html) |
| Progress | REST for state/commands, SSE for unidirectional progress, polling fallback, durable event cursors. | Polling alone is the lowest infrastructure risk but adds requests and latency. WebSockets fit bidirectional real-time features if future modules need them. [SSE reference](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events) |

Before adopting dependencies, resolve the versions in an approved build, review licenses/transitives and verify platform compatibility. Missing package-level security or compatibility evidence in this assignment is tracked as future build work.

## History options and limits

| Approach | API and storage impact | Fit |
| --- | --- | --- |
| Fetch visible pages and filter locally | One page request per cursor step, very little persistent content | Default interactive view. Covers loaded rows. |
| Official guild search | Useful filters and narrower calls, subject to index freshness, output cap and Discord search semantics | Result discovery and explicit review. Completeness requires extra evidence. |
| On-demand complete interval scan | Approximately one list request per 100 accessible messages plus boundary and verification requests | Default for exact broad previews. Stop at date boundary, use persisted cursor and coalesce duplicate work. Store minimal temporary state. |
| Selective maintained index | Initial backfill, local search, small incremental reads for new traffic, ongoing reconciliation for edits/deletes and policy changes | Evaluate for repeated large searches per authorized channel. Compare disk/CPU/latency, storage obligations, privacy and stale-result risks. |

API data collection is limited to the stated administration feature and authorized channel scope. Discord's terms impose privacy, retention and deletion obligations, and its policy prohibits data mining or scraping. Do not operate an indiscriminate archival crawler. Assess intended use and retention with the owner before persistent indexing. [Discord Developer Terms](https://support-dev.discord.com/hc/en-us/articles/8562894815383-Discord-Developer-Terms-of-Service), [Discord Developer Policy](https://support-dev.discord.com/hc/en-us/articles/8563934450327-Discord-Developer-Policy)

Technical limits include permissions on private/archived channels, unavailable content, expired media links, rate-dependent runtime for old deletions, approximate Discord search counts, bulk responses without individual status, and a race between last pin check and a delete. Guild discovery and deletion permission must be verified under the owner's actual authorization. [Discord API matrix](DISCORD_API_MATRIX.md), [owner decisions](HANDOFF.md#owner-decisions)
