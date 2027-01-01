# JoeBot2 deployment plan

Assignment 001 performed read-only inventory and made no deployment or production changes. The plan below requires subsequent authorization.

## Verified local observations

| Item | Observation |
| --- | --- |
| Host identity | Local machine name reports `JOEBOT2` and `ipconfig` shows the supplied private IPv4 address. |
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
