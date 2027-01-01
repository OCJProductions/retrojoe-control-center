# Discord Control Center

An independent Discord administration dashboard for OCJ Productions. Version 0.2.1 adds a Windows desktop launcher for the live **RetroJoe** workspace and keeps the fixture workspace separate.

New to Discord bots? Follow the [Windows and Discord setup guide](docs/GETTING_STARTED.md) to create your own bot, give it only the permissions it needs, and open your first channel in RetroJoe.

| Project | Local evaluation |
| --- | --- |
| Owner | David / OLDCOOT / OCJ Productions |
| Project architect | Joe (ChatGPT) |
| Development agent | Silas (Codex) |
| Version | `0.2.1` |
| Intended production host | JoeBot2 |
| Status | Local Windows dashboard |

## Double-click RetroJoe

1. Double-click [Open RetroJoe.cmd](<Open RetroJoe.cmd>). If you have a **RetroJoe** desktop shortcut, it does the same thing.
2. At first setup, enter the RetroJoe Application ID and Discord Server ID if they are blank, and enter the **current bot token** in the masked Windows setup window. The launcher saves the token encrypted for this Windows account on this computer.
3. The launcher starts the local service and opens [the live dashboard](http://127.0.0.1:4321/) in your browser. The desktop-launched instance signs you in with a short-lived one-use link. You can close the launcher window and use RetroJoe without Codex.

Double-click [Stop RetroJoe.cmd](<Stop RetroJoe.cmd>) to stop it. If a deletion job is active, cancel it in the dashboard or wait for its result first. Stop the app before using [Set up RetroJoe.cmd](<Set up RetroJoe.cmd>) to replace the saved token. The Windows x64 release ZIP includes Node.js and the locked runtime packages. Extract the entire ZIP before opening it. A source checkout uses installed Node.js 22.17 or newer and builds the dashboard as needed.

To move an existing workspace to an extracted release on this Windows account and PC, stop RetroJoe, then copy its private `.data\retrojoe` directory into the extracted release's `.data` directory. This keeps its job history and encrypted credential. On another PC, enter the current token in local setup.

### Install from GitHub Releases

Open [RetroJoe Releases](https://github.com/OCJProductions/retrojoe-control-center/releases). Under **Assets**, download the Windows ZIP and its matching `.sha256` file to Downloads. The commands below use the accepted v0.2.1 filename. If you choose the documentation and license package, set `$zip` to the filename you downloaded. Both packages extract to the same top-level folder. The package is for Windows x64 and needs a writable folder. It comes with Node.js.

```powershell
Set-Location (Join-Path $env:USERPROFILE 'Downloads')
$zip = 'RetroJoe-0.2.1-win-x64.zip'
$expected = ((Get-Content -LiteralPath ($zip + '.sha256') -Raw).Trim() -split '\s+')[0]
if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $expected) { throw 'RetroJoe ZIP checksum mismatch' }
Unblock-File -LiteralPath $zip
Expand-Archive -LiteralPath $zip -DestinationPath (Join-Path $env:LOCALAPPDATA 'RetroJoe')
Set-Location (Join-Path $env:LOCALAPPDATA 'RetroJoe\RetroJoe-0.2.1-win-x64')
& '.\Open RetroJoe.cmd'
```

The first-run form asks for the bot's **Discord Application ID**, **Discord Server ID** and **Current RetroJoe bot token**. Paste the current token only into the masked Windows field. Windows encrypts it for the account and PC that save it. The working database is created on first launch. To update a portable copy, stop it, extract the newer ZIP into its own version folder, and follow the workspace-copy instructions above. Keep the previous version and its database backup until the new version opens successfully.

### Clone, build and update the source

Use Git for Windows, a Node.js LTS release supporting Node 22.17 or later, and GitHub credentials that can access the private repository.

```powershell
git clone https://github.com/OCJProductions/retrojoe-control-center.git
Set-Location retrojoe-control-center
npm.cmd ci
npm.cmd run build
& '.\Open RetroJoe.cmd'
```

To update the clone, stop RetroJoe and run the following from the repository directory. Git keeps the ignored local workspace on disk.

```powershell
git switch main
git pull --ff-only
npm.cmd ci
npm.cmd run build
& '.\Open RetroJoe.cmd'
```

## Sort and clean up messages

Choose a channel, then search or filter by source, author, date, or attachment type. To isolate relay notifications, select **Webhook** and choose the relevant sender under **Author**. Review individual messages or a filtered selection before confirming.

To clear a channel's message history, choose **Prepare entire channel** or **Select entire channel**. RetroJoe scans the channel, selects the fixed message IDs and excludes pinned messages. Choose **Preview deletion**, check the channel and count, and type the channel name to authorize the job. The Discord channel itself stays in place. The desktop launcher scans up to 20,000 messages per view. If a channel exceeds that limit, clean it in smaller date ranges. Filtered and individual live previews remain capped at 250 messages each.

RetroJoe shows channels its bot can read in the approved server. Discord requires effective **Manage Messages** for deletions. The desktop launcher enables owner-confirmed deletion wherever the bot has that permission in this server, and rechecks it during the job. Other Discord servers require separate setup.

## Start a read-only test from PowerShell

```powershell
npm.cmd ci
.\Start-RetroJoe.ps1 -ApplicationId 'YOUR_RETROJOE_APPLICATION_ID' -GuildId 'YOUR_DISCORD_SERVER_ID'
```

Enter the token at that script's masked local prompt. Open [http://127.0.0.1:4321](http://127.0.0.1:4321) and enter the separate dashboard key in `.data\retrojoe\local-access.txt`. After the [read-only checks](docs/HANDOFF.md#live-owner-acceptance-checklist), use the following to test one approved channel.

```powershell
.\Start-RetroJoe.ps1 -ApplicationId 'YOUR_RETROJOE_APPLICATION_ID' -GuildId 'YOUR_DISCORD_SERVER_ID' -DeleteChannelId 'YOUR_PALWORLD_RELAY_CHANNEL_ID'
```

The single-channel launcher enables owner-confirmed operations only for the specified IDs. Discord deletions are permanent.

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

The catalog includes accessible message channels and active threads. An accessible archived thread can be opened by ID. Archived or locked threads remain read-only. Discord bulk acknowledgements are reported separately from individual deletes. Uncertain requests stop the job for review.

If Discord rate limits a confirmed job, the app displays the cooldown and continues with verified targets after the wait. You can cancel during the pause. An expired or signed-out owner session and a stopped service end the job. Reopening the dashboard can restore its progress panel from SQLite.

In **Activity Log → Recent operations → View**, select **Check Discord history** to look up the job's fixed IDs. It reports present, absent and unchecked messages separately from the original request receipts. A message's absence cannot establish who removed it.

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
| [Release readiness](docs/RELEASE_READINESS.md) | Verification, original requirements and open deployment decisions |
| [Project closeout](docs/CLOSEOUT.md) | Accepted checkpoint and distribution approval |
| [License](LICENSE.md) | Source-available freeware terms for releases designated by OCJ Productions |
| [Third-party notices](THIRD_PARTY_NOTICES.md) | Bundled dependencies and their license terms |
| [Contributing](CONTRIBUTING.md) | How to propose improvements |
| [Testing strategy](docs/TESTING_STRATEGY.md) | Offline, sandbox and release verification |
| [Roadmap](docs/ROADMAP.md) | Delivery checkpoints |
| [Assignment 002](docs/ASSIGNMENT_002.md) | Initial local foundation scope |
| [Handoff](docs/HANDOFF.md) | Decisions, evidence and prerequisites |
| [Changelog](CHANGELOG.md) | Project history |

See [AGENTS.md](AGENTS.md) for project operating rules.
