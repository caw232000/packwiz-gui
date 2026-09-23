# File settings: side and optional

Every file has two settings packwiz has no command for, so the app edits them for you. Open them with the sliders icon on a row, or by choosing the file's Side badge.

## Side

The side says where a file is installed:

- **Client and server**: everywhere. Most mods.
- **Client only**: players' computers only. Resource packs, shaders, minimaps and other visual or interface mods.
- **Server only**: servers only. Server administration mods, for example.

packwiz sets the side from the project's own information when the file is added. When that is wrong, override it here.

This matters when the pack is installed with packwiz-installer: a server installed with `-s server` gets server and both-side files only, and players get client and both-side files. See [Getting the pack to players](help:distributing).

Your choice survives updates. Removing a file and adding it again resets it to what packwiz picks.

## Optional

An optional file can be left out by players.

- **Players can choose not to install this file**: turns the option on.
- **Start switched on**: whether it is selected unless a player turns it off.
- **Description**: shown to players when they choose, such as "Better performance on low-end PCs".

How it plays out:

- **packwiz-installer** shows players a list of optional files to choose from.
- **Modrinth exports** mark the file as optional.
- **CurseForge exports** include it, switched off unless it starts switched on.

Optional files show an **Optional** badge in the list, or **Optional · off** when they start switched off.
