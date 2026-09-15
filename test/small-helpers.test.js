import { describe, it, expect } from 'vitest'
import { buildUserAgent, getUserAgent, setUserAgent } from '../src/main/userAgent.js'
import { bump } from '../src/renderer/src/lib/version.js'

describe('buildUserAgent', () => {
  it('identifies the project and gives a contact URL', () => {
    expect(
      buildUserAgent({ version: '1.2.0', homepage: 'https://github.com/caw232000/packwiz-gui' })
    ).toBe('caw232000/packwiz-gui/1.2.0 (+https://github.com/caw232000/packwiz-gui)')
  })

  it('copes with a .git suffix', () => {
    expect(buildUserAgent({ version: '1.0.0', homepage: 'https://github.com/a/b.git' })).toBe(
      'a/b/1.0.0 (+https://github.com/a/b.git)'
    )
  })

  it('falls back to a generic name without a homepage', () => {
    expect(buildUserAgent({ version: '1.0.0' })).toBe('packwiz-gui/1.0.0')
  })

  it('can be set once and read back', () => {
    const before = getUserAgent()
    setUserAgent('test/agent')
    expect(getUserAgent()).toBe('test/agent')
    setUserAgent('')
    expect(getUserAgent()).toBe('test/agent')
    setUserAgent(before)
  })
})

describe('bump', () => {
  it('bumps each level and resets the lower ones', () => {
    expect(bump('1.2.3', 'patch')).toBe('1.2.4')
    expect(bump('1.2.3', 'minor')).toBe('1.3.0')
    expect(bump('1.2.3', 'major')).toBe('2.0.0')
  })

  it('trims whitespace', () => {
    expect(bump(' 0.9.9 ', 'patch')).toBe('0.9.10')
  })

  it('refuses versions it cannot bump safely', () => {
    expect(bump('1.2', 'patch')).toBe(null)
    expect(bump('1.2.3-beta', 'patch')).toBe(null)
    expect(bump('v1.2.3', 'patch')).toBe(null)
    expect(bump('', 'patch')).toBe(null)
    expect(bump(null, 'patch')).toBe(null)
  })
})
