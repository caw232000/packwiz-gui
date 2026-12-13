import { BookOpen, Sparkles, MessageSquareWarning } from 'lucide-react'
import { TRACKER_DOCS, TRACKER_CHANGELOG, reportUrl } from '../../../shared/tracker'
import { version } from '../../../../package.json'

/**
 * The project's tracker page: help pages, what's new, and the board for
 * reporting a problem or suggesting something. Links open in the browser.
 */
export default function TrackerLinks({ className = 'tracker-links' }) {
  const links = [
    { href: TRACKER_DOCS, Icon: BookOpen, label: 'Help pages online' },
    { href: TRACKER_CHANGELOG, Icon: Sparkles, label: "What's new" },
    {
      href: reportUrl({ version, platform: navigator.platform }),
      Icon: MessageSquareWarning,
      label: 'Report a problem or suggest something'
    }
  ]
  return (
    <div className={className}>
      {links.map(({ href, Icon, label }) => (
        <a key={label} href={href} target="_blank" rel="noreferrer noopener">
          <Icon size={15} />
          {label}
        </a>
      ))}
    </div>
  )
}
