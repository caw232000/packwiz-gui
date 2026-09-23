import { describe, it, expect } from 'vitest'
import { renderMarkdown } from '../src/renderer/src/lib/markdown.jsx'

/** Plain text of a rendered React element tree. */
const textOf = (node) => {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  return textOf(node.props?.children)
}

/** Every element of a given type in a rendered tree. */
const collect = (node, type, out = []) => {
  if (node == null || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    node.forEach((child) => collect(child, type, out))
    return out
  }
  if (node.type === type) out.push(node)
  collect(node.props?.children, type, out)
  return out
}

describe('renderMarkdown security', () => {
  it('drops script contents entirely', () => {
    const out = renderMarkdown('<script>alert("pwned")</script>Hello there')
    expect(textOf(out)).not.toContain('pwned')
    expect(textOf(out)).toContain('Hello there')
  })

  it('removes images and their event handlers', () => {
    const out = renderMarkdown('<img src=x onerror="alert(1)">Safe text')
    expect(textOf(out)).not.toMatch(/onerror|alert/)
    expect(collect(out, 'img')).toHaveLength(0)
  })

  it('drops iframes', () => {
    const out = renderMarkdown('<iframe src="https://youtube.com/embed/x"></iframe>After')
    expect(textOf(out)).not.toContain('youtube')
    expect(collect(out, 'iframe')).toHaveLength(0)
  })

  it('drops style blocks', () => {
    expect(textOf(renderMarkdown('<style>body{display:none}</style>Visible'))).toBe('Visible')
  })

  it('never turns a javascript: link into an anchor', () => {
    const out = renderMarkdown('[click me](javascript:alert(1))')
    expect(collect(out, 'a')).toHaveLength(0)
    expect(textOf(out)).toContain('click me')
  })

  it('opens https links externally', () => {
    const [anchor] = collect(renderMarkdown('[ok](https://modrinth.com/mod/sodium)'), 'a')
    expect(anchor.props.href).toBe('https://modrinth.com/mod/sodium')
    expect(anchor.props.target).toBe('_blank')
    expect(anchor.props.rel).toMatch(/noopener/)
  })

  it('drops Markdown images but keeps the text around them', () => {
    const out = renderMarkdown('![shot](https://i.imgur.com/x.png) text after')
    expect(textOf(out)).not.toContain('imgur')
    expect(textOf(out)).toContain('text after')
  })
})

describe('renderMarkdown Help options', () => {
  it('turns help: links into buttons that navigate, when asked to', () => {
    const seen = []
    const out = renderMarkdown('See [Branches](help:branches) first.', {
      onHelpLink: (id) => seen.push(id)
    })
    const [button] = collect(out, 'button')
    expect(textOf(button)).toBe('Branches')
    button.props.onClick()
    expect(seen).toEqual(['branches'])
  })

  it('leaves help: links as plain text everywhere else, Modrinth bodies included', () => {
    const out = renderMarkdown('See [Branches](help:branches) first.')
    expect(collect(out, 'button')).toHaveLength(0)
    expect(collect(out, 'a')).toHaveLength(0)
    expect(textOf(out)).toContain('See Branches first.')
  })

  it('does not treat any other scheme as a help link', () => {
    const out = renderMarkdown('[x](javascript:alert(1)) [y](help:../etc)', {
      onHelpLink: () => {}
    })
    expect(collect(out, 'button')).toHaveLength(0)
    expect(collect(out, 'a')).toHaveLength(0)
  })

  it('keeps text in angle brackets only for trusted content', () => {
    const source = '```\njava -jar x.jar <your pack link>\n```'
    expect(textOf(renderMarkdown(source, { trusted: true }))).toContain('<your pack link>')
    expect(textOf(renderMarkdown(source))).not.toContain('<your pack link>')
  })

  it('still escapes trusted content rather than rendering it as HTML', () => {
    const out = renderMarkdown('<img src=x onerror="alert(1)">', { trusted: true })
    expect(collect(out, 'img')).toHaveLength(0)
    expect(textOf(out)).toContain('<img')
  })

  it('renders code fences with the given component', () => {
    const Fake = () => null
    const [block] = collect(renderMarkdown('```\nhello\n```', { CodeBlock: Fake }), Fake)
    expect(block.props.code).toBe('hello')
  })
})

describe('renderMarkdown formatting', () => {
  it('renders headings and inline emphasis', () => {
    const out = renderMarkdown('# Title\n\nSome **bold** and *italic* and `code`.')
    expect(textOf(out)).toContain('Title')
    expect(collect(out, 'strong')).toHaveLength(1)
    expect(collect(out, 'em')).toHaveLength(1)
    expect(collect(out, 'code')).toHaveLength(1)
  })

  it('renders bulleted and numbered lists', () => {
    expect(collect(renderMarkdown('- one\n- two\n- three'), 'li')).toHaveLength(3)
    const ordered = renderMarkdown('1. first\n2. second')
    expect(collect(ordered, 'ol')).toHaveLength(1)
    expect(collect(ordered, 'li')).toHaveLength(2)
  })

  it('renders code fences and blockquotes', () => {
    expect(textOf(collect(renderMarkdown('```\nnpm install\n```'), 'pre'))).toContain('npm install')
    expect(collect(renderMarkdown('> quoted advice'), 'blockquote')).toHaveLength(1)
  })

  it('decodes HTML entities', () => {
    const text = textOf(renderMarkdown('&amp; &lt; &gt; &#39;'))
    expect(text).toContain('& < >')
    expect(text).not.toContain('&amp;')
  })

  it('returns null when there is nothing readable', () => {
    expect(renderMarkdown('')).toBe(null)
    expect(renderMarkdown('   \n\n  ')).toBe(null)
    expect(renderMarkdown('<p>&nbsp;</p>')).toBe(null)
    expect(renderMarkdown(null)).toBe(null)
    expect(renderMarkdown(42)).toBe(null)
  })
})

describe('renderMarkdown regressions from real Modrinth bodies', () => {
  it('does not leak the image URL of a linked image', () => {
    const text = textOf(
      renderMarkdown(
        '[![Buy me a coffee](https://cdn.modrinth.com/a.png)](https://example.com/donate)'
      )
    )
    expect(text).not.toContain('cdn.modrinth.com')
    expect(text).not.toContain('](')
  })

  it('strips HTML comments', () => {
    expect(textOf(renderMarkdown('before <!-- hidden alternate --> after'))).not.toContain('hidden')
  })

  it('parses nested emphasis', () => {
    const out = renderMarkdown('**_bold italic_**')
    expect(collect(out, 'strong')).toHaveLength(1)
    expect(collect(out, 'em')).toHaveLength(1)
    expect(textOf(out)).toBe('bold italic')
  })

  it('terminates on repeated nested emphasis (this once looped forever)', () => {
    const out = renderMarkdown('**_a_** and **_b_** and [**c**](https://e.com) and *_d_*')
    expect(collect(out, 'strong')).toHaveLength(3)
    expect(textOf(collect(out, 'a'))).toBe('c')
  })

  it('turns an HTML-heavy body into readable text with no tags left', () => {
    const body = [
      '<p>&nbsp;</p>',
      '<p><iframe src="https://www.youtube.com/embed/abc" width="638"></iframe></p>',
      '## Installation Requirements',
      '<p>This version runs on <strong>Fabric</strong> and Quilt only.</p>',
      '<div align="center"><img src="https://i.imgur.com/banner.png"></div>',
      '[![Discord](https://cdn.modrinth.com/discord.png)](https://discord.gg/x)',
      '- Requires [Fabric API](https://modrinth.com/mod/fabric-api)'
    ].join('\n')

    const out = renderMarkdown(body)
    const text = textOf(out)
    expect(text).toContain('Installation Requirements')
    expect(text).toContain('Fabric and Quilt only')
    expect(text).not.toMatch(/<[a-z/][^>]*>/i)
    expect(collect(out, 'img')).toHaveLength(0)
    expect(collect(out, 'a').every((a) => /^https?:\/\//.test(a.props.href))).toBe(true)
  })
})

describe('renderMarkdown entity edge cases', () => {
  it('does not crash on a code point beyond Unicode (this used to blank the app)', () => {
    expect(() => renderMarkdown('before &#1114112; after')).not.toThrow()
    expect(textOf(renderMarkdown('before &#1114112; after'))).toContain('&#1114112;')
  })

  it('survives huge, hex and invalid code points', () => {
    for (const entity of [
      '&#99999999999999999999;',
      '&#x110000;',
      '&#xFFFFFFFF;',
      '&#0;',
      '&#55296;'
    ]) {
      expect(() => renderMarkdown(`x ${entity} y`), entity).not.toThrow()
    }
  })

  it('decodes valid hex entities', () => {
    expect(textOf(renderMarkdown('&#x41;&#x1F600;'))).toBe('A\u{1F600}')
  })

  it('decodes each entity only once', () => {
    expect(textOf(renderMarkdown('&amp;#39;'))).toBe('&#39;')
  })
})
