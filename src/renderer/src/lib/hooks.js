import { useEffect, useRef } from 'react'

/**
 * Close on Escape.
 *
 * Every modal in the app is a plain fixed-position div, so nothing handled the
 * Escape key: the only way out of a dialog was to find its Cancel button.
 */
export function useEscapeKey(onEscape, active = true) {
  useEffect(() => {
    if (!active) return

    const handler = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onEscape()
      }
    }

    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onEscape, active])
}

/**
 * Close when the user clicks anything outside the returned ref.
 * Used by dropdowns, which otherwise stay open until clicked again.
 */
export function useOutsideClick(onOutside, active = true) {
  const ref = useRef(null)

  useEffect(() => {
    if (!active) return

    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onOutside()
    }

    // mousedown rather than click: this must fire before a button inside the
    // dropdown re-toggles it.
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [onOutside, active])

  return ref
}

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(',')

/**
 * Keep keyboard focus inside a dialog while it is open, and hand it back to
 * whatever had it when the dialog closes.
 *
 * The modals are plain fixed-position divs, so Tab used to walk straight out of
 * a dialog into the page hidden behind it. An element marked data-autofocus
 * receives focus first.
 */
export function useFocusTrap(active = true) {
  const ref = useRef(null)

  useEffect(() => {
    const node = ref.current
    if (!active || !node) return

    const previous = document.activeElement
    const items = () =>
      Array.from(node.querySelectorAll(FOCUSABLE)).filter((el) => el.getClientRects().length > 0)

    if (!node.contains(document.activeElement)) {
      const preferred = node.querySelector('[data-autofocus]') || items()[0]
      if (preferred) preferred.focus()
    }

    const onKeyDown = (e) => {
      if (e.key !== 'Tab') return
      const list = items()
      if (list.length === 0) {
        e.preventDefault()
        return
      }
      const first = list[0]
      const last = list[list.length - 1]
      if (!node.contains(document.activeElement)) {
        e.preventDefault()
        first.focus()
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (previous && document.contains(previous) && typeof previous.focus === 'function') {
        previous.focus()
      }
    }
  }, [active])

  return ref
}
