RETROJOE DISCORD CONTROL CENTER

1. Extract the whole ZIP to a writable folder on your Windows 10 or 11 x64 PC.
   Verify the SHA-256 against the matching .sha256 file on GitHub Releases.
   If Windows marks the verified ZIP as blocked, right-click it, open Properties,
   select Unblock, and then extract it.
2. Double-click Open RetroJoe.cmd. Windows may hide the .cmd extension.
3. At first setup, enter the Application ID and Discord Server ID. Paste the
   current Discord bot token only into the masked Current RetroJoe bot token
   field in the Windows setup window and select Save and open.

The dashboard opens in your browser at http://127.0.0.1:4321/.
This ZIP includes Node.js and the runtime packages. It runs independently of
Codex. Keep the extracted folder together.

Start with docs/GETTING_STARTED.md for bot creation, server permissions and
troubleshooting. LICENSE.md contains the RetroJoe terms for approved releases.
THIRD_PARTY_NOTICES.md identifies the separately licensed components.

Pick a channel and use the message filters or select individual messages. To
review a channel-wide cleanup, use Prepare entire channel and Preview deletion.
Review the target count and pins, then type the channel name and acknowledge
the count to authorize the deletion. The Discord channel stays in place.

Use Activity Log to view job results. Check Discord history reads the fixed
message IDs and reports which are present, absent, or unchecked. An absent
message can also have been removed by another action.

Double-click Stop RetroJoe.cmd to shut down after work finishes. To replace a
saved token, stop the app and double-click Set up RetroJoe.cmd. The token is
encrypted for the Windows account and computer that saved it. Keep .data private.

To update on the same Windows account and PC, stop the old copy and back up its
.data folder. Extract the new version separately and copy .data into it before
opening it. On another PC, enter the current token again in the masked setup.
