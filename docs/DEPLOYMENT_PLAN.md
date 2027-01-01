# JoeBot2 deployment plan

Assignment 001 performed read-only inventory and made no deployment or production changes. The plan below requires subsequent authorization.

## v0.2.1 service readiness

The release is suitable for a controlled read-only service pilot once JoeBot2's service identity, paths and ingress are approved. Permanent deployment is pending a host-level startup and reboot exercise. The interactive Windows launcher expects a logged-in user, writes data beneath its own folder and stores its token using that user's Windows encryption. Use the bundled headless Node runtime or a pinned supported service runtime for permanent hosting.

| Area | Deployment contract |
| --- | --- |
| Persistent storage | Put the program in a versioned installation directory and set `JOE_DATA_DIR` to a dedicated local path on a fixed volume, separate from the program. Grant access to the service identity and approved administrators. Protect the SQLite database, owner key and any backups with the same access controls. |
| Startup | Configure the approved Windows supervisor for delayed automatic startup, capped restart backoff, the installation directory as working directory and a loopback-only port reserved for RetroJoe. Inject the bot token into that process from the approved secret store, set the approved bot and server IDs, and keep `JOE_DISCORD_WRITE_MODE=disabled` for the pilot. The app verifies Discord identity and guild membership before it starts listening. |
| Availability | Probe `GET /api/health` on loopback and verify Discord separately with the authenticated catalog and a read-only message lookup. Keep existing services and ports untouched. LAN access requires an approved HTTPS proxy, owner authentication and a test of streamed progress and cookie/origin handling. |
| Planned shutdown | Prevent new owner work and let active jobs finish or have the owner cancel them first. Stop the dedicated process using the supervisor's tested graceful stop path. The interactive launcher also provides a protected stop operation that refuses to interrupt active deletion. |
| Unexpected restart | SQLite retains the audit log, target IDs and outcomes. A new process reclaims a stale runtime registration after the old process exits. It marks pending targets stopped and in-flight requests uncertain. Reconcile uncertain jobs through read-only history checks. Automatic restart must never resume live deletion. |
| Backup and rollback | Back up with SQLite's online backup API or after a clean stop, with encrypted storage and tested restore. Before an upgrade take a backup and preserve the existing release. Roll back the binary and compatible backup together, start read-only, and review interrupted jobs. |

Before go-live, confirm the supervisor can start before interactive sign-in, stop the service cleanly in its real Windows context and recover after a scheduled reboot. Verify persisted data, permitted Discord reads, private access and healthy existing services after startup. Test failure backoff and recovery with fixture or mocked traffic before allowing operation on live messages.

## Verified local observations

| Item | Observation |
| --- | --- |
| Host identity | Local inspection verified the intended Windows host and its private network address. |
| Platform | Windows registry reports Professional, display version 26H2 and build 26300. The runtime reports Windows build 26300, x64 and 32 logical processors visible to the shell. |
| Tooling | Git for Windows 2.50.0, Node v22.17.0 and Docker CLI 29.10.2 reported versions. npm, WSL and SSH commands are present on PATH. Docker daemon, container mode and startup behavior were not verified. |
| Storage | The C: drive exposed substantial free space at inspection. The application data directory, disk quota, ACLs, backup destination and retention remain undecided. |
| Inspection limits | CIM and Service Control Manager inventory calls returned access errors. The assigned environment did not establish a reliable active service or port inventory. No external host or SparkHost management console was accessed. |
| Existing bot and services | The owner reports an already configured Stoner Joe bot previously associated with SparkHost. Application ownership, current runtime, installed guilds, portal settings, token custody and dependencies on production services were not independently verified. |

## Owner-provided or authorized inventory

- RetroJoe application ID and bot user ID, approved credential access mechanism, and any other token consumers, runtime dependencies or slash/Gateway functionality. The historical Stoner Joe/SparkHost information is separate from RetroJoe. Use the approved secret store for future deployment credentials.
- Approved test guild and channel IDs, production guild/channel allowlists, relevant bot role/overwrites and the status of `MESSAGE_CONTENT` and any required Discord approval.
- Redacted service/port map for OLDCOOT, Rust, Valheim, Meld and any other workloads, plus Docker daemon mode, WSL state where relevant, restart policies, resource headroom and who may make changes.
- Desired private hostname, LAN/VPN scope, certificate ownership, proxy/auth availability, egress restrictions and any integrated identity provider.
- Dedicated application data path, service account, backup destination, retention, restore owner and acceptable resource budgets and change window.

## Hosting options

| Option | When to choose |
| --- | --- |
| Dedicated Windows service or supervised process | Default candidate if JoeBot2 already has approved Windows service management. Use a dedicated least-privilege service identity, pinned supported runtime side-by-side and an isolated working/data directory. Bind on loopback behind approved private HTTPS ingress. |
| Dedicated container | Choose if the owner confirms a maintained engine is operating with suitable isolation and resource headroom. Use a dedicated service, private network or loopback-only published port, mounted local persistent volume, non-root identity and restricted secret mount. Verify SQLite file locking and durable storage on the actual platform. [Docker publishing](https://docs.docker.com/engine/network/port-publishing/) |
| Integrate with current bot runtime | Consider if it offers an approved internal Discord adapter or a supported extension boundary. Preserve existing bot ownership and slash/Gateway behavior. If SparkHost still hosts it, compare service boundaries and token/load coordination before any move. |

Prefer a separate runtime with direct bot REST only if sharing the token and budget is approved. Discord's per-token global limits are shared across its consumers. Another process may apply its own local bucket state. Use coordination through one approved adapter where possible. Otherwise agree a conservative rate budget, back off promptly and leave the existing bot in control of its Gateway connection. [Discord rate limits](https://docs.discord.com/developers/topics/rate-limits)

## Future rollout and recovery

1. Approve architecture and isolated local/sandbox validation. Use synthetic or disposable guild data and test owner authentication, permission behavior, history and deletion edge cases.
2. With deployment approval, verify resource/port isolation, private access and TLS, service identity, writable paths and backup/restore. Make a preflight service/health baseline. Avoid public port forwarding and changes to existing processes or shared routing without an approved change.
3. Package the chosen stack reproducibly. Install only the dedicated target service with live deletes disabled. Set exact allowlists and provision credentials through the approved secret mechanism. Verify expected bot ID and intended read permissions. Confirm proxy buffering and reconnect behavior for SSE.
4. Observe existing workloads and bot behavior during a bounded read-only pilot. Monitor app health, disk, queues, rate waits, Discord authorization failures and service impact. Pause when permissions or health assumptions fail.
5. Require separate owner go-live approval before setting live delete mode. Preserve backup/restore and kill-switch exercises from the sandbox. Production deletions are operator actions against reviewed real targets, never verification tests.
6. To roll back, disable dispatch and independently stop this service. Reconcile in-flight attempts. Preserve audit and use a compatible app/database restore to recover dashboard state. Restore with deletion disabled, reconcile expired or revoked data, and review every previously active job before reopening. Discord message deletion is irreversible. [SQLite backup guidance](https://www.sqlite.org/backup.html)
