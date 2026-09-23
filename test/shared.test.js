import { describe, it, expect } from 'vitest'
import { repoNameFromUrl, parseRepo, isHttpsGithubRepoUrl } from '../src/shared/repo.js'
import { safeExternalUrl } from '../src/shared/links.js'
import {
  contentSourceOf,
  isValidSlug,
  externalFileUrl,
  isValidDisplayName,
  metaNameFor,
  isContentKind,
  folderForKind,
  curseforgeFolderFor
} from '../src/shared/contentSources.js'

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

describe('content kinds', () => {
  it('maps each kind to the folder packwiz uses', () => {
    expect(folderForKind('mod')).toBe('mods')
    expect(folderForKind('resourcepack')).toBe('resourcepacks')
    expect(folderForKind('shaderpack')).toBe('shaderpacks')
  })

  it('rejects anything else, including inherited names', () => {
    for (const kind of ['datapack', 'toString', '__proto__', '', null, 42]) {
      expect(isContentKind(kind), String(kind)).toBe(false)
      expect(folderForKind(kind), String(kind)).toBeNull()
    }
  })
})

describe('curseforgeFolderFor', () => {
  it('sends CurseForge shaders to shaderpacks, which packwiz does not', () => {
    expect(
      curseforgeFolderFor('https://www.curseforge.com/minecraft/shaders/complementary-reimagined')
    ).toBe('shaderpacks')
  })

  it("leaves everything else to packwiz's own choice", () => {
    for (const url of [
      'https://www.curseforge.com/minecraft/mc-mods/jei',
      'https://www.curseforge.com/minecraft/texture-packs/faithful-32x',
      'https://modrinth.com/shader/complementary-reimagined',
      'https://evil.example/minecraft/shaders/x',
      'not a url'
    ]) {
      expect(curseforgeFolderFor(url), url).toBeNull()
    }
  })
})

describe('externalFileUrl', () => {
  it('accepts a plain link to a file', () => {
    expect(externalFileUrl('https://example.com/mods/my-mod-1.2.jar')).toBe(
      'https://example.com/mods/my-mod-1.2.jar'
    )
    expect(externalFileUrl('  http://192.168.1.10:8080/mymod.jar  ')).toBe(
      'http://192.168.1.10:8080/mymod.jar'
    )
  })

  it('sends sites with their own packwiz command back to search', () => {
    for (const url of [
      'https://modrinth.com/mod/sodium',
      'https://cdn.modrinth.com/data/AANobbMI/versions/x/sodium.jar',
      'https://www.curseforge.com/minecraft/mc-mods/jei',
      'https://mediafilez.forgecdn.net/files/1/2/jei.jar'
    ]) {
      expect(externalFileUrl(url), url).toBe(null)
    }
  })

  it('refuses anything that is not a plain web link', () => {
    for (const url of [
      'file:///Users/me/mymod.jar',
      'javascript:alert(1)',
      'https://user:pass@example.com/mymod.jar',
      'not a url',
      '',
      null
    ]) {
      expect(externalFileUrl(url), String(url)).toBe(null)
    }
  })

  it('is not fooled by a supported site appearing elsewhere in the link', () => {
    expect(externalFileUrl('https://modrinth.com.evil.example/x.jar')).toBe(
      'https://modrinth.com.evil.example/x.jar'
    )
    expect(externalFileUrl('https://evil.example/?u=modrinth.com')).toBe(
      'https://evil.example/?u=modrinth.com'
    )
  })
})

describe('isValidDisplayName', () => {
  it('accepts an ordinary name', () => {
    for (const name of ['My Cool Mod', 'mod_2 (beta)', 'Ünïcode Mod', 'a']) {
      expect(isValidDisplayName(name), name).toBe(true)
    }
  })

  it('rejects names that could be read as a flag, and junk', () => {
    for (const name of ['-y', '--force', '  ', '', null, 42, 'x'.repeat(200), 'two\nlines']) {
      expect(isValidDisplayName(name), String(name)).toBe(false)
    }
  })
})

describe('metaNameFor', () => {
  it('names files the way packwiz would', () => {
    expect(metaNameFor('My Cool Mod')).toBe('my-cool-mod')
    expect(metaNameFor('Sodium (Fabric)')).toBe('sodium')
    expect(metaNameFor('JEI - Just Enough Items')).toBe('jei')
    expect(metaNameFor('Mod 1.2.3')).toBe('mod-1-2-3')
    expect(metaNameFor('--Leading Dashes--')).toBe('leading-dashes')
  })

  it('is null when nothing usable is left', () => {
    for (const name of ['', '---', '???', null]) {
      expect(metaNameFor(name), String(name)).toBeNull()
    }
  })
})
