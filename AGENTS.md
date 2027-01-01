# Working on Discord Control Center

- David / OLDCOOT / OCJ Productions owns the project. Joe (ChatGPT) is the project architect. Silas (Codex) is the development agent.
- David approved Node.js/TypeScript, Fastify, React/Vite, SQLite, REST and SSE, accepted the `0.1.0` fixture release, and authorized a local owner-operated RetroJoe workflow in `0.2.0`. Production hosting has a separate approval gate in [the handoff](docs/HANDOFF.md).
- Use documented Discord bot API routes and bot identity for moderation. Personal-account automation, self-bots and channel deletion/recreation as a cleanup technique are prohibited.
- Keep tokens, session secrets, OAuth credentials, webhook secrets and sensitive payloads out of Git, logs, dashboard responses and browser-side code. Use synthetic fixtures and redact diagnostics.
- Use the existing RetroJoe Discord application. Enter the bot token only at the local masked prompt, and keep the historical software and bot configuration untouched. Use least privilege, explicit guild and write-channel scope and the deletion safeguards in [Security](docs/SECURITY.md). Automated tests use fixture or in-process mock Discord transports.
- Keep work isolated from OLDCOOT, Rust, Valheim, Meld and other production services. Assignment 001 prohibits deployment and destructive live-server testing. Later live work requires the applicable owner authorization and the environment gates in [Deployment plan](docs/DEPLOYMENT_PLAN.md).
- Verify licenses before any third-party adoption. Record decisions and source evidence, keep docs aligned with behavior and distinguish a documented API capability from a verified capability of the owner's bot.
- Keep Discord IDs as strings across API and UI boundaries. Verify permission loss, pinned protection, cancellation, retry and recoverability before enabling live deletion.
