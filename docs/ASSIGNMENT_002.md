# Assignment 002 proposal

## Local foundation and synthetic message manager

The owner approved implementation and expanded this proposal to a complete local fixture workflow. See the [README](../README.md) for startup and the [handoff](HANDOFF.md) for the local acceptance checkpoint.

### Scope

1. Record approved runtime, language, web/API, SQLite and Discord client choices with initial dependency versions and license review. Set up reproducible install, formatting, type-check and build scripts. Verify Node and SQLite compatibility on the intended development platform.
2. Create one application with a dashboard shell, message-manager module, API schemas, owner-session boundary and bootstrap/error handling. Bind local development to loopback. Choose the approved auth integration or use an explicit, isolated local fixture mode that cannot enable production access.
3. Define and implement the fake Discord adapter and a deterministic fixture with text, announcement and visible/unavailable thread entries, mixed authors, media metadata, pins and paginated history. Use canonical UI filters and stable IDs.
4. Implement a read-only channel tree and message list with cursor navigation, author identity, timestamps, safe content/attachments and filters. Demonstrate selection by explicit ID and ranges using fixtures. Display loaded vs matching vs entire scope with a fixture preview and blocked live confirmation.
5. Establish versioned SQLite migrations for the minimum state needed, a durable mock job with status/events, and test boundaries for fake REST, permissions, idempotency and UI. Document any design changes revealed by this work.

### Acceptance criteria

- A clean checkout builds and starts locally with fixture data and no Discord token. A reviewer can navigate, filter, select across pages and see the scope and preview distinctly.
- Contract and browser checks practically demonstrate stable cursors, string snowflakes, session boundaries and SSE reconnect. A failed or cancelled synthetic job is visible in status.
- Tests establish the local foundation cannot send a delete to Discord. Live history, bot credentials, production deployment and real deletion are reserved for later approval stages.
- Handoff includes the implementation commit, verification outcomes, dependency decisions and the proposed authorized sandbox steps for Assignment 003.
