# Getting the pack to players

The recommended way to play a packwiz pack is **packwiz-installer**. It runs every time a player starts the game, downloads whatever changed since last time, and leaves everything else alone. Once a player is set up, they get every update you push without doing anything.

## Your pack's link

packwiz-installer needs the address of your pack's `pack.toml` on GitHub. Your pack's link, and the commands below with it filled in, are here:

<!-- share-card -->

- Players should use your **main** branch. Testers can use a test branch's link instead; see [Branches](help:branches).
- Players get what is **pushed** to GitHub, not what is on your computer.
- GitHub can take up to **5 minutes** to serve a new push.
- The repository must be **public**. A private one gives a "not found" error.

## Setting up Prism Launcher

Do this once, then share the result with your players. You do not need to launch the instance to set it up.

Still on MultiMC? packwiz-installer works there too; [packwiz's own guide](https://packwiz.infra.link/tutorials/installing/packwiz-installer/) is written for it. The process should be similar, but the steps below have only been tested in Prism.

1. Create a new instance with the same **Minecraft version** and **mod loader** as your pack.
2. Download `packwiz-installer-bootstrap.jar` from its [releases page](https://github.com/packwiz/packwiz-installer-bootstrap/releases).
3. Open the instance's folder from Prism, and put the jar in its `minecraft` folder. Prism creates this folder with the instance, so it is there even before the first launch.
4. Open **Edit Instance**, then **Settings**, then **Custom commands**, and tick **Custom Commands**.
5. Paste the **pre-launch command** from your pack's link above.

## Sharing the instance

In Prism, use **Export Instance** to save the instance as a `.zip`. Players import that zip into their own Prism Launcher, and it updates itself from then on.

You can export **before launching the instance even once**, and it is usually the better choice. The zip then holds little more than the instance settings and the bootstrap jar, so it stays small enough to share on Discord and other places with upload limits. Nothing is missing: on a player's first launch, Prism downloads Minecraft and the mod loader, and packwiz-installer downloads your mods, resource packs and shaders.

Prism also creates empty folders inside `minecraft`, such as `mods`, `resourcepacks`, `shaderpacks`, `texturepacks`, `screenshots` and `saves`. You can untick them in the export window: they are empty, and are filled in on each player's computer.

## Testing it

It is still worth launching the pack once yourself to check everything installs and starts. Export first, then launch to test: a launched instance holds every downloaded file, and exporting it afterwards makes the zip far larger, unless you leave those files out when exporting.

On launch, packwiz-installer downloads the pack, then Minecraft starts. If something is wrong, fix it in the app, push, and launch again; the instance picks up the change without being exported again.

## Running a server

On the server, put `packwiz-installer-bootstrap.jar` in the server folder and run the **server command** from your pack's link above before starting the server:

```
java -jar packwiz-installer-bootstrap.jar -g -s server <your pack link>
```

`-g` runs it without a window, and `-s server` downloads only the files meant for servers. That is why each file's side matters; see [File settings](help:file-settings).

## Other ways to share

packwiz can also export the pack in formats other launchers import directly:

- **Modrinth** (`.mrpack`), with `packwiz modrinth export`.
- **CurseForge** (`.zip`), with `packwiz curseforge export`.

These are snapshots that do not update themselves. The app cannot create them yet, so for now they need packwiz's command line.
