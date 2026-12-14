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

export { HELP_GROUPS } from './groups'

export const DEFAULT_ARTICLE = 'getting-started'

// The tracker's release tags on a heading: "## Exports {added=1.1.0}", or
// several as {added=1.0.0, changed=1.1.0}. They stay in the source, since the
// tracker's pages are built from it, but the app hides them: it only ever
// shows its own version's articles. A section tagged removed is left out.
const HEADING = /^(#{1,6})\s+(.*?)\s*(?:\{([^}]*)\})?\s*$/

/** The article without release tags, and without sections tagged removed. */
export function stripReleaseTags(text) {
  const out = []
  let skipBelow = 0
  let inFence = false
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence
    const heading = !inFence && line.match(HEADING)
    const tags =
      heading?.[3] && /^\s*(?:(?:added|changed|removed)=[^,\s]+\s*,?\s*)+$/.test(heading[3])
    if (heading) {
      const level = heading[1].length
      if (skipBelow && level <= skipBelow) skipBelow = 0
      if (!skipBelow && tags && /\bremoved=/.test(heading[3])) skipBelow = level
    }
    if (skipBelow) continue
    out.push(heading && tags ? `${heading[1]} ${heading[2]}` : line)
  }
  return out.join('\n')
}

// A screenshot placed on the tracker, ![alt](image:<id>). Images live on the
// tracker, so the app, which shows these articles offline, leaves them out.
const TRACKER_IMAGE = /^[ \t]*!\[[^\]]*\]\(image:[^)\s]+\)[ \t]*\n?/gm

export function parseArticle(id, source) {
  const text = stripReleaseTags(source.replace(/\r\n/g, '\n')).replace(TRACKER_IMAGE, '')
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
