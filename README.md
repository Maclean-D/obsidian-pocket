# Pocket Sync for Obsidian

![Pocket Sync](obsidian-pocket.png)

Sync Pocket AI conversations and insights into Markdown notes.

## Features

- Sync conversations into split transcript, summary, action item, and mind map notes
- Sync insights tagged with `highlights`
- Auto-sync, startup sync, and manual sync
- Automatic syncs stay quiet unless something fails
- Speaker names from Pocket in transcripts
- Custom folders and filename templates
- Writes Pocket metadata as normal Obsidian properties
- Keeps note content in a managed block so you can add your own notes around it

## Setup

1. Generate a Pocket API key at [Pocket API keys](https://app.heypocket.com/app/settings/api-keys)
2. Open **Settings -> Community plugins -> Pocket Sync**
3. Paste your API key
4. Click `Test connection`
5. Click `Sync now` or use the ribbon button

## Check for conversation corrections

Pocket can change speaker names or transcript text without changing a recording's update time.
Enable **Update existing notes on re-sync** and choose **Recheck recent conversations**
in Pocket Sync settings to catch those edits. The setting defaults to **Off**.

- Ordinary syncs recheck up to five eligible conversations in the current sync window, oldest check first. The interval is a minimum age, not a separate timer.
- For older conversations, run **Backfill previous days**. With existing note updates enabled, backfill rechecks all eligible conversations in the selected window, even when periodic checks are off. This can make one extra Pocket detail request per unchanged conversation, subject to the existing sync window and API limits.
- The first recheck of an older note can rewrite it to establish a baseline. Use **Managed sync block only** to keep annotations outside the generated content. The plugin stores a check time and a content digest locally. Unchanged content skips subsequent rewrites.

## Default output

- Conversations: `Pocket/Conversations/{YYYY-MM-DD}/{Title}`
- Insights: `Pocket/Insights`
- Conversation artifacts: `transcript.md`, `summary.md`, `action-items.md`, `mindmap.md`
- Insight filename: `{{date}} {{title}}`

## Notes

- Imported notes contain copies of your Pocket data
- Your API key is stored in local Obsidian plugin data
- No telemetry
- No backend
- No audio downloads

## Star History

<a href="https://www.star-history.com/?repos=Maclean-D%2Fobsidian-pocket&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=Maclean-D/obsidian-pocket&type=date&theme=dark&legend=top-left&sealed_token=bQ2gRdsBH0tI8lR9ga2JWWotRgUogo6c44XCbt1x4HLSs2W4ANfv_EM3clwMuNaAZOEVZloj6tP1DKgIxxQvyPm7lxVPO8OVYrlX-HvXIMtmfpKJO7nIcE8FAuECOIvvJ4hW4i8wXKbDo9urMQfDTeLdl5YwLoBG7JitHY46Zo5pHBBn-AUkYDLWG1rC" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=Maclean-D/obsidian-pocket&type=date&legend=top-left&sealed_token=bQ2gRdsBH0tI8lR9ga2JWWotRgUogo6c44XCbt1x4HLSs2W4ANfv_EM3clwMuNaAZOEVZloj6tP1DKgIxxQvyPm7lxVPO8OVYrlX-HvXIMtmfpKJO7nIcE8FAuECOIvvJ4hW4i8wXKbDo9urMQfDTeLdl5YwLoBG7JitHY46Zo5pHBBn-AUkYDLWG1rC" />
   <img alt="Star History Chart" src="https://api.star-history.com/chart?repos=Maclean-D/obsidian-pocket&type=date&legend=top-left&sealed_token=bQ2gRdsBH0tI8lR9ga2JWWotRgUogo6c44XCbt1x4HLSs2W4ANfv_EM3clwMuNaAZOEVZloj6tP1DKgIxxQvyPm7lxVPO8OVYrlX-HvXIMtmfpKJO7nIcE8FAuECOIvvJ4hW4i8wXKbDo9urMQfDTeLdl5YwLoBG7JitHY46Zo5pHBBn-AUkYDLWG1rC" />
 </picture>
</a>

## Contributors

<a href="https://github.com/Maclean-D/obsidian-pocket/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=Maclean-D/obsidian-pocket" />
</a>
