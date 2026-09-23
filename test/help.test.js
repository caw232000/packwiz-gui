import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import {
  ARTICLES,
  HELP_GROUPS,
  DEFAULT_ARTICLE,
  articleSections
} from '../src/renderer/src/help/index.js'
import { TIPS } from '../src/renderer/src/help/tips.js'
import { renderMarkdown } from '../src/renderer/src/lib/markdown.jsx'

const ids = Object.keys(ARTICLES)
const helpLinks = (body) => [...body.matchAll(/\]\(help:([a-z0-9-]+)\)/g)].map((m) => m[1])

/** Plain text of a rendered React element tree. */
const textOf = (node) => {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  return textOf(node.props?.children ?? node.props?.code)
}

describe('help articles', () => {
  it('lists every article exactly once, and starts at one that exists', () => {
    const listed = HELP_GROUPS.flatMap((g) => g.ids)
    expect([...listed].sort()).toEqual([...ids].sort())
    expect(new Set(listed).size).toBe(listed.length)
    expect(ARTICLES[DEFAULT_ARTICLE]).toBeDefined()
  })

  it('titles every article from its heading, and has no second top-level heading', () => {
    for (const article of Object.values(ARTICLES)) {
      expect(article.title, article.id).not.toBe(article.id)
      expect(article.body, article.id).not.toMatch(/^#\s/m)
    }
  })

  it('only links to articles that exist', () => {
    for (const article of Object.values(ARTICLES)) {
      for (const target of helpLinks(article.body)) {
        expect(ARTICLES[target], `${article.id} -> ${target}`).toBeDefined()
      }
    }
  })

  it('only uses Markdown the renderer supports', () => {
    for (const article of Object.values(ARTICLES)) {
      // No tables, and no nested lists: the renderer flattens both.
      expect(article.body, article.id).not.toMatch(/^\s*\|.*\|\s*$/m)
      expect(article.body, article.id).not.toMatch(/^\s{2,}[-*+]\s/m)
    }
  })

  it('renders every article, keeping text in angle brackets', () => {
    for (const article of Object.values(ARTICLES)) {
      for (const section of articleSections(article.body)) {
        if (section.slot) continue
        expect(renderMarkdown(section.markdown, { trusted: true }), article.id).not.toBeNull()
      }
    }
    const distributing = articleSections(ARTICLES.distributing.body)
      .filter((s) => s.markdown)
      .map((s) => textOf(renderMarkdown(s.markdown, { trusted: true })))
      .join('\n')
    expect(distributing).toContain('<your pack link>')
  })

  it('places the share card in the distributing article only', () => {
    for (const article of Object.values(ARTICLES)) {
      const slots = articleSections(article.body).filter((s) => s.slot)
      expect(
        slots.map((s) => s.slot),
        article.id
      ).toEqual(article.id === 'distributing' ? ['share-card'] : [])
    }
  })
})

describe('tips', () => {
  // Every component's source, to see which tips are actually placed.
  const componentsDir = fileURLToPath(new URL('../src/renderer/src/components/', import.meta.url))
  const components = fs
    .readdirSync(componentsDir)
    .map((file) => fs.readFileSync(path.join(componentsDir, file), 'utf8'))
    .join('\n')

  it('places every tip somewhere in the app', () => {
    for (const key of Object.keys(TIPS)) {
      expect(components, key).toContain(`tip="${key}"`)
    }
  })

  it('only places tips that exist', () => {
    // The (i) prop only: data-tip="..." hover labels are plain text, not keys.
    for (const [, key] of components.matchAll(/(?<![\w-])tip="([^"]+)"/g)) {
      expect(TIPS[key], key).toBeDefined()
    }
  })

  it('points every tip at an article that exists', () => {
    for (const [key, tip] of Object.entries(TIPS)) {
      expect(ARTICLES[tip.article], key).toBeDefined()
    }
  })

  it('keeps every answer short enough for a popover', () => {
    for (const [key, tip] of Object.entries(TIPS)) {
      expect(tip.text.length, key).toBeLessThanOrEqual(180)
      expect(tip.text, key).toMatch(/\.$/)
    }
  })
})

describe('articleSections', () => {
  it('splits Markdown around slot markers, in order', () => {
    expect(articleSections('Before\n\n<!-- share-card -->\n\nAfter')).toEqual([
      { markdown: 'Before\n\n' },
      { slot: 'share-card' },
      { markdown: '\n\nAfter' }
    ])
  })

  it('drops empty runs and leaves bodies without markers whole', () => {
    expect(articleSections('<!-- a -->')).toEqual([{ slot: 'a' }])
    expect(articleSections('Just text')).toEqual([{ markdown: 'Just text' }])
  })
})
