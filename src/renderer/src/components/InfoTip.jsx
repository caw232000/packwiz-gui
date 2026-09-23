import { useState, useId, useCallback } from 'react'
import { Info } from 'lucide-react'
import { useOutsideClick } from '../lib/hooks'
import { useHelp } from '../lib/help'
import { TIPS } from '../help/tips'

/**
 * A small (i) button: a short "what does this do?" answer, and a link to the
 * Help article with the full story.
 *
 * It is a real button rather than a hover-only title tooltip, so it works from
 * the keyboard. `tip` names an entry in help/tips.js; `align="right"` opens
 * the answer leftwards, for buttons near the right edge.
 */
export default function InfoTip({ tip, label, align = 'left' }) {
  const entry = TIPS[tip]
  const [open, setOpen] = useState(false)
  const popoverId = useId()
  const { openHelp } = useHelp()

  const close = useCallback(() => setOpen(false), [])
  const ref = useOutsideClick(close, open)

  if (!entry) return null

  return (
    <span
      ref={ref}
      className="info-tip"
      // Escape is handled here rather than on the window, and stopped, so it
      // closes the answer without also closing a dialog the button sits in.
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation()
          close()
        }
      }}
    >
      <button
        type="button"
        className="info-tip-button"
        aria-label={label ? `About ${label}` : 'What is this?'}
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <Info size={14} />
      </button>
      {open && (
        <span id={popoverId} role="note" className={`info-tip-popover ${align}`}>
          <span className="info-tip-text">{entry.text}</span>
          <button
            type="button"
            className="help-link"
            onClick={() => {
              close()
              openHelp(entry.article)
            }}
          >
            Learn more
          </button>
        </span>
      )}
    </span>
  )
}
