# RetroJoe v0.2.1 release readiness

David accepted live Discord deletion and automatic rate-limit recovery. The earlier timeout incident is closed unless it recurs. The Windows package uses the supported bundled Node.js runtime and locked production dependencies. Installation, checksum verification, source builds and Git updates are covered in the [README](../README.md).

## Publication checks

- The archive and every Git object were checked for Discord and GitHub credential formats, credential files, real Discord IDs, databases, personal filesystem paths and private infrastructure details. Review confirmed that the snowflake-shaped constants in the Discord tests are synthetic. The original local history contained a private LAN address and an operational channel label. The GitHub history removes those details and the old incident's internal counts. The original history is preserved locally.
- The Windows ZIP includes the compiled dashboard, server code, Node.js runtime, locked production packages and their license notices. The ZIP carries a SHA-256 sidecar. Both the production and full lockfile advisory checks reported zero known npm vulnerabilities at publication time.
- Live acceptance was owner-operated. Developer tests used fixtures and a synthetic REST transport. TypeScript and the frontend build passed, along with 24 automated tests and seven Edge browser tests. The release repository is private and restricted to the owner's authorized GitHub access.
- A fresh Windows x64 extraction was tested with no Node, npm or Git on PATH and an empty app data directory. The first-run form received synthetic IDs and saved a synthetic token encrypted with Windows DPAPI. The bundled runtime then served read-only browsing using a mock Discord connection. After a forced process stop, relaunch preserved data in the same SQLite database. A real reboot and second physical PC remain platform checks for rollout.
- Windows PowerShell 5.1 sends a default form content type for empty POST requests. The release launcher now explicitly sends JSON when stopping the dashboard and signing out its temporary local sessions.

## Original requirements

| Area | Delivered | Outstanding |
| --- | --- | --- |
| R1 · Discovery | Categories, supported channels and recent threads for one configured guild. Permissions control visibility and deletion. | Automatic multi-guild discovery and switching. Broader verification for forum and archived/private threads. |
| R2–R5 · Browse and select | Paginated history, author/media display, combined filters, keyboard and pointer selection, range selection and three distinct selection scopes. | A persistent search index is optional. Wide searches depend on scanned coverage. |
| R6–R9 · Delete and recover | Fixed-ID previews, pin protection, explicit confirmation, bulk and individual requests, Discord cooldown recovery, cancellation, progress and read-only reconciliation. | Discord cannot atomically check pins and delete or provide per-message receipts for a bulk request. Restarts stop interrupted work for review. |
| R10 · Activity and audit | Persistent recent operations, event history and partial/uncertain outcomes for the local owner. | Searchable, exportable audit history and distinct actor identities are outstanding. |
| R11 · Authentication | Local owner key, one-use desktop sign-in, loopback binding, expiry and origin/CSRF controls. | Private HTTPS ingress and authenticated LAN or VPN use require a deployment decision and verification. |
| R12 · Module boundaries | UI, bot provider, history, authentication and job engine have separate boundaries. | Additional administration modules remain outside the release. |

The desktop channel scan is capped at 20,000 messages per view. Filtered or individual live previews are capped at 250 targets. For larger histories, use smaller date ranges. A credential must be re-entered on a different PC or Windows account. The app is unsigned as a product, so a downloaded archive may need to be unblocked after checksum verification.

## JoeBot2 checkpoint

The portable release is accepted for desktop use. A long-running, read-only pilot has an operational design. Permanent service readiness depends on setting up the approved service identity, separate data path, secret custody, automatic start, private access and tested backups. Verify clean shutdown, recovery after a scheduled reboot and isolation from existing workloads before enabling production access. [Deployment plan](DEPLOYMENT_PLAN.md#v021-service-readiness)

Optional future work includes multi-guild profiles, searchable and exportable audit history, a maintained history index for large channels, and independently scoped moderation integrations.
