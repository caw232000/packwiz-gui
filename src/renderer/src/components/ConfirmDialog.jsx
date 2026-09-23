import { createPortal } from 'react-dom'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { useEscapeKey, useFocusTrap } from '../lib/hooks'

/**
 * In-app confirmation, replacing the native confirm() calls, which block the
 * whole window and look nothing like the rest of the app.
 *
 * Focus starts on Cancel, so pressing Enter by reflex never confirms a
 * destructive action.
 */
export default function ConfirmDialog({
  title,
  children,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  busy = false,
  onConfirm,
  onCancel
}) {
  useEscapeKey(onCancel, !busy)
  const dialogRef = useFocusTrap()

  // Drawn at the top of the page, so it covers the whole window wherever it is
  // used: inside a .card, whose backdrop-filter makes it the frame for
  // position: fixed, it would only cover that card.
  return createPortal(
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(15, 23, 42, 0.85)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10001,
        padding: '2rem'
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        className="card"
        style={{
          maxWidth: '460px',
          width: '100%',
          marginBottom: 0,
          border: `1px solid ${danger ? 'var(--danger)' : 'var(--border)'}`
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginBottom: '0.9rem',
            color: danger ? 'var(--danger)' : 'var(--text-primary)'
          }}
        >
          <AlertTriangle size={20} style={{ flexShrink: 0 }} />
          <h3 id="confirm-dialog-title" style={{ margin: 0 }}>
            {title}
          </h3>
        </div>

        <div
          style={{
            color: 'var(--text-secondary)',
            fontSize: '0.9rem',
            lineHeight: 1.5,
            marginBottom: '1.5rem'
          }}
        >
          {children}
        </div>

        <div style={{ display: 'flex', gap: '1rem' }}>
          <button
            className="btn btn-secondary"
            data-autofocus
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={onCancel}
            disabled={busy}
          >
            {cancelLabel}
          </button>
          <button
            className="btn"
            style={{
              flex: 1,
              justifyContent: 'center',
              background: danger ? 'var(--danger)' : undefined
            }}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? <RefreshCw size={15} className="spin" /> : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
