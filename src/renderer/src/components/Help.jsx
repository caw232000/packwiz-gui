import { useEffect, useRef } from 'react'
import CodeBlock from './CodeBlock'
import ShareCard from './ShareCard'
import TrackerLinks from './TrackerLinks'
import { renderMarkdown } from '../lib/markdown'
import { ARTICLES, HELP_GROUPS, DEFAULT_ARTICLE, articleSections } from '../help'

function ShareSlot() {
  return <ShareCard variant="inline" />
}

// Live components an article can place with a <!-- name --> marker.
const SLOTS = { 'share-card': ShareSlot }

/** The Help tab: an article list, and the chosen article. */
export default function Help({ articleId, onNavigate }) {
  const article = ARTICLES[articleId] || ARTICLES[DEFAULT_ARTICLE]
  const topRef = useRef(null)

  // Following a link to another article starts it from the top.
  useEffect(() => {
    topRef.current?.scrollIntoView?.({ block: 'start' })
  }, [article.id])

  return (
    <div className="help-layout">
      <nav aria-label="Help articles" className="help-nav">
        {HELP_GROUPS.map((group) => (
          <div key={group.title} style={{ marginBottom: '1rem' }}>
            <div className="help-nav-group">{group.title}</div>
            {group.ids.map((id) => (
              <button
                key={id}
                type="button"
                className={`help-nav-item ${id === article.id ? 'active' : ''}`}
                aria-current={id === article.id ? 'page' : undefined}
                onClick={() => onNavigate(id)}
              >
                {ARTICLES[id].title}
              </button>
            ))}
          </div>
        ))}
        <div className="help-nav-group">More help</div>
        <TrackerLinks className="tracker-links help-nav-links" />
      </nav>

      <article ref={topRef} className="card help-article">
        <h2 style={{ marginBottom: '1rem' }}>{article.title}</h2>
        {articleSections(article.body).map((section, i) => {
          if (section.slot) {
            const Slot = SLOTS[section.slot]
            return Slot ? <Slot key={i} /> : null
          }
          return (
            <div key={i}>
              {renderMarkdown(section.markdown, {
                trusted: true,
                onHelpLink: onNavigate,
                CodeBlock
              })}
            </div>
          )
        })}
      </article>
    </div>
  )
}
