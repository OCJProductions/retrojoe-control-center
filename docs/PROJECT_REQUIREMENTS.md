# Project requirements

Status | Baseline requirements with Assignment 003 bot identity
--- | ---
Version | `0.0.0`
Primary user | David / OLDCOOT
First module | Visual message manager for Discord guild channels

## Functional requirements

| ID | Requirement | Acceptance criterion |
| --- | --- | --- |
| R1 | Discover servers, categories and channels automatically | Discover bot guilds and viewable channel metadata, apply the owner's allowlist and group eligible channels by category. Report unsupported and inaccessible channel types clearly. |
| R2 | Browse historical messages | Move through cursor-based pages without duplicates or skipped cursor boundaries. Show author name and avatar, timestamp, body, attachment names and types, image previews and supported embed fields. A missing capability or expired asset has its own state. |
| R3 | Classify and filter | Combine author IDs, human/bot/webhook kind, keyword, date range, attachment type and message type. Show system and unknown cases distinctly. A filter with unavailable content is disabled or explicitly marked incomplete. |
| R4 | Select individual and ranged rows | Checkboxes support keyboard and pointer. Ctrl+click or Meta+click toggles a row additively. Shift+click selects a stable contiguous range and can span pages. Persist explicit selection across pagination. |
| R5 | Distinguish selection scopes | Loaded messages, all matches and entire channel each have a distinct control and visible scope label. Loaded messages means rows loaded in the current query view. All matches means the complete reviewed query snapshot. Entire channel ignores filters and excludes other channel and thread IDs. |
| R6 | Preview and confirm deletes | Materialize exact IDs. Preview channel, cutoff, filters, reviewed count, protected or unavailable records and planned bulk/individual counts. Require stronger confirmation for broad scopes. Show an explicit irreversible-action acknowledgement. |
| R7 | Protect pinned messages | Default to excluding pins in both preview and execution. Report protected IDs separately. A future override requires explicit owner approval of the feature plus per-job confirmation. |
| R8 | Execute Discord deletions safely | Use supported same-channel bulk requests for eligible IDs and individual requests for older messages and singletons. Recheck target, permissions, pins and eligibility near dispatch. Never broaden a confirmed set. |
| R9 | Manage operations | Persist jobs and outcomes, observe Discord limits, support bounded retries and cancellation, and let the dashboard reconnect to progress. Distinguish deleted, already absent, skipped, failed, uncertain and cancelled. |
| R10 | Audit administrative activity | Record actor, action, scope, timestamps, correlation IDs and results. Present searchable job summaries with redacted failure details. |
| R11 | Authenticate the owner securely | Require authentication for dashboard, API and event stream, including LAN clients. Enforce permissions, session expiry, request forgery protection and restricted setup. |
| R12 | Support independent modules | Add modules through separate routes, permissions, migrations and job handlers within a shared application shell. Existing bot behavior and module data boundaries remain independent. |

## Boundaries and quality attributes

- Mainline support starts with allowlisted text and announcement channels. Threads and forum or media posts are discovered and shown with explicit capability states. Browsing and deletion for those targets require sandbox verification. DMs and cross-channel deletion jobs are outside the initial module.
- Complete history means accessible, currently retrievable messages in one supported channel up to a recorded high-water mark. Coverage must be visible. Removed messages, channels the bot cannot read and unavailable historical content cannot be recovered.
- The UI must be keyboard-operable, keep selection independent of rendering, display scope and irreversible action clearly, and avoid loading full channels into browser memory.
- The backend must bound data, API operations and concurrency, keep interactive work responsive, and prevent production disruption, including competition for a shared bot token's API budget.
- Use the existing RetroJoe bot identity through official Discord APIs. The dashboard is a distinct loopback application. Destructive operations are reserved for explicit owner review and confirmation. Do not use personal-account automation, reset credentials, run destructive live-server tests, recreate channels for cleanup, adopt third-party code without verifying its license or deploy without approval.

See the [testing matrix](TESTING_STRATEGY.md#requirements-verification) and [owner decisions](HANDOFF.md#owner-decisions).
