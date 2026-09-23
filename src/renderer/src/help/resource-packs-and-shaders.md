# Resource packs and shaders

Resource packs and shaders each have their own tab, and work much like mods: search, add, update and remove them the same way.

## Client only by default

Resource packs and shaders only ever run on players' computers, never on a server. packwiz marks them for both sides, because Modrinth and CurseForge do not say otherwise, so the app switches new ones to **client** for you. Servers then do not download files they cannot use.

You can change this for any file from its Side badge. See [File settings](help:file-settings).

## Shaders need a shader loader

A shader pack does nothing on its own. It needs a shader loader mod in the pack:

- **Iris** on Fabric, Quilt and NeoForge.
- **Oculus** on Forge.
- **OptiFine**, which the app recognises if you add it by link, but cannot offer, as it is not on Modrinth.

When the Shaders tab has shaders but the pack has none of these, it says so and offers to add the right one, provided Modrinth has a build for your Minecraft version and loader. The loader's own requirements, such as Sodium for Iris, are listed first, as with any other add.

## Resource pack dependencies

Some resource packs list other resource packs as requirements, even when they work fine without them. When you add one, you can untick those. See [Adding content](help:adding-content).
