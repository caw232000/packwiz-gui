import { describe, it, expect, afterAll } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import {
  parseGoVersionM,
  escapeModulePath,
  findModuleLicenses,
  renderGoLicenses
} from '../scripts/go-licenses.mjs'

const SAMPLE = [
  'C:\\build\\packwiz.exe: go1.23.4',
  '\tpath\tgithub.com/packwiz/packwiz',
  '\tmod\tgithub.com/packwiz/packwiz\tv0.0.0-20260906154125-ef87d964f8cb\th1:aaa=',
  '\tdep\tgithub.com/BurntSushi/toml\tv1.3.2\th1:bbb=',
  '\tdep\tgolang.org/x/sys\tv0.20.0\th1:ccc=',
  '\t=>\tgolang.org/x/sys\tv0.21.0\th1:ddd=',
  '\tbuild\t-trimpath=true',
  '\tbuild\tGOOS=windows'
].join('\r\n')

const temps = []
afterAll(() => temps.forEach((d) => fs.rmSync(d, { recursive: true, force: true })))

describe('parseGoVersionM', () => {
  it('lists the main module and dependencies, applying replacements', () => {
    expect(parseGoVersionM(SAMPLE)).toEqual([
      {
        path: 'github.com/packwiz/packwiz',
        version: 'v0.0.0-20260906154125-ef87d964f8cb',
        main: true
      },
      { path: 'github.com/BurntSushi/toml', version: 'v1.3.2', main: false },
      { path: 'golang.org/x/sys', version: 'v0.21.0', main: false }
    ])
  })

  it('returns nothing for unrelated output', () => {
    expect(parseGoVersionM('go: not a Go binary')).toEqual([])
  })
})

describe('escapeModulePath', () => {
  it('matches how the module cache stores uppercase letters', () => {
    expect(escapeModulePath('github.com/BurntSushi/toml')).toBe('github.com/!burnt!sushi/toml')
    expect(escapeModulePath('golang.org/x/sys')).toBe('golang.org/x/sys')
  })
})

describe('findModuleLicenses', () => {
  it('reads license and notice files from the module cache', () => {
    const cache = fs.mkdtempSync(path.join(os.tmpdir(), 'gomodcache-'))
    temps.push(cache)
    const dir = path.join(cache, 'github.com', '!burnt!sushi', 'toml@v1.3.2')
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'LICENSE'), 'MIT text\n')
    fs.writeFileSync(path.join(dir, 'NOTICE.md'), 'notice text\n')
    fs.writeFileSync(path.join(dir, 'README.md'), 'not a license')

    const found = findModuleLicenses(cache, {
      path: 'github.com/BurntSushi/toml',
      version: 'v1.3.2'
    })
    expect(found).toEqual([
      { file: 'LICENSE', text: 'MIT text' },
      { file: 'NOTICE.md', text: 'notice text' }
    ])
  })

  it('returns nothing when the module is not cached', () => {
    expect(
      findModuleLicenses(os.tmpdir(), { path: 'example.com/missing', version: 'v1.0.0' })
    ).toEqual([])
    expect(findModuleLicenses('', { path: 'example.com/x', version: 'v1.0.0' })).toEqual([])
  })
})

describe('renderGoLicenses', () => {
  it('puts packwiz first and links modules without a license file', () => {
    const modules = parseGoVersionM(SAMPLE)
    const text = renderGoLicenses(modules, (mod) =>
      mod.path.includes('toml') ? [{ file: 'LICENSE', text: 'TOML LICENSE TEXT' }] : []
    )

    expect(text.indexOf('github.com/packwiz/packwiz')).toBeLessThan(text.indexOf('BurntSushi'))
    expect(text).toContain('(packwiz itself)')
    expect(text).toContain('TOML LICENSE TEXT')
    expect(text).toContain('https://pkg.go.dev/golang.org/x/sys@v0.21.0?tab=licenses')
  })
})
