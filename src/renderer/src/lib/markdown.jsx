import { safeExternalUrl } from '../../../shared/links'

/**
 * A deliberately small Markdown renderer for Modrinth project bodies.
 *
 * Project bodies are written by third-party mod authors and mix Markdown with
 * raw HTML (including <iframe> embeds and images hosted on arbitrary domains).
 * Rendering that faithfully would mean either injecting foreign HTML into the
 * page or loosening the CSP enough to let any host see the user's IP whenever
 * they preview a mod. Neither is worth it for a preview.
 *
 * So: HTML is reduced to its text, images and embeds are dropped (the Modrinth
 * gallery covers screenshots and is served from an already-allowed host), and
 * the remaining Markdown subset is rendered as React elements. There is no
 * dangerouslySetInnerHTML anywhere in this file, by design.
 */

const MAX_BODY = 20000

const ENTITIES = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&#x27;': "'",
  '&apos;': "'",
  '&mdash;': '—',
  '&ndash;': '–',
  '&hellip;': '…'
}

const MAX_CODE_POINT = 0x10ffff

/** A code point that can safely become a character; anything else stays as written. */
function charFromCodePoint(value, original) {
  if (!Number.isInteger(value) || value < 1 || value > MAX_CODE_POINT) return original
  // Lone surrogates are not characters.
  if (value >= 0xd800 && value <= 0xdfff) return original
  return String.fromCodePoint(value)
}

/**
 * Decode entities in one pass. String.fromCodePoint throws above U+10FFFF, and
 * this runs during render, so one hostile "&#1114112;" in a project description
 * used to take down the whole window.
 */
function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, body) => {
    if (body[0] !== '#') return ENTITIES[match.toLowerCase()] ?? match
    const isHex = body[1] === 'x' || body[1] === 'X'
    return charFromCodePoint(parseInt(body.slice(isHex ? 2 : 1), isHex ? 16 : 10), match)
  })
}

/** Remove HTML, keeping the readable text inside it. */
function stripHtml(input) {
  return decodeEntities(
    input
      // Comments often hide whole alternate versions of the description.
      .replace(/<!--[\s\S]*?-->/g, '')
      // Elements whose contents are not readable prose.
      .replace(/<(script|style|iframe|svg|noscript)\b[\s\S]*?<\/\1\s*>/gi, '')
      .replace(/<(script|style|iframe|svg|noscript)\b[^>]*\/?>/gi, '')
      // Block-ish tags become line breaks so paragraphs survive.
      .replace(/<\/(p|div|h[1-6]|li|tr|blockquote)\s*>/gi, '\n')
      .replace(/<(br|hr)\s*\/?>/gi, '\n')
      // Everything else: drop the tag, keep the text.
      .replace(/<\/?[a-z][^>]*>/gi, '')
  )
}

const isSafeHref = (url) => safeExternalUrl(url) !== null

/**
 * Images are removed before the inline scan rather than during it. A linked
 * image — [![alt](image)](href) — otherwise parses as a link whose text is the
 * image markup, which leaks the raw image URL into the page as visible text.
 */
function dropImages(text) {
  return (
    text
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      // A link that contained only an image is now empty.
      .replace(/\[\s*\]\([^)]*\)/g, '')
  )
}

/** Inline markers: links, code, bold, italic. */
const INLINE = new RegExp(
  [
    '\\[([^\\]]+)\\]\\(([^)\\s]+)[^)]*\\)', // link
    '`([^`]+)`', // code
    '\\*\\*([^*]+)\\*\\*', // bold
    '__([^_]+)__', // bold
    '\\*([^*\\n]+)\\*', // italic
    '_([^_\\n]+)_' // italic
  ].join('|'),
  'g'
)

// A link to another Help article, such as [Branches](help:branches).
const HELP_LINK = /^help:([a-z0-9-]+)$/

function renderInline(rawText, keyBase, depth = 0, opts = {}) {
  const text = depth === 0 ? dropImages(rawText) : rawText
  const nodes = []
  let last = 0
  let i = 0
  let match

  // Emphasis nests (**_like this_**), so recurse into captured content. Depth
  // is bounded because each level strips the markers it matched.
  const inner = (content, key) =>
    depth < 4 ? renderInline(content, key, depth + 1, opts) : content

  // A fresh matcher per call: INLINE carries the /g flag, so sharing it between
  // the outer loop and a recursive call corrupts lastIndex and never terminates.
  const re = new RegExp(INLINE.source, 'g')
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index))
    last = match.index + match[0].length

    const [, linkText, linkUrl, code, bold1, bold2, ital1, ital2] = match
    const key = `${keyBase}-i${i++}`

    // help: links only become links where the caller handles them (the Help
    // tab). Anywhere else, Modrinth bodies included, they stay plain text.
    const helpId = opts.onHelpLink ? HELP_LINK.exec(linkUrl || '')?.[1] : null

    if (linkText && helpId) {
      nodes.push(
        <button
          key={key}
          type="button"
          className="help-link"
          onClick={() => opts.onHelpLink(helpId)}
        >
          {inner(linkText, key)}
        </button>
      )
    } else if (linkText && linkUrl) {
      if (isSafeHref(linkUrl)) {
        nodes.push(
          <a
            key={key}
            href={linkUrl}
            target="_blank"
            rel="noreferrer noopener"
            style={{ color: 'var(--accent)' }}
          >
            {inner(linkText, key)}
          </a>
        )
      } else {
        nodes.push(linkText)
      }
    } else if (code) {
      nodes.push(
        <code
          key={key}
          style={{
            background: 'rgba(0,0,0,0.35)',
            padding: '0.1rem 0.3rem',
            borderRadius: '0.25rem',
            fontSize: '0.85em'
          }}
        >
          {code}
        </code>
      )
    } else if (bold1 || bold2) {
      nodes.push(<strong key={key}>{inner(bold1 || bold2, key)}</strong>)
    } else if (ital1 || ital2) {
      nodes.push(<em key={key}>{inner(ital1 || ital2, key)}</em>)
    }
  }

  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}

const HEADING_SIZES = ['1.25rem', '1.15rem', '1.05rem', '1rem', '0.95rem', '0.9rem']

const codeStyle = {
  background: 'rgba(0,0,0,0.35)',
  padding: '0.75rem',
  borderRadius: '0.4rem',
  overflowX: 'auto',
  fontSize: '0.8rem',
  margin: '0 0 0.75rem 0'
}

/**
 * Render Markdown as React elements. Returns null when there is nothing
 * readable to show.
 *
 * With no options this is the Modrinth-body renderer described above. The
 * Help tab, whose articles ship with the app, opts into three extras:
 * - trusted: skip the HTML stripping, which would otherwise eat text such as
 *   "<your pack link>". React still escapes everything, so this adds no markup.
 * - onHelpLink: called with an article id when a help: link is chosen.
 * - CodeBlock: a component to render fenced code with, given `code`.
 */
export function renderMarkdown(
  source,
  { trusted = false, onHelpLink = null, CodeBlock = null } = {}
) {
  if (!source || typeof source !== 'string') return null

  const text = trusted ? source : stripHtml(source.slice(0, MAX_BODY))
  const lines = text.split('\n')
  const inline = (content, keyBase) => renderInline(content, keyBase, 0, { onHelpLink })
  const codeBlock = (code, blockKey) =>
    CodeBlock ? (
      <CodeBlock key={blockKey} code={code} />
    ) : (
      <pre key={blockKey} style={codeStyle}>
        {code}
      </pre>
    )

  const blocks = []
  let paragraph = []
  let list = null
  let fence = null
  let key = 0

  const flushParagraph = () => {
    if (paragraph.length === 0) return
    const joined = paragraph.join(' ').trim()
    paragraph = []
    if (!joined) return
    blocks.push(
      <p key={`p${key++}`} style={{ margin: '0 0 0.75rem 0', lineHeight: 1.6 }}>
        {inline(joined, `p${key}`)}
      </p>
    )
  }

  const flushList = () => {
    if (!list) return
    const { ordered, items } = list
    list = null
    if (items.length === 0) return
    const Tag = ordered ? 'ol' : 'ul'
    blocks.push(
      <Tag key={`l${key++}`} style={{ margin: '0 0 0.75rem 1.25rem', lineHeight: 1.6 }}>
        {items.map((item, idx) => (
          <li key={idx} style={{ marginBottom: '0.2rem' }}>
            {inline(item, `l${key}-${idx}`)}
          </li>
        ))}
      </Tag>
    )
  }

  const flushAll = () => {
    flushParagraph()
    flushList()
  }

  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+$/, '')

    // Fenced code blocks are captured verbatim.
    const fenceMatch = line.match(/^\s*```/)
    if (fenceMatch) {
      if (fence === null) {
        flushAll()
        fence = []
      } else {
        blocks.push(codeBlock(fence.join('\n'), `c${key++}`))
        fence = null
      }
      continue
    }
    if (fence !== null) {
      fence.push(rawLine)
      continue
    }

    if (!line.trim()) {
      flushAll()
      continue
    }

    const heading = line.match(/^(#{1,6})\s+(.*)$/)
    if (heading) {
      flushAll()
      const level = heading[1].length
      blocks.push(
        <div
          key={`h${key++}`}
          style={{
            fontSize: HEADING_SIZES[level - 1],
            fontWeight: 700,
            margin: '1rem 0 0.5rem 0',
            color: 'var(--text-primary)'
          }}
        >
          {inline(heading[2], `h${key}`)}
        </div>
      )
      continue
    }

    if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) {
      flushAll()
      blocks.push(
        <hr
          key={`r${key++}`}
          style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '1rem 0' }}
        />
      )
      continue
    }

    const quote = line.match(/^\s*>\s?(.*)$/)
    if (quote) {
      flushAll()
      blocks.push(
        <blockquote
          key={`q${key++}`}
          style={{
            margin: '0 0 0.75rem 0',
            paddingLeft: '0.8rem',
            borderLeft: '3px solid var(--border)',
            color: 'var(--text-secondary)'
          }}
        >
          {inline(quote[1], `q${key}`)}
        </blockquote>
      )
      continue
    }

    const bullet = line.match(/^\s*[-*+]\s+(.*)$/)
    const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/)
    if (bullet || numbered) {
      flushParagraph()
      const ordered = !!numbered
      if (!list || list.ordered !== ordered) {
        flushList()
        list = { ordered, items: [] }
      }
      list.items.push((bullet || numbered)[1])
      continue
    }

    flushList()
    paragraph.push(line.trim())
  }

  if (fence !== null && fence.length) {
    blocks.push(codeBlock(fence.join('\n'), `c${key++}`))
  }
  flushAll()

  return blocks.length > 0 ? blocks : null
}
