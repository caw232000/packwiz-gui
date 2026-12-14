/**
 * Builds the tracker's help pages from the Help tab's articles.
 *
 * The articles in src/renderer/src/help are the source: the tracker's pages at
 * protracker.cwhit.net/p/packwiz-gui/docs mirror them, one page per article,
 * with the same slug, and the Help tab's groups as sections. Turning an
 * article into a page changes only what the app does itself:
 *
 * - [text](help:article-id) links become links to that page on the tracker.
 * - A <!-- share-card --> slot, which the app fills with the pack's own link,
 *   becomes the link's general form and the commands, built from the same
 *   code the card uses.
 *
 * Release tags on headings ({added=1.1.0}) are kept: the tracker reads them.
 *
 *   node scripts/help-pages.mjs [--ref <git ref>] [--out <dir>]
 *
 * writes <slug>.md for each page and pages.json (slug, title, section) to
 * out/help-pages, or the folder given. --ref builds the pages as they were at
 * a commit, which is how the help-docs skill tells the tracker's own edits
 * from changes made here.
 */
import fs from 'fs'
import path from 'path'
import { execFileSync } from 'child_process'
import { fileURLToPath, pathToFileURL } from 'url'

export const DOCS_PATH = '/p/packwiz-gui/docs'
// The repository root, so the script works from any folder.
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const HELP_DIR = 'src/renderer/src/help'

/**
 * Loads one of the app's own modules from its text. The app's .js files are
 * ES modules in a package Node treats as CommonJS, so importing them directly
 * prints a warning on every run. These two import nothing, so they load as is.
 */
const loadModule = async (text) => import(`data:text/javascript,${encodeURIComponent(text)}`)

const { packTomlUrl, launcherCommand, serverCommand } = await loadModule(
  fs.readFileSync(path.join(ROOT, 'src/shared/share.js'), 'utf8')
)

const linkForm = packTomlUrl({ owner: 'OWNER', repo: 'REPO', branch: 'main' })
  .replace('OWNER', '<owner>')
  .replace('REPO', '<repo>')

/** What each slot becomes on the tracker, where there is no pack to show. */
export const SLOTS = {
  'share-card': [
    'Online there is no pack to fill in, so here is the general form. In the app, your own link and commands are in this spot, ready to copy, and also on the **GitHub & Branches** tab, under **Share your pack**.',
    '',
    'The **pack link** has this form, with your GitHub account, repository and branch:',
    '',
    '```',
    linkForm,
    '```',
    '',
    'The **Prism Launcher pre-launch command**:',
    '',
    '```',
    launcherCommand('<your pack link>'),
    '```',
    '',
    'The **server command**:',
    '',
    '```',
    serverCommand('<your pack link>'),
    '```'
  ].join('\n')
}

/** One article's Markdown, as its page on the tracker. */
export function toTrackerPage({ id, source, section, ids }) {
  const text = source.replace(/\r\n/g, '\n')
  const heading = text.match(/^#\s+(.+)\n/)
  if (!heading) throw new Error(`${id}: no "# Title" line`)

  const body = text
    .slice(heading[0].length)
    .replace(/\]\(help:([a-z0-9-]+)(#[^)\s]*)?\)/g, (_, target, anchor = '') => {
      if (!ids.includes(target)) throw new Error(`${id}: links to a missing article, ${target}`)
      return `](${DOCS_PATH}/${target}${anchor})`
    })
    .replace(/^[ \t]*<!--\s*([a-z0-9-]+)\s*-->[ \t]*$/gm, (_, slot) => {
      if (!SLOTS[slot]) throw new Error(`${id}: no tracker text for the ${slot} slot`)
      return SLOTS[slot]
    })

  return { slug: id, title: heading[1].trim(), section, body: `${body.trim()}\n` }
}

/** The groups and articles at a commit, or as they are on disk. */
async function readSources(ref) {
  const read = (file) =>
    ref
      ? execFileSync('git', ['show', `${ref}:${HELP_DIR}/${file}`], { cwd: ROOT, encoding: 'utf8' })
      : fs.readFileSync(path.join(ROOT, HELP_DIR, file), 'utf8')

  let groupsText
  try {
    groupsText = read('groups.js')
  } catch {
    throw new Error(`${ref} is from before the help pages could be built (no groups.js)`)
  }
  const groups = (await loadModule(groupsText)).HELP_GROUPS
  return groups.flatMap((g) =>
    g.ids.map((id) => ({ id, section: g.title, source: read(`${id}.md`) }))
  )
}

export async function buildPages(ref) {
  const articles = await readSources(ref)
  const ids = articles.map((a) => a.id)
  return articles.map((a) => toTrackerPage({ ...a, ids }))
}

async function main() {
  const args = process.argv.slice(2)
  const option = (name) => {
    const i = args.indexOf(name)
    return i === -1 ? null : args[i + 1]
  }
  const ref = option('--ref')
  const out = option('--out') || path.join(ROOT, 'out', 'help-pages')

  const pages = await buildPages(ref)
  fs.rmSync(out, { recursive: true, force: true })
  fs.mkdirSync(out, { recursive: true })
  for (const page of pages) fs.writeFileSync(path.join(out, `${page.slug}.md`), page.body)
  fs.writeFileSync(
    path.join(out, 'pages.json'),
    JSON.stringify(
      pages.map(({ slug, title, section }) => ({ slug, title, section })),
      null,
      2
    ) + '\n'
  )
  console.log(`${pages.length} pages${ref ? ` at ${ref}` : ''} written to ${out}`)
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main().catch((err) => {
    console.error(err.message)
    process.exit(1)
  })
}
