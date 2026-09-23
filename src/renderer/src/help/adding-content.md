# Adding content

Open the tab for the kind of content you want (Mods, Resource Packs or Shaders) and choose the **Add** button at the top.

## Searching Modrinth

Type to search Modrinth. Results are filtered to what fits your pack:

- **Mods** match your Minecraft version and your mod loader. A Quilt pack also sees Fabric mods, since Quilt can run them.
- **Resource packs and shaders** match your Minecraft version only, as they do not depend on a mod loader.

Choose a result's name to preview it: screenshots, the full description, downloads, which sides it supports, its license and links.

**Add** installs the newest version that fits your pack. To pick an older one, open the version list on the result first.

## Dependencies

Many projects need others to work. packwiz installs a project's required dependencies along with it, so before anything is added the app lists what else is about to arrive.

- **Mods a project needs are always installed.** Without them, it will not load.
- **Resource packs a project depends on can be unticked.** They are often optional extras rather than real requirements. Unticking one also leaves out anything only it needed.

After adding, the app reports exactly what landed, which can include dependencies it could not list in advance.

## Adding by link

Paste a link into the search box instead of a search term:

- **Modrinth** links, for anything on Modrinth.
- **CurseForge** links. CurseForge cannot be searched from the app, because its search needs a key, but its links work.
- **Any other `http` or `https` link** to a file, such as a mod you host yourself. See [Direct download links](help:direct-downloads).

packwiz files each project by what it really is. A shader link pasted on the Mods tab still ends up on the Shaders tab, and the app tells you where it went.

## Importing a list

On the Mods tab, **Import List** installs every Modrinth and CurseForge link found in a block of text or a file, such as a modlist exported from Prism Launcher: select your instance, then **Export > Export list**, as TXT or HTML.

Projects already in your pack are skipped, and **Stop** halts the import after the current file.

## Removing content

The bin icon on a row removes that file from the pack. It asks first, and it does not remove dependencies that came with it.
