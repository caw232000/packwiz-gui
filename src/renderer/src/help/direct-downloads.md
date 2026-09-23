# Direct download links

Files that are not on Modrinth or CurseForge, such as a mod you build yourself, can still go in the pack from a direct download link.

## Adding one

Paste an `http` or `https` link into the **Add** search box. A small form appears:

- **Name**: what the file is called in the pack and in packwiz-installer. A link carries no name of its own, so this is required.
- **Side**: where it installs. See [File settings](help:file-settings). Resource packs and shaders default to client only.

The link must point at the file itself, not at a download page. packwiz downloads the file once to record its checksum, so a large file can take a moment.

Links on your own network, such as a home server or NAS, work too, as long as everyone installing the pack can reach them.

Modrinth and CurseForge links are refused here on purpose. Adding those the normal way keeps their updates and dependencies working.

## Updating one

A direct link carries no version information, so **Check Updates** and **Update All** skip it.

When you publish a new build at the same link, use **Fetch again** (the download arrow on the row). The app downloads the file again, tells you whether it changed, and keeps the file's side and optional settings.

## Things to know

- If the file at the link changes and you do not fetch again, players' installs fail the checksum check until you do.
- Anyone installing the pack downloads the file from that link, so it has to stay online.
