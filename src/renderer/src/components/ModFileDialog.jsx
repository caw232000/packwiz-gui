import { useState } from 'react'
import { SlidersHorizontal, RefreshCw } from 'lucide-react'
import { useEscapeKey, useFocusTrap } from '../lib/hooks'
import { OPTION_DESCRIPTION_MAX } from '../../../shared/contentSources'
import { SIDE_CHOICES, isSide } from '../lib/sides'
import InfoTip from './InfoTip'

// One shape for every section: a title, an explanation, then the controls. The
// sizes are defined once here so the sections cannot drift apart.
const section = { marginBottom: '1.5rem' }
const sectionTitle = { display: 'block', fontSize: '0.95rem', fontWeight: 600 }
const hint = {
  fontSize: '0.8rem',
  color: 'var(--text-secondary)',
  lineHeight: 1.5,
  marginTop: '0.2rem'
}
const checkRow = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.6rem',
  marginTop: '0.7rem',
  fontSize: '0.85rem',
  cursor: 'pointer'
}
const subLabel = {
  display: 'block',
  fontSize: '0.8rem',
  color: 'var(--text-secondary)',
  marginTop: '1rem'
}

/**
 * The settings packwiz keeps in a file's own .pw.toml and has no command for:
 * which side it installs on, and the [option] table that lets players leave it
 * out.
 */
export default function ModFileDialog({ mod, busy = false, onSave, onCancel }) {
  const [side, setSide] = useState(isSide(mod.side) ? mod.side : 'both')
  const [optional, setOptional] = useState(!!mod.option)
  // A file being made optional starts switched on, so exports and installers
  // keep including it until a player turns it off.
  const [enabledByDefault, setEnabledByDefault] = useState(mod.option ? mod.option.default : true)
  const [description, setDescription] = useState(mod.option?.description ?? '')

  useEscapeKey(onCancel, !busy)
  const dialogRef = useFocusTrap()

  const submit = (e) => {
    e.preventDefault()
    onSave({ side, optional, default: enabledByDefault, description })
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
        aria-labelledby="mod-file-title"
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
            marginBottom: '1.5rem'
          }}
        >
          <SlidersHorizontal size={20} style={{ flexShrink: 0, color: 'var(--accent)' }} />
          <h3 id="mod-file-title" style={{ margin: 0 }}>
            {mod.name}
          </h3>
          <InfoTip tip="file.settings" label="File settings" />
        </div>

        <div style={section}>
          <label>
            <span style={sectionTitle}>Side</span>
            <span style={hint}>
              Where this file installs. packwiz sets it when the file is added, from the mod&apos;s
              own metadata where there is any; override it here when that is wrong.
            </span>
            <select
              data-autofocus
              value={side}
              onChange={(e) => setSide(e.target.value)}
              disabled={busy}
            >
              {SIDE_CHOICES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div style={section}>
          <span style={sectionTitle}>Optional</span>
          <span style={hint}>
            packwiz-installer asks players which optional files to install. Modrinth exports mark
            them optional, and CurseForge exports include them switched off unless they are on by
            default.
          </span>

          <label style={checkRow}>
            <input
              type="checkbox"
              checked={optional}
              onChange={(e) => setOptional(e.target.checked)}
              disabled={busy}
              style={{ width: 'auto', margin: 0 }}
            />
            Players can choose not to install this file
          </label>

          <label style={{ ...checkRow, opacity: optional ? 1 : 0.5 }}>
            <input
              type="checkbox"
              checked={optional && enabledByDefault}
              onChange={(e) => setEnabledByDefault(e.target.checked)}
              disabled={busy || !optional}
              style={{ width: 'auto', margin: 0 }}
            />
            Start switched on, unless a player turns it off
          </label>

          <label style={{ opacity: optional ? 1 : 0.5 }}>
            <span style={subLabel}>Description, shown to players when they choose</span>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={OPTION_DESCRIPTION_MAX}
              placeholder="e.g. Better performance on low-end PCs"
              disabled={busy || !optional}
              style={{ marginTop: '0.3rem' }}
            />
          </label>
        </div>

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
