# Creating or opening a pack

The welcome screen offers three ways in.

## Open a folder

Choose **Open Modpack Folder** and pick a folder that already contains a `pack.toml`. The app opens it straight away.

If the folder has no `pack.toml`, the app offers to create a new pack there instead.

## Create a new pack

After opening an empty folder, fill in the form:

- **Modpack name**: shown to players in launchers and in packwiz-installer.
- **Author**: optional.
- **Pack version**: for example `1.0.0`. Use three numbers if you want the version bump buttons on the GitHub tab to work.
- **Minecraft version**: for example `1.21.1`.
- **Mod loader**: Fabric, Forge, NeoForge, Quilt, LiteLoader or none (vanilla).
- **Loader version**: leave it blank to use the latest one for your Minecraft version.

The Minecraft version and mod loader decide what search offers you, so choose them first. The app cannot change them later; see [Troubleshooting](help:troubleshooting) if you need to.

## Clone a pack from GitHub

Choose **Clone from GitHub** to set up a pack that already lives on GitHub, for example on a second computer.

- **Repository URL**: the `https://github.com/...` address of the repository.
- **Save into**: the folder the pack is downloaded into. A new folder named after the repository is created inside it.
- **Branch**: leave it blank for the repository's default branch.

A private repository needs a GitHub token first; the clone screen asks for one if it does. See [Setting up GitHub](help:github-setup).

## Settings for an open pack

The **Settings** tab lets you:

- Change the pack's **name**, **version** and **author**, then **Save Configuration**. **Reload From Disk** picks up changes made outside the app.
- **Reveal** the pack folder in your file manager, or **Switch Project** to open another one.
- See whether packwiz was found. Downloaded releases include packwiz; if yours is elsewhere, use **Locate packwiz manually**.
