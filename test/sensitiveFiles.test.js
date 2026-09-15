import { describe, it, expect } from 'vitest'
import { isSensitivePath, findSensitiveFiles } from '../src/renderer/src/lib/sensitiveFiles.js'

describe('isSensitivePath', () => {
  it('flags files that commonly hold secrets', () => {
    for (const p of [
      '.env',
      'config/.env.local',
      'server.pem',
      'keys/deploy.key',
      'cert.pfx',
      '.npmrc',
      '.git-credentials',
      'id_ed25519',
      'secrets.json',
      'credentials.txt',
      'token'
    ]) {
      expect(isSensitivePath(p), p).toBe(true)
    }
  })

  it('leaves ordinary modpack files alone', () => {
    for (const p of [
      'pack.toml',
      'index.toml',
      'mods/tokens.pw.toml',
      'mods/secret-rooms.pw.toml',
      'config/keybinds.json',
      'environment.txt',
      'monkey.png',
      ''
    ]) {
      expect(isSensitivePath(p), p).toBe(false)
    }
  })
})

describe('findSensitiveFiles', () => {
  it('collects new, modified and renamed files, once each', () => {
    const status = {
      not_added: ['.env', 'mods/sodium.pw.toml'],
      created: ['.env'],
      modified: ['pack.toml', 'keys/server.key'],
      renamed: [{ from: 'old.txt', to: 'credentials.json' }]
    }
    expect(findSensitiveFiles(status)).toEqual(['.env', 'keys/server.key', 'credentials.json'])
  })

  it('handles a missing status', () => {
    expect(findSensitiveFiles(null)).toEqual([])
    expect(findSensitiveFiles({})).toEqual([])
  })
})
