# Discord Control Center

An independent Discord administration dashboard for OCJ Productions. Version 0.2.0 supports local live message management through **RetroJoe** and keeps a separate fixture workspace.

| Project | Local evaluation |
| --- | --- |
| Owner | David / OLDCOOT / OCJ Productions |
| Project architect | Joe (ChatGPT) |
| Development agent | Silas (Codex) |
| Version | `0.2.0` |
| Intended production host | JoeBot2 |
| Status | Assignment 003 ready for owner verification against Discord |

## Start RetroJoe on Windows

Use PowerShell from this directory with an actively supported Node.js release at or above 22.17. Enable Discord Developer Mode to copy the **server ID** and, later, the **Palworld relay channel ID**. Copy the RetroJoe **Application ID** from the Developer Portal. These IDs are distinct from the token.

```powershell
npm.cmd ci
.\Start-RetroJoe.ps1 -ApplicationId 'YOUR_RETROJOE_APPLICATION_ID' -GuildId 'YOUR_DISCORD_SERVER_ID'
```

Enter the existing RetroJoe token at the script's **masked local prompt**. Leave it out of chat, screenshots, command arguments, `.env`, and Git. If it is on the other computer, use your approved password manager or secure local transfer. A rejected token is a stop condition for owner review.

Open [http://127.0.0.1:4321](http://127.0.0.1:4321), then sign in with the **dashboard key** in `.data\retrojoe\local-access.txt`. This first run is read-only. Check **Settings** for the verified bot, approved server and Message Content flag. The server binds only to loopback. Stop it with Ctrl+C in the startup terminal.

After the read-only checks in the [live acceptance checklist](docs/HANDOFF.md#live-owner-acceptance-checklist), restart with the one channel approved for deletion.

```powershell
.\Start-RetroJoe.ps1 -ApplicationId 'YOUR_RETROJOE_APPLICATION_ID' -GuildId 'YOUR_DISCORD_SERVER_ID' -DeleteChannelId 'YOUR_PALWORLD_RELAY_CHANNEL_ID'
```

The write option enables previews and owner-confirmed operations for the specified channel IDs. Each live confirmation requires a fresh owner session, the exact channel name and acknowledgement of the fixed selection. Discord deletions are permanent.

## Start fixture mode on Windows

```powershell
npm.cmd run preview
```

Open [http://127.0.0.1:4317](http://127.0.0.1:4317). Open `.data\local-access.txt` locally, then enter its key on the owner sign-in screen. First startup creates the key and SQLite fixtures. The app writes only to the local data directory. Stop it with Ctrl+C if it is running in your terminal.

Try `#general` in **OCJ Productions**. Load multiple pages and Shift-click a range, then try **Loaded messages**, **Matching messages**, or **Entire channel** in the selection panel. Each preview records the exact fixture targets and excludes pins. Large fixture jobs demonstrate rate-limit waits, cancellation and partial failures. The **Activity Log** shows recent jobs and their outcomes. The **Settings** page shows connection status and display preferences.

- `npm.cmd run dev` builds the frontend once and watches backend code. After changing frontend files, restart the command to rebuild and serve the new bundle.
- `npm.cmd run build` runs TypeScript checking and builds the dashboard. `npm.cmd start` serves that build.
- `npm.cmd test` runs fixture and mocked Discord tests. `npm.cmd run test:browser` runs the Playwright suite with installed Microsoft Edge on Windows and an isolated fixture database. Override `JOE_E2E_BROWSER` to use a different installed Playwright channel.
- Fixture port defaults to `4317` and data directory to `.data`. RetroJoe uses `4321` and `.data/retrojoe`. The launcher's `-Port` can pick a different loopback port. `JOE_DISCORD_SCAN_LIMIT` defaults to 5,000 messages per view. If a search reaches the cap, narrow the date range or review the already-loaded rows.

## Search and deletion scope

Search scans official channel history and matches message and embed text. In a large or sparse channel, use **Scan older** or enter a date range. **Select all matching** requires a complete scan for that search. **Select entire channel** requires a complete channel scan without date bounds. **Select loaded messages** covers the pages already opened in this view. Select **12, 25, 50 or 100** rows per page. Choose Bot, Webhook or Human before choosing an author to narrow the author list.

The catalog includes accessible message channels and active threads. An accessible archived thread can be opened by ID. Archived or locked threads remain read-only. Live previews support up to 250 targets. Discord bulk acknowledgements are reported separately from individual deletes. Uncertain requests stop the job for review.

<details>
<summary>Fixture artwork provenance</summary>

Generated with the built-in ImageGen tool and exported as local WebP assets.

- [Pine Ridge outpost](public/fixtures/pine-ridge-outpost.webp) — “Use case: stylized-concept. Asset type: realistic fixture image attachment in a private gaming-community administration dashboard. Create one widescreen still of an original survival-game mountain outpost: pine forest, a small timber lookout with warm window light and lanterns, distant blue-gray mountains, late afternoon golden light, seen from a rocky trail. Authored as a believable in-game screenshot from an imaginary game. A strong, legible silhouette when displayed 300 pixels wide. No interface overlays, logos, typography, or watermarks.”
- [Human avatar sheet](public/fixtures/avatars.webp) — “Use case: illustration-story. Asset type: avatar sprite sheet for an original Discord fixture dashboard. Square image divided into exactly four equal edge-to-edge square quadrants, a hard 2x2 grid with no gutters or separators. Each square is a distinct centered profile avatar designed to be cropped into a circle: top left rugged silver-haired craftsman with a short beard, hat and dark olive background; top right young adult woman with dark auburn hair and desaturated teal background; bottom left middle-aged woodland scout in a dark green hood on a muted moss background; bottom right brown-skinned sailor in an orange cap on a deep blue background. Simple editorial portrait illustrations with appealing shapes, crisp silhouettes, and soft texture, readable at 32 pixels. Keep faces centered in each of their respective quadrants. No text, no logo, no lettering.”

</details>

| Document | Scope |
| --- | --- |
| [Project requirements](docs/PROJECT_REQUIREMENTS.md) | Behavior, constraints and acceptance criteria |
| [Research report](docs/RESEARCH_REPORT.md) | Findings, alternatives and recommendation |
| [Discord API matrix](docs/DISCORD_API_MATRIX.md) | Supported routes, permissions and limitations |
| [Reference projects](docs/REFERENCE_PROJECTS.md) | Licenses, activity, dependencies and source review |
| [Architecture](docs/ARCHITECTURE.md) | Local implementation and future Discord integration |
| [Security](docs/SECURITY.md) | Authentication, authorization, secrets and data handling |
| [Deployment plan](docs/DEPLOYMENT_PLAN.md) | JoeBot2 inventory, hosting options and rollout gates |
| [Testing strategy](docs/TESTING_STRATEGY.md) | Offline, sandbox and release verification |
| [Roadmap](docs/ROADMAP.md) | Delivery checkpoints |
| [Assignment 002](docs/ASSIGNMENT_002.md) | Initial local foundation scope |
| [Handoff](docs/HANDOFF.md) | Decisions, evidence and prerequisites |
| [Changelog](CHANGELOG.md) | Project history |

See [AGENTS.md](AGENTS.md) for project operating rules.
