import { describe, it, expect } from 'vitest'
import { buildPages, toTrackerPage, DOCS_PATH } from '../scripts/help-pages.mjs'
import { HELP_GROUPS } from '../src/renderer/src/help/groups.js'
import { stripReleaseTags, parseArticle } from '../src/renderer/src/help/index.js'
import { launcherCommand, serverCommand } from '../src/shared/share.js'

describe('tracker help pages', () => {
  it('builds one page per article, in its Help tab group', async () => {
    const pages = await buildPages()
    expect(pages.map((p) => p.slug)).toEqual(HELP_GROUPS.flatMap((g) => g.ids))
    for (const page of pages) {
      const group = HELP_GROUPS.find((g) => g.ids.includes(page.slug))
      expect(page.section, page.slug).toBe(group.title)
      expect(page.title, page.slug).not.toBe(page.slug)
      // Nothing only the app understands is left behind.
      expect(page.body, page.slug).not.toMatch(/\(help:|<!--|^#\s/m)
    }
  })

  it('links articles to their tracker pages', () => {
    const page = toTrackerPage({
      id: 'a',
      section: 'S',
      ids: ['a', 'b'],
      source: '# A\n\nSee [B](help:b) and [its part](help:b#part).\n'
    })
    expect(page.body).toBe(`See [B](${DOCS_PATH}/b) and [its part](${DOCS_PATH}/b#part).\n`)
  })

  it('refuses a link to an article that does not exist', () => {
    expect(() =>
      toTrackerPage({ id: 'a', section: 'S', ids: ['a'], source: '# A\n\n[x](help:gone)\n' })
    ).toThrow(/missing article, gone/)
  })

  it('replaces the share card with the commands the card itself shows', async () => {
    const page = (await buildPages()).find((p) => p.slug === 'distributing')
    expect(page.body).toContain(launcherCommand('<your pack link>'))
    expect(page.body).toContain(serverCommand('<your pack link>'))
    expect(page.body).toContain('/refs/heads/main/pack.toml')
  })
})

describe('stripReleaseTags', () => {
  it('hides tags, keeps the heading', () => {
    expect(stripReleaseTags('## Exports {added=1.1.0}\nText')).toBe('## Exports\nText')
    expect(stripReleaseTags('## Both {added=1.0.0, changed=1.1.0}')).toBe('## Both')
  })

  it('leaves out a section tagged removed, up to the next heading at its level', () => {
    const text = '## Kept\nA\n## Gone {removed=1.2.0}\nB\n### Inside\nC\n## After\nD'
    expect(stripReleaseTags(text)).toBe('## Kept\nA\n## After\nD')
  })

  it('leaves other braces and code alone', () => {
    const text = '## Set {x} here\n```\n## not a heading {removed=1.0.0}\n```'
    expect(stripReleaseTags(text)).toBe(text)
  })
})

describe('parseArticle', () => {
  it('leaves out screenshots placed on the tracker, and release tags', () => {
    const article = parseArticle(
      'a',
      '# A\n\n## Step {added=1.1.0}\n\nDo it.\n\n![The dialog](image:0f3a)\n\nDone.\n'
    )
    expect(article.title).toBe('A')
    expect(article.body).toBe('\n## Step\n\nDo it.\n\n\nDone.\n')
  })
})
