# PackWiz GUI

A desktop app for [packwiz](https://packwiz.infra.link/), the Minecraft modpack
manager. Create a pack, find and add mods from Modrinth, keep them up to date,
and share the pack through GitHub without touching a terminal.

> **Unofficial.** PackWiz GUI is an independent project. It is not affiliated
> with, or endorsed by, Mojang Studios, Microsoft, Modrinth, CurseForge or the
> packwiz project. Minecraft is a trademark of Mojang Synergies AB.

## Download

Get the latest release from the
[Releases page](https://github.com/caw232000/packwiz-gui/releases):

- **Windows 10 or 11 (64-bit):** `PackWiz-GUI-Portable-<version>.exe`, a
  portable app with no installer.
- **macOS 13 Ventura or later (Apple Silicon):**
  `PackWiz-GUI-<version>-mac-arm64.dmg`, or the `.zip` of the same app.

packwiz is bundled inside both. Each release also lists SHA-256 checksums in
`SHA256SUMS.txt`.

There is no automatic updater. To update, download the newest release from the
same page.

### "Windows protected your PC"

The app is **not code-signed**, so Windows SmartScreen warns about it the first
time you run it. Signing needs either a paid certificate or a free open-source
signing programme, and those programmes only accept established, published
projects.

To run it anyway:

1. Click **More info** in the SmartScreen dialog.
2. Click **Run anyway**.

### "Apple could not verify" on macOS

The Mac app is not signed with an Apple Developer ID or notarized, so macOS
blocks it the first time you open it. To run it anyway:

1. Open the app, then click **Done** in the warning.
2. Open **System Settings > Privacy & Security** and click **Open Anyway** next
   to the message about PackWiz GUI.
3. Confirm with **Open Anyway**.

If you would rather not trust a prebuilt binary, [build it
yourself](#development) from this repository. Releases are built from the same
source by the [Release workflow](.github/workflows/release.yml).

## Features

- **Create a pack** - fills in every `packwiz init` option from a form, so the
  CLI never stops to ask a question.
- **Search and add** - search Modrinth for mods, resource packs and shaders
  from inside the app, automatically filtered to your pack's Minecraft version
  (and, for mods, its loader). Adding installs the latest compatible version,
  or pick a specific one. CurseForge works by URL, since its search API needs a
  key.
- **Mod preview** - screenshots, the full description, downloads, followers,
  client/server support, license and project links for any search result.
- **Dependency preview** - packwiz installs a mod's required dependencies
  itself, so before adding anything the app shows what else is about to land
  in your pack, then reports what actually did.
- **Manage content** - mods, resource packs and shaders each have their own
  tab. Check for updates and apply them one at a time or all at once; pinned
  files are left alone. Resource packs and shaders are set to install on
  clients only, since servers never use them.
- **Shader loader check** - shaders do nothing without Iris, Oculus or
  OptiFine. The Shaders tab says when the pack has none, and offers to add the
  right one when Modrinth has a build for your pack.
- **Direct download links** - add a mod, resource pack or shader you host
  yourself from any http or https link, with its own name and side. These carry no update information, so
  a fetch-again button picks up a new build at the same link and keeps the side
  and optional settings.
- **File settings** - mark a mod, resource pack or shader as optional, with a
  description and whether it starts switched on; packwiz-installer lets players
  choose, and Modrinth and CurseForge exports carry the setting. The same
  dialog overrides the client/server/both side a file installs on, for when the
  one Modrinth or CurseForge supplied is wrong.
- **Bulk import** - paste or load an exported modlist (for example from Prism
  Launcher) and install every Modrinth and CurseForge link in it.
- **GitHub sync** - see exactly which files a push will contain, bump the pack
  version, commit and push. Your personal access token is encrypted with the
  operating system's keychain and never written into `.git/config`.
- **Clone from GitHub** - set a pack up on another computer straight from the
  welcome screen.
- **Branches** - try a loadout on a `test` branch before everyone gets it, then
  merge it into `main` and push in one step, or open a pull request for review.
- **Share card** - the link players install your pack from, with the Prism
  Launcher and server commands ready to copy, and a check that the link
  actually serves your pack.
- **Built-in help** - a Help tab with short guides from first pack to sharing
  it, and (i) buttons beside the trickier settings.

## Requirements

- **Git**, on your `PATH`, for the GitHub features. On macOS, install Apple's
  Command Line Tools with `xcode-select --install` if `git` is not already
  there.
- **An HTTPS GitHub remote and a token** for pushing, pulling and pull requests:
  a fine-grained personal access token with **Contents** and **Pull requests**
  set to **Read and write**. SSH remotes (`git@github.com:...`) are not
  supported by the in-app sign-in.
- **packwiz** is bundled with the Windows and macOS releases. Otherwise the app
  looks for it in this order: a location you set in **Settings**, your modpack folder,
  the app's install folder, the app's `resources` folder, the current working
  directory, then your `PATH`.

### Platform support

Releases are built for Windows and for Apple Silicon Macs. Intel Macs can build
from source with `npm run build:mac` (see [Development](#development)). Linux is
untested, but running from source may work with packwiz on your `PATH`.

## Development

You need [Node.js](https://nodejs.org/) 22.12 or newer and Git.

```bash
npm install
```

### packwiz

packwiz publishes no GitHub releases, so the build compiles a pinned commit
from source for the machine you are on. With [Go](https://go.dev/dl/) installed:

```bash
npm run fetch-packwiz
```

Set `PACKWIZ_TARGET` (for example `windows/amd64`) to build for another
platform. Without Go, download a packwiz build from the
[packwiz Actions page](https://github.com/packwiz/packwiz/actions) and save it
in the project root as `packwiz.exe` (Windows) or `packwiz` (macOS). The binary
is never committed.

> **Electron install note:** on newer Node and npm versions Electron's install
> step can stop partway, and `npm run dev` then fails with
> `Error: Electron uninstall`. On macOS, unpack the downloaded Electron zip
> yourself:
>
> ```bash
> rm -rf node_modules/electron/dist && ditto -x -k ~/Library/Caches/electron/electron-v*-darwin-*.zip node_modules/electron/dist && printf 'Electron.app/Contents/MacOS/Electron' > node_modules/electron/path.txt
> ```

### Run, test, build

```bash
npm run dev
```

```bash
npm test
```

```bash
npm run lint
```

```bash
npm run build:win
```

```bash
npm run build:mac
```

`build:mac` makes a `.dmg` and `.zip` in `dist/` for the Mac's own architecture.
The app is not notarized, so a copy opened on another Mac needs the
[Open Anyway](#apple-could-not-verify-on-macos) step.

Both build scripts fetch packwiz first if it is missing. They also collect the
licenses of the Go modules compiled into packwiz, which needs Go; a build made
without Go is marked as not for redistribution.

> **Windows build note:** electron-builder needs permission to create symbolic
> links while it unpacks its code-signing tools. If `build:win` fails with
> `Cannot create symbolic link ... A required privilege is not held by the
client`, turn on **Developer Mode** (Settings > System > For developers) or
> run the build once from an elevated terminal, then delete
> `%LOCALAPPDATA%\electron-builder\Cache\winCodeSign` and retry.

### Releasing

1. Update `version` in `package.json` and push the change.
2. Push a matching tag, for example `v1.0.0`.
3. The [Release workflow](.github/workflows/release.yml) builds packwiz from its
   pinned commit, packages the Windows portable app and the macOS `.dmg` and
   `.zip`, then creates one **draft** GitHub release with all of them and their
   checksums. Review the notes, then publish it.

### Project layout

| Path                      | Role                                                 |
| ------------------------- | ---------------------------------------------------- |
| `src/main/index.js`       | Electron entry point, window and context menu        |
| `src/main/handlers.js`    | Every IPC handler: packwiz, git, files and config    |
| `src/main/modFile.js`     | Edits to a .pw.toml packwiz has no command for       |
| `src/main/git.js`         | Clone, branch, delete and merge operations           |
| `src/main/github.js`      | GitHub REST client, used for pull requests           |
| `src/main/modrinth.js`    | Modrinth API client: search, versions, dependencies  |
| `src/main/credentials.js` | Encrypted GitHub token storage                       |
| `src/main/redaction.js`   | Keeps tokens out of error messages and git config    |
| `src/main/userAgent.js`   | The User-Agent sent to Modrinth and GitHub           |
| `src/preload/index.js`    | The `contextBridge` API exposed to the renderer      |
| `src/shared/`             | URL and input validation used by both processes      |
| `src/renderer/src/`       | React UI                                             |
| `scripts/`                | packwiz fetch, icon generator and license collection |
| `test/`                   | Vitest suites                                        |

The renderer has no direct filesystem, process or network access: its Content
Security Policy sets `connect-src 'none'`, and every privileged action goes
through a named IPC handler. packwiz runs through `execFile` with an argument
array, never a shell, so mod URLs and file names cannot inject commands.

## Help and feedback

The project's page on the tracker is the place for everything after
installing:

- [Help pages](https://protracker.cwhit.net/p/packwiz-gui/docs) - how-tos,
  alongside the guides in the app's Help tab.
- [What's new](https://protracker.cwhit.net/p/packwiz-gui/changelog) - what
  each release changed.
- [Report a problem or suggest something](https://protracker.cwhit.net/p/packwiz-gui) -
  see what is already reported or planned, and add to it. Submissions are
  private until reviewed, so this is also the place for security problems.

The app links to all three from its Help tab and Settings.

## Contributing

Pull requests are welcome. For anything beyond a small fix, start with an item
on the [tracker](https://protracker.cwhit.net/p/packwiz-gui) so the change can
be agreed first. Before opening a pull request, run `npm run lint` and
`npm test`. CI runs both, plus a build, on every pull request.

## AI assistance

This project was developed with help from AI. Much of the code,
the test suite and this documentation were written with
assistance from an LLM agent, working under the maintainer's direction.
Changes were tested in the running app, and CI runs the lint checks
and test suite on every change - but if you spot something wrong,
please [report it on the tracker](https://protracker.cwhit.net/p/packwiz-gui).

## License

[MIT](LICENSE). PackWiz GUI redistributes packwiz, Electron and several
JavaScript libraries; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
