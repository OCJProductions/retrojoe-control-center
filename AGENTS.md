# Working on Stoner Joe Discord Control Center

- David / OLDCOOT / OCJ Productions owns the project. Joe (ChatGPT) is the project architect. Silas (Codex) is the development agent.
- Assignment 001 ends at architecture approval. Obtain David's approval before scaffolding, locking in a major framework or implementing production functionality. Use the scope and gates in [the handoff](docs/HANDOFF.md) and [Assignment 002](docs/ASSIGNMENT_002.md).
- Use documented Discord bot API routes and bot identity for moderation. Personal-account automation, self-bots and channel deletion/recreation as a cleanup technique are prohibited.
- Keep tokens, session secrets, OAuth credentials, webhook secrets and sensitive payloads out of Git, logs, dashboard responses and browser-side code. Use synthetic fixtures and redact diagnostics.
- Preserve the existing Stoner Joe application and credentials. Never reset them without owner approval. Use least privilege, explicit guild and channel scope and the deletion safeguards in [Security](docs/SECURITY.md).
- Keep work isolated from OLDCOOT, Rust, Valheim, Meld and other production services. Assignment 001 prohibits deployment and destructive live-server testing. Later live work requires the applicable owner authorization and the environment gates in [Deployment plan](docs/DEPLOYMENT_PLAN.md).
- Verify licenses before any third-party adoption. Record decisions and source evidence, keep docs aligned with behavior and distinguish a documented API capability from a verified capability of the owner's bot.
- Keep Discord IDs as strings across API and UI boundaries. Verify permission loss, pinned protection, cancellation, retry and recoverability before enabling live deletion.
