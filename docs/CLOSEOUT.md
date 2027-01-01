# RetroJoe project closeout

David accepted RetroJoe v0.2.1, including installation and live operation on a second physical Windows PC. The software remains at v0.2.1. This closeout prepares a separate Windows distribution with setup and licensing documents and preserves the original release and source checkpoint.

## Documentation and implementation verification

Olivia’s R002 public-distribution research supplied the guide’s structure. Its implementation questions were checked against the accepted source and current Discord documentation. The [beginner guide](GETTING_STARTED.md) covers first-time bot creation, installation, minimum permissions, token custody and practical troubleshooting.

- **Identity and intents:** RetroJoe verifies that the bot token matches the Application ID and the bot belongs to the configured server. The app queries its own member record and does not enumerate server members or use the Gateway. Message Content is required for full message contents and for live deletion in this implementation. Server Members and Presence intents are unnecessary.
- **Permissions:** Browsing requires effective View Channel and Read Message History. Voice text chat also needs Connect. Delete operations require effective Manage Messages and a reviewed target scope. RetroJoe needs neither Send Messages nor Embed Links for its dashboard and job logs.
- **Deletion and recovery:** The worker rechecks pinned state and the Discord pins list, uses individual requests for older messages, honors Discord’s cooldown and preserves uncertain results for read-only review. The app uses the current `/messages/pins` endpoint. It does not reconnect and replay an ambiguous destructive operation.
- **Custody and privacy:** The Windows launcher stores the bot token using Windows DPAPI and starts the service on loopback. Test IDs in the Git history are synthetic. The package has a compiled dashboard and program dependencies, with no owner token, live Discord IDs, database, local profile, logs or backup archive. Windows may make direct requests to Discord’s CDN for media.
- **Package verification:** Compared entry contents against the accepted ZIP. 7,138 files matched byte for byte. The ten documentation and notice files matched their source copies, all 62 npm notice paths resolved, and the new ZIP matched its SHA-256 sidecar.

The [Discord API reference](https://docs.discord.com/developers/reference), [privileged intent rules](https://docs.discord.com/developers/events/gateway#privileged-intents) and [rate limits](https://docs.discord.com/developers/topics/rate-limits) remain authoritative for the service.

## Licensing for approval

The [RetroJoe license](../LICENSE.md) permits free personal, community and commercial use, public source inspection and private changes. It permits free sharing of the unmodified official distribution with notices intact, subject to the terms. Paid redistribution, unauthorized sales and commercial repackaging require written permission. The license preserves copyright and branding and accounts for GitHub’s service-native fork rights. Contributions retain the author’s ownership and grant the project a license to include and distribute the contribution. [GitHub Terms of Service](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service#d-user-generated-content)

The custom terms are source-available freeware. Restrictions on redistribution place them outside the Open Source Definition. [Open Source Definition](https://opensource.org/osd)

The bundled npm licenses are permissive MIT, BSD-3-Clause, ISC, Apache-2.0 or 0BSD grants. The package preserves their copyright and license files, the Node.js distribution notices and the supplementary author notices listed in [Third-party notices](../THIRD_PARTY_NOTICES.md). The custom RetroJoe restrictions apply to OCJ Productions material. Third-party rights continue under their upstream terms. [Apache License 2.0 redistribution requirements](https://www.apache.org/licenses/LICENSE-2.0#redistribution)

## Release gate

Review the [checkpoint](CHECKPOINT.md) and the license before authorizing public visibility. The public-review release remains a private draft. The accepted v0.2.1 release, tag and Windows asset remain in place. Changing repository visibility would also expose its reachable history and the earlier release, including the project’s retained owner and infrastructure attribution in historical documentation. The pre-publication archive and machine-local data are outside the GitHub repository.

Two owner approvals are pending. David must approve the final license text and the GitHub visibility change. After both approvals, designate the review release as covered by the license, publish that separate release, and verify signed-out access to its ZIP and checksum. The application stays at the accepted version, with deployment outside this closeout.
