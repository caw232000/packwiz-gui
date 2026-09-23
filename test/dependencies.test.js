import { describe, it, expect } from 'vitest'
import {
  dependencyNoun,
  dependencySelection,
  installPlan,
  isOptionalDependency
} from '../src/renderer/src/lib/dependencies.js'

// Shaped like the real case: Fresh Animations Extensions (R) needs Fresh
// Animations (FA, a resource pack), which needs two mods. R also needs another
// resource pack, X.
const dep = (projectId, projectType, requiredBy) => ({
  projectId,
  projectType,
  requiredBy,
  title: `Project ${projectId}`
})
const DEPS = [
  dep('FA', 'resourcepack', 'R'),
  dep('X', 'resourcepack', 'R'),
  dep('EMF', 'mod', 'FA'),
  dep('ETF', 'mod', 'FA')
]
const steps = (plan) => plan.map((s) => `${s.projectId}${s.withDependencies ? '+' : ''}`)

describe('isOptionalDependency', () => {
  it('lets resource packs be left out, and nothing else', () => {
    expect(isOptionalDependency(dep('a', 'resourcepack', 'R'))).toBe(true)
    expect(isOptionalDependency(dep('a', 'mod', 'R'))).toBe(false)
    expect(isOptionalDependency(dep('a', 'shader', 'R'))).toBe(false)
    expect(isOptionalDependency(dep('a', null, 'R'))).toBe(false)
  })
})

describe('dependencyNoun', () => {
  it('names a list by its type, or generically when mixed', () => {
    expect(dependencyNoun([dep('a', 'resourcepack'), dep('b', 'resourcepack')])).toBe(
      'resource packs'
    )
    expect(dependencyNoun([dep('a', 'mod')])).toBe('mods')
    expect(dependencyNoun(DEPS)).toBe('dependencies')
    expect(dependencyNoun([dep('a', null)])).toBe('dependencies')
  })
})

describe('dependencySelection', () => {
  it('includes everything by default', () => {
    expect([...dependencySelection(DEPS, 'R').values()].every(Boolean)).toBe(true)
  })

  it('leaves out what depended only on an unticked resource pack', () => {
    const sel = dependencySelection(DEPS, 'R', new Set(['FA']))
    expect(sel.get('FA')).toBe(false)
    expect(sel.get('EMF')).toBe(false)
    expect(sel.get('ETF')).toBe(false)
    expect(sel.get('X')).toBe(true)
  })

  it('never leaves out a mod, even if asked to', () => {
    expect(dependencySelection(DEPS, 'R', new Set(['EMF'])).get('EMF')).toBe(true)
  })
})

describe('installPlan', () => {
  it('lets packwiz do everything when nothing is left out', () => {
    expect(installPlan(DEPS, 'R')).toBeNull()
    expect(installPlan(DEPS, 'R', new Set(['EMF']))).toBeNull()
  })

  it('adds the remaining top-level dependencies with their own dependencies', () => {
    expect(steps(installPlan(DEPS, 'R', new Set(['X'])))).toEqual(['FA+'])
    expect(steps(installPlan(DEPS, 'R', new Set(['FA'])))).toEqual(['X+'])
  })

  it('adds nothing but the project when every optional dependency is left out', () => {
    expect(installPlan(DEPS, 'R', new Set(['FA', 'X']))).toEqual([])
  })

  it('opens up a dependency when something below it is left out', () => {
    const nested = [...DEPS, dep('Y', 'resourcepack', 'FA')]
    expect(steps(installPlan(nested, 'R', new Set(['Y'])))).toEqual(['FA', 'EMF+', 'ETF+', 'X+'])
  })

  it('treats a dependency whose parent is not listed as top-level', () => {
    const orphan = [dep('Z', 'resourcepack', 'gone'), dep('X', 'resourcepack', 'R')]
    expect(steps(installPlan(orphan, 'R', new Set(['X'])))).toEqual(['Z+'])
  })

  it('carries titles, so failures can be reported by name', () => {
    expect(installPlan(DEPS, 'R', new Set(['X']))[0].title).toBe('Project FA')
  })
})
