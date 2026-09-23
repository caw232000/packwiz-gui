import { describe, it, expect } from 'vitest'
import {
  SHADER_LOADERS,
  hasShaderLoader,
  suggestedShaderLoader
} from '../src/renderer/src/lib/shaderLoader.js'

const mod = (fields) => ({ kind: 'mod', slug: 'x', name: 'X', projectId: null, ...fields })

describe('hasShaderLoader', () => {
  it('recognises Iris and Oculus by Modrinth id, whatever the file is called', () => {
    expect(hasShaderLoader([mod({ slug: 'renamed', projectId: 'YL57xq9U' })])).toBe(true)
    expect(hasShaderLoader([mod({ slug: 'renamed', projectId: 'GchcoXML' })])).toBe(true)
  })

  it('recognises them by file name when added another way', () => {
    expect(hasShaderLoader([mod({ slug: 'iris' })])).toBe(true)
    expect(hasShaderLoader([mod({ slug: 'oculus' })])).toBe(true)
  })

  it('recognises OptiFine and OptiFabric by name or jar, since neither is on Modrinth', () => {
    expect(hasShaderLoader([mod({ name: 'OptiFine HD U I6' })])).toBe(true)
    expect(hasShaderLoader([mod({ jarFile: 'OptiFabric-v1.14.3.jar' })])).toBe(true)
  })

  it('ignores anything that is not a mod', () => {
    expect(hasShaderLoader([{ kind: 'resourcepack', slug: 'iris', name: 'Iris textures' }])).toBe(
      false
    )
    expect(hasShaderLoader([{ kind: 'shaderpack', slug: 'optifine-style', name: 'x' }])).toBe(false)
  })

  it('is false for a pack without one', () => {
    expect(hasShaderLoader([mod({ slug: 'sodium', projectId: 'AANobbMI' })])).toBe(false)
    expect(hasShaderLoader([])).toBe(false)
    expect(hasShaderLoader()).toBe(false)
  })
})

describe('suggestedShaderLoader', () => {
  it('offers Iris where it runs natively, and Oculus on Forge', () => {
    expect(suggestedShaderLoader('fabric')).toBe(SHADER_LOADERS.iris)
    expect(suggestedShaderLoader('quilt')).toBe(SHADER_LOADERS.iris)
    expect(suggestedShaderLoader('neoforge')).toBe(SHADER_LOADERS.iris)
    expect(suggestedShaderLoader('forge')).toBe(SHADER_LOADERS.oculus)
  })

  it('offers nothing without a mod loader to run on', () => {
    expect(suggestedShaderLoader(null)).toBeNull()
    expect(suggestedShaderLoader('liteloader')).toBeNull()
  })
})
