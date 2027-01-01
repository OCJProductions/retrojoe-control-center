# Roadmap

| Stage | Deliverable | Gate |
| --- | --- | --- |
| 001 · Research and architecture | Independent Git history, source verification, requirements, architecture proposal and production isolation plan | David approves or revises the proposal. No implementation in this stage. |
| 002 · Local foundation | Approved stack scaffold, module boundaries, SQLite migration, synthetic dashboard, fake Discord adapter and read-only skeleton | Architecture and Assignment 002 scope approved. Verify with mock data and no production credentials. |
| 003 · Read-only Discord pilot | Approved sandbox bot, permission/intent checks, catalog, history, search and visible coverage | Authorized disposable environment. Pass browsing and security acceptance tests. |
| 004 · Preview and job engine | Snapshot selection, durable dry runs, resumable progress, cancel, pin checks, audit and controlled sandbox deletion | Approve deletion safeguards and allow only seeded disposable targets for execution tests. |
| 005 · JoeBot2 rollout | Isolated dashboard service, private HTTPS, backups, rollback and read-only pilot | Host and credential plan verified and deployment approved. Separate owner decision to enable live deletion. |
| Later modules | Evaluate demand for maintained search indexing, thread support and other bot administration modules | Verify capabilities, policy, user value and performance before expanding scope. |

The [handoff](HANDOFF.md) collects open decisions. Each subsequent assignment should record the decision, evidence and next gate.
