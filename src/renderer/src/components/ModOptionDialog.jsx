import { useState } from 'react'
import { ListChecks, RefreshCw } from 'lucide-react'
import { useEscapeKey, useFocusTrap } from '../lib/hooks'
import { OPTION_DESCRIPTION_MAX } from '../../../shared/contentSources'

const checkRow = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: '0.6rem',
  marginBottom: '0.9rem',
  cursor: 'pointer'
}

const hint = { fontSize: '0.8rem', color: 'var(--text-secondary)' }

/**
 * Edit a file's packwiz [option] table: whether players may leave it out,
 * whether it starts switched on, and the description they choose by.
 */
export default function ModOptionDialog({ mod, busy = false, onSave, onCancel }) {
  const [optional, setOptional] = useState(!!mod.option)
  // A file being made optional starts switched on, so exports and installers
  // keep including it until a player turns it off.
  const [enabledByDefault, setEnabledByDefault] = useState(mod.option ? mod.option.default : true)
  const [description, setDescription] = useState(mod.option?.description ?? '')

  useEscapeKey(onCancel, !busy)
  const dialogRef = useFocusTrap()

  const submit = (e) => {
    e.preventDefault()
    onSave({ optional, default: enabledByDefault, description })
  }

  return (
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
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="mod-option-title"
        className="card"
        onSubmit={submit}
        style={{
          maxWidth: '480px',
          width: '100%',
          marginBottom: 0,
          border: '1px solid var(--border)'
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginBottom: '0.9rem'
          }}
        >
          <ListChecks size={20} style={{ flexShrink: 0, color: 'var(--accent)' }} />
          <h3 id="mod-option-title" style={{ margin: 0 }}>
            {mod.name}: optional
          </h3>
        </div>

        <p
          style={{
            color: 'var(--text-secondary)',
            fontSize: '0.9rem',
            lineHeight: 1.5,
            marginBottom: '1.2rem'
          }}
        >
          Players can leave an optional file out. packwiz-installer asks which ones to install,
          Modrinth exports mark them optional, and CurseForge exports include them switched off
          unless they are on by default.
        </p>

        <label style={checkRow}>
          <input
            type="checkbox"
            data-autofocus
            checked={optional}
            onChange={(e) => setOptional(e.target.checked)}
            disabled={busy}
            style={{ width: 'auto', marginTop: '0.15rem' }}
          />
          <span>
            <strong>Optional</strong>
            <div style={hint}>Players can choose not to install this file.</div>
          </span>
        </label>

        <label style={{ ...checkRow, opacity: optional ? 1 : 0.5 }}>
          <input
            type="checkbox"
            checked={optional && enabledByDefault}
            onChange={(e) => setEnabledByDefault(e.target.checked)}
            disabled={busy || !optional}
            style={{ width: 'auto', marginTop: '0.15rem' }}
          />
          <span>
            <strong>On by default</strong>
            <div style={hint}>Selected unless the player turns it off.</div>
          </span>
        </label>

        <label style={{ display: 'block', marginBottom: '1.5rem', opacity: optional ? 1 : 0.5 }}>
          <strong>Description</strong>
          <div style={hint}>Shown to players when they choose.</div>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={OPTION_DESCRIPTION_MAX}
            placeholder="e.g. Better performance on low-end PCs"
            disabled={busy || !optional}
          />
        </label>

        <div style={{ display: 'flex', gap: '1rem' }}>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={onCancel}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn"
            style={{ flex: 1, justifyContent: 'center' }}
            disabled={busy}
          >
            {busy ? <RefreshCw size={15} className="spin" /> : 'Save'}
          </button>
        </div>
      </form>
    </div>
  )
}
