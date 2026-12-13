import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

// Long enough that sweeping the mouse across a row does not flash labels.
const DELAY = 300
// Space between a label and its element, and between a label and the window edge.
const GAP = 6
const EDGE = 8

/**
 * Hover labels for every element with a data-tip attribute.
 *
 * The browser's own title tooltips did not appear in the app, and never appear
 * on keyboard focus; these do both. One label for the whole app, drawn at the
 * top of the page: drawn beside its element, a label was clipped by scrolling
 * lists and trapped inside cards. It shows above its element, or below with
 * data-tip-pos="below", and moves to the other side when there is no room.
 * Mounted once, in App.
 */
export default function Tooltips() {
  const [tip, setTip] = useState(null)
  const ref = useRef(null)

  useEffect(() => {
    let timer = null
    let current = null

    const hide = () => {
      clearTimeout(timer)
      current = null
      setTip(null)
    }

    const show = (el, delay) => {
      clearTimeout(timer)
      current = el
      timer = setTimeout(() => {
        const text = el.getAttribute('data-tip')
        if (!el.isConnected || !text) return
        setTip({
          text,
          below: el.getAttribute('data-tip-pos') === 'below',
          rect: el.getBoundingClientRect()
        })
      }, delay)
    }

    const onOver = (e) => {
      const el = e.target.closest?.('[data-tip]')
      if (el === current) return
      if (el) show(el, DELAY)
      else hide()
    }

    // Keyboard focus only: a mouse click also focuses, and the label would
    // then stay up after the pointer had left.
    const onFocus = (e) => {
      const el = e.target.closest?.('[data-tip]')
      if (el && e.target.matches(':focus-visible')) show(el, DELAY)
    }

    const onBlur = (e) => {
      if (current?.contains(e.target)) hide()
    }

    const onKey = (e) => {
      if (e.key === 'Escape') hide()
    }

    document.addEventListener('pointerover', onOver)
    document.addEventListener('focusin', onFocus)
    document.addEventListener('focusout', onBlur)
    document.addEventListener('pointerdown', hide)
    document.addEventListener('keydown', onKey)
    // Captured, as scrolling any list moves the element out from under its label.
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    window.addEventListener('blur', hide)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('pointerover', onOver)
      document.removeEventListener('focusin', onFocus)
      document.removeEventListener('focusout', onBlur)
      document.removeEventListener('pointerdown', hide)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
      window.removeEventListener('blur', hide)
    }
  }, [])

  // Placed once its size is known, before it is painted.
  useLayoutEffect(() => {
    const label = ref.current
    if (!tip || !label) return
    const { rect } = tip
    const { width, height } = label.getBoundingClientRect()
    const above = rect.top - GAP - height
    const below = rect.bottom + GAP
    const fitsAbove = above >= EDGE
    const fitsBelow = below + height <= window.innerHeight - EDGE
    const top = (tip.below ? fitsBelow || !fitsAbove : !fitsAbove && fitsBelow) ? below : above
    const centred = rect.left + rect.width / 2 - width / 2
    const left = Math.max(EDGE, Math.min(centred, window.innerWidth - EDGE - width))
    label.style.top = `${Math.max(EDGE, top)}px`
    label.style.left = `${left}px`
    label.style.visibility = 'visible'
  }, [tip])

  if (!tip) return null
  return createPortal(
    <div ref={ref} role="tooltip" className="tooltip">
      {tip.text}
    </div>,
    document.body
  )
}
