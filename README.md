# PackWiz GUI

A desktop app for [packwiz](https://packwiz.infra.link/), the Minecraft modpack
manager. Create a pack, find and add mods from Modrinth, keep them up to date,
and share the pack through GitHub without touching a terminal.

> **Unofficial.** PackWiz GUI is an independent project. It is not affiliated
> with, or endorsed by, Mojang Studios, Microsoft, Modrinth, CurseForge or the
> packwiz project. Minecraft is a trademark of Mojang Synergies AB.

## Download

Get the latest `PackWiz-GUI-Portable-<version>.exe` from the
[Releases page](https://github.com/caw232000/packwiz-gui/releases). It is a
portable app: no installer, and packwiz is bundled inside it. Each release also
lists SHA-256 checksums in `SHA256SUMS.txt`.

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

If you would rather not trust a prebuilt binary, [build it
yourself](#development) from this repository. Releases are built from the same
source by the [Release workflow](.github/workflows/release.yml).

## Features

- **Create a pack** - fills in every `packwiz init` option from a form, so the
  CLI never stops to ask a question.
- **Search and add** - search Modrinth from inside the app, automatically
  filtered to your pack's Minecraft version and mod loader. Adding installs the
  latest compatible version, or pick a specific one. CurseForge works by URL,
  since its search API needs a key.
- **Mod preview** - screenshots, the full description, downloads, followers,
  client/server support, license and project links for any search result.
- **Dependency preview** - packwiz installs a mod's required dependencies
  itself, so before adding anything the app shows what else is about to land
  in your pack, then reports what actually did.
- **Manage content** - mods, resource packs and shader packs in one list. Check
  for updates and apply them one at a time or all at once; pinned files are
  left alone.
- **Bulk import** - paste or load an exported modlist (for example from Prism
  Launcher) and install every Modrinth and CurseForge link in it.
- **GitHub sync** - see exactly which files a push will contain, bump the pack
  version, commit and push. Your personal access token is encrypted with the
  operating system's keychain and never written into `.git/config`.
- **Clone from GitHub** - set a pack up on another computer straight from the
  welcome screen.
- **Branches** - try a loadout on a `test` branch before everyone gets it, then
  merge it into `main` and push in one step, or open a pull request for review.

## Requirements

- **Git**, on your `PATH`, for the GitHub features.
- **An HTTPS GitHub remote and a token** for pushing, pulling and pull requests:
  a fine-grained personal access token with **Contents** and **Pull requests**
  set to **Read and write**. SSH remotes (`git@github.com:...`) are not
  supported by the in-app sign-in.
- **packwiz** is bundled with the Windows release. Otherwise the app looks for
  it in this order: a location you set in **Settings**, your modpack folder,
  the app's install folder, the app's `resources` folder, the current working
  directory, then your `PATH`.

### Platform support

Windows only. macOS and Linux builds are not provided. Running from source on
those systems may work with packwiz on your `PATH`, but it is untested.

## Development

You need [Node.js](https://nodejs.org/) 22.12 or newer and Git.

```bash
npm install
```

### packwiz

packwiz publishes no GitHub releases, so the build compiles a pinned commit
from source. With [Go](https://go.dev/dl/) installed:

```bash
npm run fetch-packwiz
```

Without Go, download a packwiz build from the
[packwiz Actions page](https://github.com/packwiz/packwiz/actions) and save it
as `packwiz.exe` in the project root. The binary is never committed.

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

`build:win` fetches packwiz first if it is missing. It also collects the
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
   pinned commit, packages the portable app and creates a **draft** GitHub
   release with checksums. Review the notes, then publish it.

### Project layout

| Path                      | Role                                                 |
| ------------------------- | ---------------------------------------------------- |
| `src/main/index.js`       | Electron entry point, window and context menu        |
| `src/main/handlers.js`    | Every IPC handler: packwiz, git, files and config    |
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

## Security

Please report vulnerabilities privately - see [SECURITY.md](SECURITY.md).

## Contributing

Issues and pull requests are welcome. Before opening a pull request, run
`npm run lint` and `npm test`. CI runs both, plus a build, on every pull
request.

## AI assistance

This project was developed with help from AI. Much of the code,
the test suite and this documentation were written with
assistance from an LLM agent, working under the maintainer's direction.
Changes were tested in the running app, and CI runs the lint checks
and test suite on every change - but if you spot something wrong,
please open an issue.

## License

[MIT](LICENSE). PackWiz GUI redistributes packwiz, Electron and several
JavaScript libraries; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
