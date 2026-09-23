import { useState, useEffect } from 'react'
import {
  X,
  RefreshCw,
  Download,
  Check,
  ExternalLink,
  AlertTriangle,
  Users,
  Scale,
  Monitor,
  Server,
  Clock
} from 'lucide-react'
import { renderMarkdown } from '../lib/markdown'
import { useEscapeKey, useFocusTrap } from '../lib/hooks'
import { safeExternalUrl } from '../../../shared/links'

const compactNumber = (n) => {
  if (n == null) return '—'
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`
  return String(n)
}

const relativeDate = (iso) => {
  if (!iso) return '—'
  const days = Math.floor((Date.now() - new Date(iso)) / 86_400_000)
  if (Number.isNaN(days)) return '—'
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 30) return `${days} days ago`
  if (days < 365) return `${Math.floor(days / 30)} months ago`
  return `${Math.floor(days / 365)} years ago`
}

const SIDE_LABEL = { required: 'Required', optional: 'Optional', unsupported: 'No', unknown: '?' }

/**
 * Full project preview: screenshots, description and metadata, so a mod can be
 * judged without leaving the app for a browser.
 */
export default function ModPreview({ kind = 'mod', hit, installed, onClose, onAdd }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [versions, setVersions] = useState(null)
  const [chosenVersion, setChosenVersion] = useState('')
  const [activeImage, setActiveImage] = useState(0)

  useEscapeKey(onClose)
  const dialogRef = useFocusTrap()

  useEffect(() => {
    let cancelled = false

    window.api.modrinthProject(hit.projectId).then((res) => {
      if (cancelled) return
      if (res.ok) setData(res.data)
      else setError(res.error)
    })

    window.api.modrinthVersions(hit.projectId, { kind }).then((res) => {
      if (cancelled) return
      setVersions(res.ok ? res.data : [])
    })

    return () => {
      cancelled = true
    }
  }, [hit.projectId, kind])

  const body = data ? renderMarkdown(data.body) : null
  const gallery = data?.gallery || []
  const current = gallery[activeImage]

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(15, 23, 42, 0.9)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9998,
        padding: '2rem'
      }}
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={hit.title}
        className="card"
        style={{
          maxWidth: '720px',
          width: '100%',
          maxHeight: '100%',
          marginBottom: 0,
          border: '1px solid var(--accent)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.9rem', flexShrink: 0 }}>
          {hit.iconUrl ? (
            <img
              src={hit.iconUrl}
              alt=""
              width={52}
              height={52}
              style={{ borderRadius: '0.5rem', flexShrink: 0, objectFit: 'cover' }}
            />
          ) : (
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: '0.5rem',
                background: 'rgba(255,255,255,0.06)',
                flexShrink: 0
              }}
            />
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: '1.15rem' }}>{hit.title}</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              by {hit.author}
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-secondary)',
              cursor: 'pointer'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable content */}
        <div style={{ flex: 1, overflowY: 'auto', marginTop: '1rem', paddingRight: '0.25rem' }}>
          {!data && !error && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                color: 'var(--text-secondary)',
                fontSize: '0.85rem',
                padding: '2rem 0',
                justifyContent: 'center'
              }}
            >
              <RefreshCw size={14} className="spin" /> Loading project&hellip;
            </div>
          )}

          {error && (
            <div
              style={{
                display: 'flex',
                gap: '0.6rem',
                padding: '0.8rem',
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                borderRadius: '0.4rem',
                color: 'var(--danger)',
                fontSize: '0.85rem'
              }}
            >
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>{error}</span>
            </div>
          )}

          {data && (
            <>
              {/* Screenshots */}
              {gallery.length > 0 && (
                <div style={{ marginBottom: '1.25rem' }}>
                  <img
                    src={current.rawUrl}
                    alt={current.title}
                    style={{
                      width: '100%',
                      maxHeight: '320px',
                      objectFit: 'contain',
                      borderRadius: '0.5rem',
                      background: 'rgba(0,0,0,0.35)'
                    }}
                  />
                  {(current.title || current.description) && (
                    <div
                      style={{
                        fontSize: '0.75rem',
                        color: 'var(--text-secondary)',
                        marginTop: '0.4rem'
                      }}
                    >
                      {current.title}
                      {current.description ? ` — ${current.description}` : ''}
                    </div>
                  )}

                  {gallery.length > 1 && (
                    <div
                      style={{
                        display: 'flex',
                        gap: '0.5rem',
                        overflowX: 'auto',
                        marginTop: '0.6rem'
                      }}
                    >
                      {gallery.map((g, i) => (
                        <button
                          key={g.url}
                          onClick={() => setActiveImage(i)}
                          style={{
                            padding: 0,
                            border:
                              i === activeImage
                                ? '2px solid var(--accent)'
                                : '2px solid transparent',
                            borderRadius: '0.35rem',
                            background: 'transparent',
                            cursor: 'pointer',
                            flexShrink: 0,
                            lineHeight: 0
                          }}
                        >
                          <img
                            src={g.url}
                            alt={g.title}
                            style={{ height: '52px', borderRadius: '0.25rem', objectFit: 'cover' }}
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Summary */}
              <p style={{ fontSize: '0.95rem', lineHeight: 1.6, marginBottom: '1rem' }}>
                {data.description}
              </p>

              {/* Facts */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                  gap: '0.75rem',
                  padding: '0.85rem',
                  background: 'rgba(0,0,0,0.22)',
                  borderRadius: '0.5rem',
                  marginBottom: '1rem',
                  fontSize: '0.78rem'
                }}
              >
                <Fact
                  icon={<Download size={13} />}
                  label="Downloads"
                  value={compactNumber(data.downloads)}
                />
                <Fact
                  icon={<Users size={13} />}
                  label="Followers"
                  value={compactNumber(data.followers)}
                />
                <Fact
                  icon={<Clock size={13} />}
                  label="Updated"
                  value={relativeDate(data.updated)}
                />
                <Fact
                  icon={<Monitor size={13} />}
                  label="Client"
                  value={SIDE_LABEL[data.clientSide] || data.clientSide}
                />
                <Fact
                  icon={<Server size={13} />}
                  label="Server"
                  value={SIDE_LABEL[data.serverSide] || data.serverSide}
                />
                <Fact icon={<Scale size={13} />} label="License" value={data.license?.id || '—'} />
              </div>

              {/* Categories */}
              {data.categories.length > 0 && (
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '0.4rem',
                    marginBottom: '1.25rem'
                  }}
                >
                  {data.categories.map((c) => (
                    <span
                      key={c}
                      className="status-badge"
                      style={{
                        background: 'rgba(56, 189, 248, 0.1)',
                        color: 'var(--accent)',
                        border: '1px solid rgba(56, 189, 248, 0.25)',
                        textTransform: 'capitalize'
                      }}
                    >
                      {c}
                    </span>
                  ))}
                </div>
              )}

              {/* Description body */}
              {body ? (
                <div style={{ fontSize: '0.85rem', color: 'var(--text-primary)' }}>{body}</div>
              ) : (
                <div
                  style={{
                    fontSize: '0.85rem',
                    color: 'var(--text-secondary)',
                    fontStyle: 'italic'
                  }}
                >
                  This project has no additional description.
                </div>
              )}

              <p style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '1rem' }}>
                Formatting, embedded videos and images from other sites are not shown here. Open the
                project page for the full description.
              </p>

              {/* Links */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '1rem' }}>
                {[
                  ['Modrinth page', data.links.page],
                  ['Source', data.links.source],
                  ['Issues', data.links.issues],
                  ['Wiki', data.links.wiki],
                  ['Discord', data.links.discord]
                ]
                  // These come from third-party API data, so only plain web links
                  // become buttons (see src/shared/links.js).
                  .map(([label, url]) => [label, safeExternalUrl(url)])
                  .filter(([, url]) => url)
                  .map(([label, url]) => (
                    <a
                      key={label}
                      href={url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="btn btn-secondary"
                      style={{ fontSize: '0.75rem', padding: '0.35rem 0.7rem' }}
                    >
                      {label} <ExternalLink size={12} />
                    </a>
                  ))}
              </div>
            </>
          )}
        </div>

        {/* Actions */}
        <div
          style={{
            display: 'flex',
            gap: '0.75rem',
            alignItems: 'center',
            borderTop: '1px solid var(--border)',
            paddingTop: '1rem',
            marginTop: '1rem',
            flexShrink: 0
          }}
        >
          {versions && versions.length > 0 && !installed && (
            <div style={{ flex: 1, minWidth: 0 }}>
              <select
                value={chosenVersion}
                onChange={(e) => setChosenVersion(e.target.value)}
                style={{ marginTop: 0, fontSize: '0.8rem' }}
              >
                <option value="">Latest compatible ({versions[0].versionNumber})</option>
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.versionNumber}
                    {v.type !== 'release' ? ` · ${v.type}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div style={{ flex: versions && versions.length > 0 && !installed ? 0 : 1 }} />

          <button className="btn btn-secondary" onClick={onClose} style={{ flexShrink: 0 }}>
            Close
          </button>

          {installed ? (
            <span
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.3rem',
                color: 'var(--success)',
                fontSize: '0.85rem',
                flexShrink: 0
              }}
            >
              <Check size={15} /> Installed
            </span>
          ) : (
            <button
              className="btn"
              style={{ flexShrink: 0 }}
              onClick={() => onAdd(chosenVersion || null)}
              disabled={!data}
            >
              <Download size={15} /> Add to pack
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function Fact({ icon, label, value }) {
  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.3rem',
          color: 'var(--text-secondary)',
          marginBottom: '0.15rem'
        }}
      >
        {icon}
        {label}
      </div>
      <div style={{ fontWeight: 600, textTransform: 'capitalize' }}>{value}</div>
    </div>
  )
}
