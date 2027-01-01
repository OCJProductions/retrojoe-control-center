# RetroJoe owner handoff

David accepted the 0.1.0 fixture release after testing filters, selection, preview, confirmation and navigation. The 0.2.0 dashboard connected to the live RetroJoe guild. Release 0.2.1 provides a portable Windows x64 ZIP, a double-click launcher, extended rate-limit recovery and read-only history checks for finished jobs.

## Current evidence

- Automated coverage uses fixture data and an injected Discord REST double. It exercises bot and guild verification, effective permissions, embed search, completed scan requirements, immutable IDs, newly pinned and edited messages, rate-limit cancellation, uncertain responses and audit outcomes.
- David reports that RetroJoe belongs to his server and that Message Content, Server Members and Presence intents appeared enabled in the Developer Portal. The app checks identity, membership and the Message Content flag at startup. This release uses Bot REST and does not require member/presence event subscriptions.
- Live read and deletion permissions were verified in the previous owner session. Future live reads depend on the current credential and Discord permissions. Developer and automated tests use fixtures or a mocked Discord transport.

## Owner acceptance

David accepted the v0.2.1 live deletion workflow and automatic Discord rate-limit recovery. The earlier timeout incident is closed unless it recurs. Use **Check Discord history** from a job's **Activity Log** entry if results become uncertain. An absent result confirms a message is gone when checked. It cannot attribute the removal, and a failed lookup or lost channel access stays unchecked.

## Live owner acceptance checklist

1. **Prepare the connection.** Get RetroJoe’s Application ID and copy the server ID and Palworld relay channel ID in Discord. Bring the existing token over using your trusted password manager or another approved secure channel. Start the [read-only launcher](../README.md#start-a-read-only-test-from-powershell) and enter the token only at its local masked prompt.
2. **Verify identity and access.** Open [http://127.0.0.1:4321](http://127.0.0.1:4321) with the local dashboard key. In **Settings**, confirm RetroJoe’s displayed identity and ID, the expected server ID, the Message Content flag and live deletion disabled. Open the Palworld relay channel and compare several messages with Discord. Confirm the bot can see full content or embeds, older pages, the correct sender, and any existing pins.
3. **Narrow the search.** Choose the actual sender type (often Webhook or Bot), then select its author. Use exact text from a genuine start/stop notification such as `server stopped`, and a date range for old traffic. Scan older until the intended range is complete if using **Select all matching**. Use individual rows for the first pass. Keep unrelated notifications out of the selection.
4. **Enable the intended scope.** Stop the read-only instance and use [Open RetroJoe.cmd](<../Open RetroJoe.cmd>) for the approved server. For a single-channel test, [restart with the Palworld channel ID](../README.md#start-a-read-only-test-from-powershell) as the sole `-DeleteChannelId`. Verify **View Channel**, **Read Message History** and **Manage Messages** for RetroJoe where you intend to delete.
5. **Review a small first operation.** Select one or a few known obsolete notifications. Open the preview and verify the channel, protected pins, number of eligible targets, and fixed IDs. Verify a pinned message appears protected where applicable. Type the channel name and explicitly confirm only if the shown targets are the intended real messages.
6. **Verify Discord and the audit trail.** Compare the remaining channel history in Discord with the result summary and **Activity Log**. Individual 204 acknowledgements count as deleted. Bulk acknowledgements describe Discord's response for the request, with no individual receipts. Refresh and manually check any uncertain result before selecting it again. Confirm unrelated rows and pins remain present.
7. **Proceed with historical batches.** Repeat within reviewed date and author ranges. Keep live work within 250 selected messages per preview. Use **Cancel job** to stop additional dispatch, and review any in-flight uncertainty. Return to read-only mode after the cleanup when write access is no longer needed.

## Operational boundaries

The app uses one approved guild and a separate loopback workspace. Public or LAN deployments require the [deployment approvals](DEPLOYMENT_PLAN.md), HTTPS, a production owner-authentication decision and operational secret custody. If the same RetroJoe token is active in another runtime, agree on an API budget before sustained history scanning or bulk work. The dashboard itself uses a conservative per-process budget.

Owner verification should note bot/server/channel IDs, the observed capabilities and job counts. Keep tokens, owner keys, message bodies and signed attachment URLs out of the handoff. Verify actual access before deeper member or moderation modules. Future MEE6/Little Bud integration should use separate module boundaries and avoid duplicating their automatic moderation.
