# Set up RetroJoe on Windows

RetroJoe runs on your PC and uses a Discord bot you own. Start with a spare Discord server or a test text channel. You’ll need a Windows 10 or 11 x64 PC, a Discord account, and permission to install an app on that server. The Windows ZIP includes the program and Node.js.

## 1. Create your Discord bot

1. Open the [Discord Developer Portal](https://discord.com/developers/applications). Choose **New Application**, give the application a name, and create it. Discord creates a bot user for the application.
2. Under **General Information**, copy the **Application ID**. This identifies your application. You’ll enter it in RetroJoe later.
3. Under **Bot**, turn on **Message Content Intent** and save. Leave **Server Members Intent** and **Presence Intent** off for RetroJoe.
4. On the same **Bot** page, generate the token for your new bot. Discord may label the action **Reset Token**. Save the displayed token in your password manager. If you already have a working token for a bot you own, use it without resetting it. A reset invalidates the old token wherever it is in use. Paste the raw token into RetroJoe’s masked setup field only. Follow [Discord’s bot setup guide](https://docs.discord.com/developers/quick-start/getting-started#fetching-your-credentials) and its [Message Content documentation](https://docs.discord.com/developers/events/gateway#message-content-intent).

## 2. Add the bot to your Discord server

1. In the portal, open **OAuth2 → URL Generator** and select the `bot` scope for a server install. If only you should be able to install the bot, set **Installation → Install Link** to **None**, save, then turn off **Public Bot** on the **Bot** page. Use the URL Generator link for that private bot. If you leave the bot public, Discord also offers a **Guild Install** link under **Installation**. RetroJoe doesn’t register slash commands, so you only need to select the `bot` scope.
2. Grant **View Channel** and **Read Message History**. Open the install link, choose **Add to Server**, select the server, and authorize. You need to own the server or have **Manage Server** there. See [Discord’s installation guide](https://docs.discord.com/developers/quick-start/getting-started#installing-your-app) and [bot authorization reference](https://docs.discord.com/developers/topics/oauth2#bot-authorization).
3. In Discord, open **User Settings → Advanced**, enable **Developer Mode**, then right-click the server icon and choose **Copy Server ID**. The server ID is also called the guild ID. See [Discord’s guide to finding IDs](https://support.discord.com/hc/en-us/articles/206346498-Where-can-I-find-my-User-Server-Message-ID).

| Task | Bot access |
| --- | --- |
| Open text-channel history | **View Channel** and **Read Message History** in that channel. |
| Read and filter message text, embeds and attachments | Enable the bot’s **Message Content Intent**. Discord may require approval for your app. |
| Delete messages | Add **Manage Messages** in each channel where you want deletion available. RetroJoe also requires Message Content for live deletion. Grant this at the target channel after browsing works. |
| Open text chat in a voice channel | Also requires **Connect**. |
| Open a private thread | Add the bot to the thread. Archived and locked threads remain read-only in RetroJoe. |

RetroJoe uses Discord’s HTTP API. It needs no bot **Administrator**, **Send Messages**, **Embed Links**, or **Manage Server** permission for the basic workflow. Channel and category overrides affect what the bot can do. The installer’s **Manage Server** permission belongs to the person adding the bot. See [Discord’s permission reference](https://docs.discord.com/developers/topics/permissions) and [message endpoint reference](https://docs.discord.com/developers/resources/message#get-channel-messages).

## 3. Install and open the Windows package

1. Download the Windows ZIP and its matching `.sha256` file from [RetroJoe Releases](https://github.com/OCJProductions/retrojoe-control-center/releases). Compare the checksum before extracting. In PowerShell, run `Get-FileHash -LiteralPath '.\YOUR-DOWNLOADED-FILE.zip' -Algorithm SHA256` from the download folder, replacing the filename. The hash must match the first value in the checksum file.
2. Right-click the ZIP and choose **Extract All**. Use a writable folder such as one under Documents. If Windows blocks the verified ZIP, open its **Properties**, select **Unblock** if shown, and extract it again.
3. In the extracted folder, double-click **Open RetroJoe.cmd**. Enter the **Discord Application ID**, **Discord Server ID**, and raw token in **Current RetroJoe bot token**. Select **Save and open**. Windows encrypts the saved token for this account on this PC. The dashboard opens at [http://127.0.0.1:4321/](http://127.0.0.1:4321/).
4. Choose a channel and verify that you see the expected messages. Leave **Manage Messages** off while trying browsing. When you’re ready, grant it in a test channel. Select a few disposable messages, open the deletion preview, check the channel, count and protected pins, and confirm only the intended deletion.

Use **Stop RetroJoe.cmd** to shut down. Wait for active work to finish or cancel it first. To replace a saved token, stop RetroJoe and run **Set up RetroJoe.cmd**. On another PC or Windows account, enter the current token again. See [source builds and upgrades](https://github.com/OCJProductions/retrojoe-control-center#clone-build-and-update-the-source).

## Common problems

| What you see | What to check |
| --- | --- |
| Setup asks for three values | Application ID comes from the Developer Portal. Server ID comes from Discord with Developer Mode enabled. The token is the bot token from the **Bot** page. |
| Discord rejects the token or reports the wrong application | Check that the current token and Application ID belong to the same bot. If you reset the token, stop RetroJoe and save the replacement in **Set up RetroJoe.cmd**. |
| Discord server or channel is missing | Verify that the bot was installed to that server. Check the Server ID and the bot’s effective channel permissions, including category overrides. |
| Messages appear without text, embeds or attachments | Check **Message Content Intent** in the portal, save the change and restart RetroJoe. If Discord requires approval for your application, follow its [privileged intent guidance](https://docs.discord.com/developers/events/gateway#privileged-intents). |
| Delete actions are unavailable | Check **Manage Messages** in the target channel, Message Content, and whether a thread is locked or archived. Refresh the dashboard after a channel permission change. |
| The bot looks offline in Discord | RetroJoe uses HTTP requests without an active Discord Gateway connection. Verify the bot identity in **Settings** and load a channel in the dashboard. |
| A job is waiting or reports an uncertain outcome | Let the cooldown finish, or cancel from the job panel. Use **Activity Log → View → Check Discord history** to check the reviewed IDs before deciding whether to retry. See [Discord rate limits](https://docs.discord.com/developers/topics/rate-limits). |
| The dashboard fails to open | Run the launcher from the fully extracted folder. Windows may hide the `.cmd` extension. Confirm the dashboard address and read the launch window’s error. If port 4321 is already in use, the PowerShell launcher accepts `-Port`; use the same port with its `-Stop` option. |

Keep the local `.data` directory private. It contains the local dashboard key, setup state and job data. The bot token goes from the local backend to Discord for authentication. Browsing fetches messages from Discord, and displayed media can load from Discord’s CDN. The application has no reporting endpoint that sends your token or message content to OCJ Productions. Use your own bot token and follow [Discord’s Developer Terms](https://support-dev.discord.com/hc/en-us/articles/8562894815383-Discord-Developer-Terms-of-Service) and [Developer Policy](https://support-dev.discord.com/hc/en-us/articles/8563934450327-Discord-Developer-Policy).
