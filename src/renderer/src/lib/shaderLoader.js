/**
 * Shader packs do nothing without a shader loader mod, and packwiz neither adds
 * one nor warns. These are the loaders the app recognises and can offer.
 *
 * Iris runs on Fabric, Quilt and NeoForge; Oculus is its port to Forge.
 * OptiFine also loads shaders, but it is not on Modrinth, so it can only be
 * recognised, never offered.
 */
export const SHADER_LOADERS = {
  iris: { name: 'Iris', slug: 'iris', projectId: 'YL57xq9U' },
  oculus: { name: 'Oculus', slug: 'oculus', projectId: 'GchcoXML' }
}

const KNOWN = Object.values(SHADER_LOADERS)

/** Whether the pack already has a mod that can load shaders. */
export function hasShaderLoader(mods = []) {
  return mods.some(
    (m) =>
      m.kind === 'mod' &&
      (KNOWN.some((l) => l.projectId === m.projectId || l.slug === m.slug) ||
        /optifine|optifabric/i.test(`${m.name || ''} ${m.jarFile || ''}`))
  )
}

/** The shader loader to offer for a pack's mod loader, or null when none fits. */
export function suggestedShaderLoader(packLoader) {
  if (packLoader === 'forge') return SHADER_LOADERS.oculus
  if (['fabric', 'quilt', 'neoforge'].includes(packLoader)) return SHADER_LOADERS.iris
  return null
}
