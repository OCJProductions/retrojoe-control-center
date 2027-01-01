# RetroJoe release checkpoint

| Item | Value |
| --- | --- |
| Accepted application | RetroJoe v0.2.1 |
| Accepted Git checkpoint | `e6379df318dc3b456c67af180b72a23dae654ba2` |
| Original Windows asset SHA-256 | `d74f1561946e33a9658f13ecec09f22a0ce411343bf861fdc77c3b12ef73a56d` |
| Original release | [v0.2.1](https://github.com/OCJProductions/retrojoe-control-center/releases/tag/v0.2.1) |
| Closeout review tag | `v0.2.1-public-review` |
| Review files | `RetroJoe-0.2.1-win-x64-public-review.zip` and its `.sha256` file |
| Review ZIP SHA-256 | `2a330eb62a3633522f72319388471b63c8479ee92a7853b5f9175ac840cc9125` |
| Repository | [OCJProductions/retrojoe-control-center](https://github.com/OCJProductions/retrojoe-control-center), private pending approval |

The original ZIP is the source of the closeout payload. [The packaging script](../scripts/New-PublicReviewPackage.ps1) checks that ZIP’s SHA-256. The closeout package changes the quick-start note and adds the Windows setup guide, proposed license, contribution terms and dependency notices. The executable runtime, launchers, compiled dashboard and dependencies are retained byte for byte. Download the matching checksum asset to verify the closeout ZIP.

Owner acceptance applies to the original application behavior. Closeout verification covers archive integrity, the unchanged executable and application payload, all notice paths and privacy. The [closeout](CLOSEOUT.md#release-gate) records the publication approval still needed.
