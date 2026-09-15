import { AlertTriangle, CheckCircle, Info, X } from 'lucide-react'

const TONES = {
  error: { color: 'var(--danger)', rgb: '239, 68, 68', Icon: AlertTriangle },
  success: { color: 'var(--success)', rgb: '16, 185, 129', Icon: CheckCircle },
  warning: { color: 'var(--warning)', rgb: '245, 158, 11', Icon: AlertTriangle },
  info: { color: 'var(--accent)', rgb: '56, 189, 248', Icon: Info }
}

/**
 * Inline, dismissible message.
 *
 * Replaces the native alert() calls: those block the whole window, cannot be
 * styled, and looked nothing like the rest of the app.
 */
export default function Banner({ tone = 'error', title, children, onDismiss, style }) {
  const { color, rgb, Icon } = TONES[tone] || TONES.error

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '0.65rem',
        padding: '0.8rem 1rem',
        background: `rgba(${rgb}, 0.1)`,
        border: `1px solid rgba(${rgb}, 0.3)`,
        borderRadius: '0.5rem',
        marginBottom: '1.25rem',
        fontSize: '0.85rem',
        ...style
      }}
    >
      <Icon size={16} style={{ color, flexShrink: 0, marginTop: '2px' }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        {title && (
          <div style={{ fontWeight: 600, color, marginBottom: children ? '0.2rem' : 0 }}>
            {title}
          </div>
        )}
        {children && (
          <div
            style={{
              color: 'var(--text-secondary)',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word'
            }}
          >
            {children}
          </div>
        )}
      </div>
      {onDismiss && (
        <button
          onClick={onDismiss}
          aria-label="Dismiss"
          style={{
            background: 'transparent',
            border: 'none',
            color,
            cursor: 'pointer',
            padding: 0,
            flexShrink: 0
          }}
        >
          <X size={15} />
        </button>
      )}
    </div>
  )
}
