# Stoner Joe Discord Control Center

An independent Discord administration dashboard for OCJ Productions. Version 0.1.0 runs locally with disposable Discord fixtures and supports browsing, filtering, selecting, previewing and deleting fixture messages.

| Project | Local evaluation |
| --- | --- |
| Owner | David / OLDCOOT / OCJ Productions |
| Project architect | Joe (ChatGPT) |
| Development agent | Silas (Codex) |
| Version | `0.1.0` |
| Intended production host | JoeBot2 |
| Status | Assignment 002 ready for local acceptance |

## Start on Windows

In PowerShell from this directory, use Node.js 22.17 or newer on an actively supported release line.

```powershell
npm.cmd ci
npm.cmd run preview
```

Open [http://127.0.0.1:4317](http://127.0.0.1:4317). Open `.data\local-access.txt` locally, then enter its key on the owner sign-in screen. First startup creates the key and SQLite fixtures. The app writes only to the local data directory. Stop it with Ctrl+C if it is running in your terminal.

Try `#general` in **OCJ Productions**. Load multiple pages and Shift-click a range, then try **Loaded messages**, **Matching messages**, or **Entire channel** in the selection panel. Each preview records the exact fixture targets and excludes pins. Large fixture jobs demonstrate rate-limit waits, cancellation and partial failures. The **Activity Log** shows recent jobs and their outcomes. The **Settings** page shows connection status and display preferences.

- `npm.cmd run dev` builds the frontend once and watches backend code. After changing frontend files, restart the command to rebuild and serve the new bundle.
- `npm.cmd run build` runs TypeScript checking and builds the dashboard. `npm.cmd start` serves that build.
- `npm.cmd test` runs the fixture and API checks. `npm.cmd run test:browser` runs the Playwright suite with installed Microsoft Edge on Windows and an isolated fixture database. Override `JOE_E2E_BROWSER` to use a different installed Playwright channel.
- Configuration can come from PowerShell environment variables or a local `.env` file. `JOE_PORT` defaults to `4317` and `JOE_DATA_DIR` to `.data`. To evaluate a fresh fixture set, set a different `JOE_DATA_DIR` before starting. Run only one instance per data directory. The server accepts only loopback traffic and the fixture provider.

Never share the local access file or supply Discord credentials to this version. A LAN/production configuration requires approved HTTPS ingress, production owner authentication, credential custody, Discord permission and intent verification, and separate live-write authorization. See [Handoff](docs/HANDOFF.md).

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
