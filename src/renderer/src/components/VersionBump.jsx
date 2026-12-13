import { useState, useEffect, useCallback } from 'react'
import { Tag, RefreshCw } from 'lucide-react'
import { bump } from '../lib/version'
import InfoTip from './InfoTip'

/**
 * Bump the pack version next to the push controls.
 *
 * Releasing used to mean leaving this tab for Settings, editing the version,
 * saving, and coming back.
 */
export default function VersionBump({ onChanged }) {
  const [version, setVersion] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    const res = await window.api.readConfig()
    setVersion(res?.config?.version ?? null)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (version == null) return null

  const apply = async (level) => {
    const next = bump(version, level)
    if (!next) {
      setError(
        'This pack version is not a number like 1.2.3, so it cannot be bumped automatically.'
      )
      return
    }

    setBusy(true)
    setError(null)
    const res = await window.api.updateConfig({ version: next })
    setBusy(false)

    if (!res.success) {
      setError(res.error)
      return
    }
    setVersion(next)
    onChanged()
  }

  const preview = (level) => bump(version, level)

  return (
    <div style={{ marginBottom: '1rem' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
          flexWrap: 'wrap'
        }}
      >
        <Tag size={14} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
        <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
          Pack version <InfoTip tip="github.versionBump" label="Pack version" />
        </span>
        <strong style={{ color: 'var(--accent)', fontSize: '0.9rem' }}>{version}</strong>

        <div style={{ flex: 1 }} />

        {busy ? (
          <RefreshCw size={14} className="spin" style={{ color: 'var(--accent)' }} />
        ) : (
          ['patch', 'minor', 'major'].map((level) => (
            <button
              key={level}
              onClick={() => apply(level)}
              disabled={!preview(level)}
              data-tip={preview(level) ? `Bump to ${preview(level)}` : 'Version is not numeric'}
              style={{
                background: 'transparent',
                border: '1px solid var(--border)',
                borderRadius: '0.35rem',
                color: 'var(--text-secondary)',
                cursor: preview(level) ? 'pointer' : 'not-allowed',
                fontSize: '0.72rem',
                padding: '0.2rem 0.5rem',
                textTransform: 'capitalize'
              }}
            >
              +{level}
            </button>
          ))
        )}
      </div>

      {error && (
        <div style={{ fontSize: '0.75rem', color: 'var(--danger)', marginTop: '0.4rem' }}>
          {error}
        </div>
      )}
    </div>
  )
}
