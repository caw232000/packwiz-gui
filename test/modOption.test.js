import { describe, it, expect } from 'vitest'
import * as TOML from '@iarna/toml'
import { readModOption, setModOption } from '../src/main/modOption.js'
import { OPTION_DESCRIPTION_MAX } from '../src/shared/contentSources.js'

// Written by packwiz itself: packwiz modrinth add sodium.
const SODIUM =
  [
    'name = "Sodium"',
    'filename = "sodium-fabric-0.8.13+mc1.21.1.jar"',
    'side = "client"',
    '',
    '[download]',
    'url = "https://cdn.modrinth.com/data/AANobbMI/versions/SMxNOGZ6/sodium-fabric-0.8.13%2Bmc1.21.1.jar"',
    'hash-format = "sha512"',
    'hash = "8614a374593698069a80ac74de8cd9c28f3928d16819a0e0d6320b538e823f7e54e8be06d5ea5a9c268beb0e02073209d1f831a02dede851588b972367680853"',
    '',
    '[update]',
    '[update.modrinth]',
    'mod-id = "AANobbMI"',
    'version = "SMxNOGZ6"'
  ].join('\n') + '\n'

describe('setModOption', () => {
  it('appends the table the way packwiz writes it', () => {
    expect(setModOption(SODIUM, { optional: true })).toBe(SODIUM + '\n[option]\noptional = true\n')
  })

  it('writes the description and default only when set', () => {
    expect(
      setModOption(SODIUM, { optional: true, default: true, description: 'Faster rendering' })
    ).toBe(
      SODIUM + '\n[option]\noptional = true\ndescription = "Faster rendering"\ndefault = true\n'
    )
  })

  it('replaces an existing table instead of adding a second', () => {
    const once = setModOption(SODIUM, { optional: true, description: 'First' })
    expect(setModOption(once, { optional: true, default: true })).toBe(
      setModOption(SODIUM, { optional: true, default: true })
    )
  })

  it('removes the table, restoring the original file, when not optional', () => {
    const optional = setModOption(SODIUM, { optional: true, description: 'Gone soon' })
    expect(setModOption(optional, { optional: false, description: 'ignored' })).toBe(SODIUM)
  })

  it('moves a hand-placed table without disturbing the tables after it', () => {
    const handEdited = SODIUM.replace(
      '[update]',
      '[option] # added by hand\noptional = true\ndefault = true\n\n[update]'
    )
    const result = TOML.parse(setModOption(handEdited, { optional: true }))
    expect(result.option).toEqual({ optional: true })
    expect(result.update.modrinth.version).toBe('SMxNOGZ6')
  })

  it('escapes quotes and backslashes and keeps the description to one line', () => {
    const text = setModOption(SODIUM, {
      optional: true,
      description: '  Say "hi" \\ then\nnew line\ttab  '
    })
    expect(TOML.parse(text).option.description).toBe('Say "hi" \\ then new line tab')
  })

  it('caps the description length', () => {
    const text = setModOption(SODIUM, { optional: true, description: 'x'.repeat(2000) })
    expect(TOML.parse(text).option.description).toHaveLength(OPTION_DESCRIPTION_MAX)
  })

  it('keeps CRLF line endings', () => {
    const crlf = SODIUM.replace(/\n/g, '\r\n')
    expect(setModOption(crlf, { optional: true })).toBe(
      crlf + '\r\n[option]\r\noptional = true\r\n'
    )
  })

  it('refuses a layout it cannot edit safely', () => {
    const dotted = 'option.optional = true\n' + SODIUM
    expect(() => setModOption(dotted, { optional: true, default: true })).toThrow(/by hand/)
  })

  it('refuses invalid TOML', () => {
    expect(() => setModOption('name = ', { optional: true })).toThrow(/not valid TOML/)
  })
})

describe('readModOption', () => {
  it('is null for files that are not optional', () => {
    expect(readModOption(TOML.parse(SODIUM))).toBeNull()
    expect(readModOption({ option: { optional: false, default: true } })).toBeNull()
    expect(readModOption(undefined)).toBeNull()
  })

  it('reads the flag, default and description', () => {
    expect(
      readModOption(
        TOML.parse(setModOption(SODIUM, { optional: true, default: true, description: 'Hi' }))
      )
    ).toEqual({ optional: true, default: true, description: 'Hi' })
    expect(readModOption({ option: { optional: true } })).toEqual({
      optional: true,
      default: false,
      description: ''
    })
  })
})
