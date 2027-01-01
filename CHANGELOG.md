# Changelog

## 0.2.1

- Added Windows launch, stop and token setup tools. The desktop launcher saves the token encrypted for the local Windows account and uses a one-use dashboard sign-in link.
- Added a whole-channel scan and selection action. Verified channel-wide previews can cover the configured history limit while retaining pin protection, permanent-deletion review and cancellation.
- Added desktop deletion eligibility across the configured server, using Discord's effective permissions for each channel.
- Added a portable Windows x64 package with its verified Node.js runtime. The source and portable launchers both open RetroJoe independently of Codex.
- Honor Discord cooldowns beyond the former retry window, with cancellation and refreshed authorization, pins and target checks. Response uncertainty stops dispatch for review.
- Added read-only history checks for finished live jobs, plus polling recovery and job panel restoration after browser refresh.

## 0.2.0 · 2027-01-01

- Added the loopback RetroJoe Bot REST workspace with local masked token setup, approved server identity, effective channel permission checks and a separate write allowlist.
- Added live channel history, bounded searches, immutable deletion previews, Discord rate-limit and pin rechecks, cancellation and distinct bulk/uncertain outcomes.
- Narrowed author choices by source and added 12, 25, 50 and 100 rows per page. Preserved the separate fixture workflow and added mock Discord tests.

## 0.1.0 · 2027-01-01

- Shipped a loopback-only React/Fastify dashboard with local owner sign-in, SQLite fixtures, health reporting and display settings.
- Added paginated message browsing and filtering, cross-page selections and three clearly labeled bulk selection scopes.
- Added fixed deletion previews, pin protection, simulated jobs with SSE and cancellation, and administrative activity history.
- Added API and browser coverage. Live Discord access and deployment remain outside this release.

## 0.0.0 · 2027-01-01

- Established the independent project and documented Assignment 001.
- Verified Discord API capabilities and reviewed PurgeBot, Discrub Classic and current Discrub.
- Proposed a private message manager, deletion safeguards, hosting plan and verification gates.
- Recorded the architecture approval checkpoint and the proposed scope of Assignment 002.
