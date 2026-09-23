import { describe, it, expect } from 'vitest'
import {
  packTomlUrl,
  launcherCommand,
  serverCommand,
  defaultBranchOf
} from '../src/shared/share.js'

describe('packTomlUrl', () => {
  it('builds the refs/heads link GitHub’s Raw button gives', () => {
    expect(packTomlUrl({ owner: 'someone', repo: 'my-pack', branch: 'test' })).toBe(
      'https://raw.githubusercontent.com/someone/my-pack/refs/heads/test/pack.toml'
    )
  })

  it('includes the folder a pack sits in', () => {
    expect(packTomlUrl({ owner: 'o', repo: 'r', branch: 'main', prefix: 'packs/mine/' })).toBe(
      'https://raw.githubusercontent.com/o/r/refs/heads/main/packs/mine/pack.toml'
    )
  })

  it('keeps the slashes in a branch name and encodes everything else', () => {
    expect(packTomlUrl({ owner: 'o', repo: 'r', branch: 'feature/new pack#2' })).toBe(
      'https://raw.githubusercontent.com/o/r/refs/heads/feature/new%20pack%232/pack.toml'
    )
  })
})

describe('commands', () => {
  const url = 'https://raw.githubusercontent.com/o/r/refs/heads/main/pack.toml'

  it('gives Prism the pre-launch command from packwiz’s guide', () => {
    expect(launcherCommand(url)).toBe(`"$INST_JAVA" -jar packwiz-installer-bootstrap.jar ${url}`)
  })

  it('installs the server side without a window', () => {
    expect(serverCommand(url)).toBe(`java -jar packwiz-installer-bootstrap.jar -g -s server ${url}`)
  })
})

describe('defaultBranchOf', () => {
  it('uses the default branch origin reported, when GitHub has it', () => {
    expect(defaultBranchOf({ remoteDefault: 'release', pushed: ['main', 'release'] })).toBe(
      'release'
    )
  })

  it('falls back to main, then master', () => {
    expect(defaultBranchOf({ remoteDefault: null, pushed: ['test', 'main'] })).toBe('main')
    expect(defaultBranchOf({ remoteDefault: null, pushed: ['master', 'test'] })).toBe('master')
  })

  it('ignores a reported default that is not on GitHub', () => {
    expect(defaultBranchOf({ remoteDefault: 'gone', pushed: ['main'] })).toBe('main')
  })

  it('falls back to the checked-out branch, then any pushed one', () => {
    expect(defaultBranchOf({ pushed: ['dev'], current: 'work' })).toBe('work')
    expect(defaultBranchOf({ pushed: ['dev'] })).toBe('dev')
    expect(defaultBranchOf({ pushed: [] })).toBeNull()
  })
})
