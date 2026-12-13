# Troubleshooting

## Players are not getting my changes

- Check the changes are **pushed**. The GitHub tab lists anything still waiting.
- Check players are on the right **branch**: a tester link and the main link are different.
- Wait a few minutes. GitHub can take up to 5 minutes to serve a new push.

## The pack link says "not found" (404)

- The repository is **private**. packwiz-installer cannot sign in to GitHub, so the repository must be public.
- The branch has **never been pushed**. Push it first.
- The pack is in a **subfolder** of the repository, and the link is missing that part of the path.

## A mod is missing on the server

The server installs only server and both-side files. Check the mod's side on its row; see [File settings](help:file-settings).

## Shaders do nothing

The pack needs a shader loader: Iris, Oculus or OptiFine. The Shaders tab offers to add one; see [Resource packs and shaders](help:resource-packs-and-shaders).

## "PackWiz not found"

Downloaded releases include packwiz. If you are running from source, or packwiz lives elsewhere, use **Locate packwiz manually** in Settings. The app looks, in order: the location set in Settings, the pack folder, the app's folder, the app's resources folder, the folder it was started from, and finally your system `PATH`.

## Push rejected, or asked for a token again

- Your token has **expired** or been revoked. Create a new one; see [Setting up GitHub](help:github-setup).
- The token cannot reach this repository. Check it was given access to it, with **Contents** set to **Read and write**.

## "Sync Required"

GitHub has changes you do not have yet. Choose **Pull & Sync**, then push again. See [Pushing and pulling](help:pushing-and-pulling).

## "Modrinth is rate limiting requests"

Modrinth limits how many requests one computer can make in a short time. Wait a minute and try again.

## A player's install fails its checksum check

A file changed after it was added. For a direct download link, use **Fetch again** on its row, then push. If you edited `.pw.toml` files by hand, run `packwiz refresh` in the pack folder so `index.toml` matches them.

## Changing the Minecraft version or mod loader

The app cannot change these after a pack is created. packwiz's command line can (`packwiz migrate`), or you can start a new pack and import the old one's modlist.

## Still stuck?

Check the [help pages online](https://protracker.cwhit.net/p/packwiz-gui/docs), or [report the problem](https://protracker.cwhit.net/p/packwiz-gui) on the project's tracker. Say which version of PackWiz GUI you use (it is in **Settings**, under **About**) and what you were doing when it went wrong.
