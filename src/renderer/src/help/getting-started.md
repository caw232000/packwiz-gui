# Getting started

PackWiz GUI is a desktop app for building a Minecraft modpack with [packwiz](https://packwiz.infra.link/), sharing it through GitHub, and keeping everyone who plays it up to date.

## What packwiz is

packwiz describes a modpack as a folder of small text files instead of a folder of mod jars. Each mod, resource pack or shader gets a `.pw.toml` file that says where to download it from and how to check the download is genuine.

- `pack.toml` holds the pack's name, version, Minecraft version and mod loader.
- `index.toml` lists every file in the pack with a checksum, so nothing can be swapped out unnoticed.
- `mods/`, `resourcepacks/` and `shaderpacks/` hold one `.pw.toml` per file.

Because the files are small text, the whole pack fits comfortably in a GitHub repository, and every change shows up as a readable difference.

## What this app does for you

You never have to run packwiz yourself. The app runs it for you, answers its questions from the options you picked, and keeps `index.toml` up to date.

- **Build the pack**: search Modrinth, paste Modrinth or CurseForge links, or add files you host yourself.
- **Maintain it**: check for updates, pin versions, and choose which side each file installs on.
- **Share it**: push to GitHub, work on a test branch, and promote it when it is ready.
- **Hand it to players**: copy the link and launcher command players use to install and update the pack.

## Finding your way around

- **Mods**, **Resource Packs** and **Shaders**: one tab for each kind of content, each with its own search, updates and list.
- **GitHub & Branches**: push, pull, switch branches, promote a branch and open pull requests.
- **Settings**: the pack's name, version and author, the open folder, and where packwiz is installed.
- **Help**: these articles.

Buttons marked **(i)** around the app give a short answer to "what does this do?" and link to the article with the full story.

## Next steps

- New pack: [Creating or opening a pack](help:creating-a-pack)
- Filling it: [Adding content](help:adding-content)
- Sharing it: [Setting up GitHub](help:github-setup), then [Getting the pack to players](help:distributing)
