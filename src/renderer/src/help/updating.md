# Keeping content up to date

Each content tab checks and updates only its own files.

## Check Updates

**Check Updates** asks Modrinth whether anything on the tab has a newer version that fits your pack. Files with an update get an arrow on their row; choose it to update just that file.

Only files from Modrinth can be checked this way. CurseForge files and direct links are not checked, and the app says how many it skipped.

## Update All

**Update All** updates every file on the tab that packwiz knows how to update, which includes CurseForge files. It works through them one by one and shows its progress; **Stop** halts it after the current file.

It leaves alone:

- **Pinned files**, which are meant to stay exactly as they are.
- **Direct download links**, which have no update information. Use **Fetch again** on those; see [Direct download links](help:direct-downloads).

## Pinning

The pin icon holds a file at its current version. Updates skip it until you unpin it. Pinning is useful when a newer version breaks something, or when two files must stay at matching versions.

## After updating

Updates only change your copy of the pack. Players get them once you push to GitHub; see [Pushing and pulling](help:pushing-and-pulling).
