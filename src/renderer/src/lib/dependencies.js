/**
 * Choosing which dependencies to install alongside a Modrinth project.
 *
 * Modrinth marks dependencies as "required", but a resource pack that depends
 * on another resource pack usually works without it, so those can be left
 * out. Anything else - a mod a resource pack needs to render, say - is always
 * installed.
 *
 * The list comes from modrinth.requiredDependencies: each entry names the
 * project that pulled it in (requiredBy), and parents always come before the
 * things they depend on.
 */

export const TYPE_LABELS = {
  mod: 'Mod',
  resourcepack: 'Resource pack',
  shader: 'Shader',
  datapack: 'Data pack',
  plugin: 'Plugin'
}

const PLURALS = {
  mod: 'mods',
  resourcepack: 'resource packs',
  shader: 'shaders',
  datapack: 'data packs',
  plugin: 'plugins'
}

/** Whether the user may leave this dependency out. */
export const isOptionalDependency = (dep) => dep?.projectType === 'resourcepack'

/** What to call a list of dependencies: "resource packs" if all are, and so on. */
export function dependencyNoun(deps = []) {
  const types = new Set(deps.map((d) => d.projectType))
  if (types.size !== 1) return 'dependencies'
  return PLURALS[[...types][0]] || 'dependencies'
}

// The project each dependency hangs off, treating an unknown parent as the root.
function parentFinder(deps, rootId) {
  const ids = new Set(deps.map((d) => d.projectId))
  return (dep) => (ids.has(dep.requiredBy) ? dep.requiredBy : rootId)
}

/**
 * Which dependencies would be installed, as projectId -> boolean. A dependency
 * is out if it was unticked (and may be), or if what pulled it in is out.
 */
export function dependencySelection(deps = [], rootId, unticked = new Set()) {
  const parentOf = parentFinder(deps, rootId)
  const included = new Map()
  for (const dep of deps) {
    const parent = parentOf(dep)
    const parentIn = parent === rootId || included.get(parent) !== false
    const leftOut = isOptionalDependency(dep) && unticked.has(dep.projectId)
    included.set(dep.projectId, parentIn && !leftOut)
  }
  return included
}

/**
 * How to install the selection, or null when everything is included and
 * packwiz can add every dependency itself, exactly as it always has.
 *
 * Otherwise, the steps to run after adding the project without dependencies:
 * each included dependency, in order. A dependency whose whole subtree is
 * included is added with its dependencies, so packwiz still installs anything
 * this list missed; one with something left out below it is added without,
 * and its own chosen dependencies follow as steps of their own.
 */
export function installPlan(deps = [], rootId, unticked = new Set()) {
  const included = dependencySelection(deps, rootId, unticked)
  if ([...included.values()].every(Boolean)) return null

  const parentOf = parentFinder(deps, rootId)
  const childrenOf = (id) => deps.filter((d) => parentOf(d) === id)
  const wholeTreeIncluded = (id) =>
    childrenOf(id).every((c) => included.get(c.projectId) && wholeTreeIncluded(c.projectId))

  const steps = []
  const walk = (id) => {
    for (const child of childrenOf(id)) {
      if (!included.get(child.projectId)) continue
      if (wholeTreeIncluded(child.projectId)) {
        steps.push({ projectId: child.projectId, title: child.title, withDependencies: true })
      } else {
        steps.push({ projectId: child.projectId, title: child.title, withDependencies: false })
        walk(child.projectId)
      }
    }
  }
  walk(rootId)
  return steps
}
