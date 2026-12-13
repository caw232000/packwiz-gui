import { useState } from 'react'
import { ClipboardPaste, Check } from 'lucide-react'

/**
 * A visible paste affordance for URL fields.
 *
 * Right-click now opens a proper context menu (see attachContextMenu in
 * src/main/index.js) and Ctrl+V has always worked, but neither is discoverable
 * for someone who has just copied a repository link from a browser.
 */
export default function PasteButton({ onPaste, disabled, title = 'Paste from clipboard' }) {
  const [justPasted, setJustPasted] = useState(false)

  const handleClick = async () => {
    try {
      const text = await navigator.clipboard.readText()
      if (!text) return
      onPaste(text.trim())
      setJustPasted(true)
      setTimeout(() => setJustPasted(false), 1200)
    } catch {
      // Clipboard access can be refused; Ctrl+V and the context menu remain.
      onPaste(null, 'Could not read the clipboard. Use Ctrl+V or right-click instead.')
    }
  }

  return (
    <button
      type="button"
      className="btn btn-secondary"
      onClick={handleClick}
      disabled={disabled}
      data-tip={title}
      style={{ flexShrink: 0, padding: '0.5rem 0.8rem' }}
    >
      {justPasted ? (
        <Check size={15} style={{ color: 'var(--success)' }} />
      ) : (
        <ClipboardPaste size={15} />
      )}
      Paste
    </button>
  )
}
