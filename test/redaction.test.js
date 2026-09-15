import { describe, it, expect } from 'vitest'
import { redact, cleanUrl, authArgs } from '../src/main/redaction.js'

const TOKEN = 'github_pat_11ABCDEFG0abcdefghijklmnopqrstuvwxyz1234567890'

describe('redact', () => {
  it('removes a known token from git error output', () => {
    const out = redact(
      `fatal: unable to access 'https://oauth2:${TOKEN}@github.com/me/pack.git/': 403`,
      TOKEN
    )
    expect(out).not.toContain(TOKEN)
  })

  it('strips embedded credentials even when the token is unknown', () => {
    expect(redact('remote: https://oauth2:somesecret@github.com/me/pack.git', null)).not.toContain(
      'somesecret'
    )
  })

  it('catches GitHub token shapes on their own', () => {
    expect(redact('token ghp_abcdefghijklmnopqrstuvwxyz0123456789', null)).toBe('token ***')
    expect(redact(`saw ${TOKEN} here`, null)).toBe('saw *** here')
  })

  it('leaves ordinary text alone', () => {
    expect(redact('updates were rejected', TOKEN)).toBe('updates were rejected')
    expect(redact('https://github.com/me/pack.git', TOKEN)).toBe('https://github.com/me/pack.git')
  })

  it('passes empty input through', () => {
    expect(redact('', TOKEN)).toBe('')
    expect(redact(null, TOKEN)).toBe(null)
  })
})

describe('cleanUrl', () => {
  it('strips user and password', () => {
    expect(cleanUrl(`https://oauth2:${TOKEN}@github.com/me/pack.git`)).toBe(
      'https://github.com/me/pack.git'
    )
  })

  it('strips a bare user', () => {
    expect(cleanUrl('https://someuser@github.com/me/pack.git')).toBe(
      'https://github.com/me/pack.git'
    )
  })

  it('leaves a clean URL unchanged', () => {
    expect(cleanUrl('https://github.com/me/pack.git')).toBe('https://github.com/me/pack.git')
    expect(cleanUrl(undefined)).toBe(undefined)
  })
})

describe('authArgs', () => {
  it('builds a git -c header argument that carries no raw token', () => {
    const args = authArgs(TOKEN)
    expect(args).toHaveLength(2)
    expect(args[0]).toBe('-c')
    expect(args[1]).not.toContain(TOKEN)
    const encoded = args[1].split('Basic ')[1]
    expect(Buffer.from(encoded, 'base64').toString()).toBe(`x-access-token:${TOKEN}`)
  })

  it('adds nothing without a token', () => {
    expect(authArgs(null)).toEqual([])
  })
})
