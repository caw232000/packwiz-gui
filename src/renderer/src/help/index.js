/**
 * The Help tab's articles, bundled with the app.
 *
 * They are Markdown files imported as text, so they ship with the app and
 * match its version, and reading them needs no network access. Each file
 * starts with a "# Title" line, which becomes the article's title.
 *
 * Two conventions the Help view understands:
 * - [text](help:article-id) links to another article.
 * - <!-- name --> on its own marks where a live component goes, such as the
 *   share card with the pack's own link.
 */
import gettingStarted from './getting-started.md?raw'
import creatingAPack from './creating-a-pack.md?raw'
import addingContent from './adding-content.md?raw'
import directDownloads from './direct-downloads.md?raw'
import resourcePacksAndShaders from './resource-packs-and-shaders.md?raw'
import updating from './updating.md?raw'
import fileSettings from './file-settings.md?raw'
import githubSetup from './github-setup.md?raw'
import pushingAndPulling from './pushing-and-pulling.md?raw'
import branches from './branches.md?raw'
import distributing from './distributing.md?raw'
import troubleshooting from './troubleshooting.md?raw'
import glossary from './glossary.md?raw'

const SOURCES = {
  'getting-started': gettingStarted,
  'creating-a-pack': creatingAPack,
  'adding-content': addingContent,
  'direct-downloads': directDownloads,
  'resource-packs-and-shaders': resourcePacksAndShaders,
  updating,
  'file-settings': fileSettings,
  'github-setup': githubSetup,
  'pushing-and-pulling': pushingAndPulling,
  branches,
  distributing,
  troubleshooting,
  glossary
}

/** The Help tab's article list, in reading order. */
export const HELP_GROUPS = [
  { title: 'Basics', ids: ['getting-started', 'creating-a-pack'] },
  {
    title: 'Building your pack',
    ids: [
      'adding-content',
      'direct-downloads',
      'resource-packs-and-shaders',
      'updating',
      'file-settings'
    ]
  },
  {
    title: 'Sharing',
    ids: ['github-setup', 'pushing-and-pulling', 'branches', 'distributing']
  },
  { title: 'Reference', ids: ['troubleshooting', 'glossary'] }
]

export const DEFAULT_ARTICLE = 'getting-started'

function parseArticle(id, source) {
  const text = source.replace(/\r\n/g, '\n')
  const heading = text.match(/^#\s+(.+)\n/)
  return {
    id,
    title: heading ? heading[1].trim() : id,
    body: heading ? text.slice(heading[0].length) : text
  }
}

export const ARTICLES = Object.fromEntries(
  Object.entries(SOURCES).map(([id, source]) => [id, parseArticle(id, source)])
)

const SLOT = /<!--\s*([a-z0-9-]+)\s*-->/g

/**
 * An article body split into Markdown runs and named slots, in order, such
 * as [{ markdown }, { slot: 'share-card' }, { markdown }].
 */
export function articleSections(body) {
  const sections = []
  let last = 0
  for (const match of body.matchAll(SLOT)) {
    sections.push({ markdown: body.slice(last, match.index) })
    sections.push({ slot: match[1] })
    last = match.index + match[0].length
  }
  sections.push({ markdown: body.slice(last) })
  return sections.filter((s) => s.slot || s.markdown.trim())
}
