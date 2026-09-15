import { describe, it, expect } from 'vitest'
import { repoNameFromUrl, parseRepo, isHttpsGithubRepoUrl } from '../src/shared/repo.js'
import { safeExternalUrl } from '../src/shared/links.js'
import { contentSourceOf, isValidSlug } from '../src/shared/contentSources.js'

describe('repoNameFromUrl', () => {
  it('handles the URL shapes people paste', () => {
    expect(repoNameFromUrl('https://github.com/me/my-pack')).toBe('my-pack')
    expect(repoNameFromUrl('git@github.com:me/my-pack.git')).toBe('my-pack')
    expect(repoNameFromUrl('C:\\packs\\my-pack.git')).toBe('my-pack')
  })
})

describe('parseRepo', () => {
  it('parses GitHub remotes', () => {
    expect(parseRepo('https://github.com/me/my-pack.git')).toEqual({ owner: 'me', repo: 'my-pack' })
    expect(parseRepo('https://www.github.com/me/my-pack')).toEqual({ owner: 'me', repo: 'my-pack' })
    expect(parseRepo('git@github.com:me/my-pack.git')).toEqual({ owner: 'me', repo: 'my-pack' })
    expect(parseRepo('ssh://git@github.com/me/my-pack.git')).toEqual({
      owner: 'me',
      repo: 'my-pack'
    })
  })

  it('requires GitHub to be the host, not just part of the text', () => {
    expect(parseRepo('https://evil.example/?q=github.com/me/my-pack')).toBe(null)
    expect(parseRepo('https://evil.example/github.com/me/my-pack')).toBe(null)
    expect(parseRepo('https://github.com.evil.example/me/my-pack')).toBe(null)
  })
})

describe('isHttpsGithubRepoUrl', () => {
  it('accepts https GitHub repository URLs', () => {
    expect(isHttpsGithubRepoUrl('https://github.com/me/my-pack')).toBe(true)
    expect(isHttpsGithubRepoUrl('https://github.com/me/my-pack.git')).toBe(true)
  })

  it('rejects SSH, plain http, lookalikes and non-repository pages', () => {
    for (const url of [
      'git@github.com:me/my-pack.git',
      'http://github.com/me/my-pack',
      'https://evil.example/?q=github.com',
      'https://github.com.evil.example/me/my-pack',
      'https://github.com/me',
      'https://github.com/me/my-pack?tab=readme',
      'not a url',
      ''
    ]) {
      expect(isHttpsGithubRepoUrl(url), url).toBe(false)
    }
  })
})

describe('safeExternalUrl', () => {
  it('allows web links', () => {
    expect(safeExternalUrl('https://modrinth.com/mod/sodium')).toBe(
      'https://modrinth.com/mod/sodium'
    )
    expect(safeExternalUrl('  http://example.com/  ')).toBe('http://example.com/')
  })

  it('refuses schemes that can launch local programs', () => {
    for (const url of [
      'file:///C:/Windows/System32/calc.exe',
      'ms-msdt:/id PCWDiagnostic',
      'slack://open',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)'
    ]) {
      expect(safeExternalUrl(url), url).toBe(null)
    }
  })

  it('refuses links with embedded credentials and junk', () => {
    expect(safeExternalUrl('https://user:pass@example.com/')).toBe(null)
    expect(safeExternalUrl('not a url')).toBe(null)
    expect(safeExternalUrl('')).toBe(null)
    expect(safeExternalUrl(null)).toBe(null)
  })
})

describe('contentSourceOf', () => {
  it('recognises Modrinth and CurseForge', () => {
    expect(contentSourceOf('https://modrinth.com/mod/sodium')).toBe('modrinth')
    expect(contentSourceOf('https://www.modrinth.com/resourcepack/faithful-32x')).toBe('modrinth')
    expect(contentSourceOf('https://www.curseforge.com/minecraft/mc-mods/jei')).toBe('curseforge')
    expect(contentSourceOf('https://legacy.curseforge.com/minecraft/mc-mods/jei')).toBe(
      'curseforge'
    )
  })

  it('rejects everything else, including lookalikes', () => {
    for (const url of [
      'https://modrinth.com.evil.example/mod/x',
      'https://evil.example/?u=modrinth.com',
      'https://evil.example/curseforge.com/x',
      'file:///modrinth.com/mod/x',
      'sodium',
      ''
    ]) {
      expect(contentSourceOf(url), url).toBe(null)
    }
  })
})

describe('isValidSlug', () => {
  it('accepts packwiz file names', () => {
    for (const slug of ['sodium', 'fabric-api', 'reeses-sodium-options', 'Mod_1.2']) {
      expect(isValidSlug(slug), slug).toBe(true)
    }
  })

  it('rejects anything that could be read as a flag or a path', () => {
    for (const slug of ['--all', '-y', '../pack', 'a b', 'a/b', '', null, 'x'.repeat(200)]) {
      expect(isValidSlug(slug), String(slug)).toBe(false)
    }
  })
})
