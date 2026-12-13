import { FileCheck } from 'lucide-react'

const TAGS = {
  added: { label: 'A', title: 'Added', color: 'var(--success)', rgb: '16, 185, 129' },
  modified: { label: 'M', title: 'Modified', color: 'var(--warning)', rgb: '245, 158, 11' },
  deleted: { label: 'D', title: 'Deleted', color: 'var(--danger)', rgb: '239, 68, 68' },
  renamed: { label: 'R', title: 'Renamed', color: 'var(--accent)', rgb: '56, 189, 248' }
}

/**
 * What the next push will actually contain.
 *
 * The card used to show a bare count, which told you something had changed but
 * not whether you were about to publish a mod you meant to keep local.
 */
export default function ChangedFiles({ status }) {
  if (!status) return null

  const entries = [
    // created and not_added are both "new file" from the user's point of view.
    ...(status.created || []).map((p) => ({ path: p, kind: 'added' })),
    ...(status.not_added || []).map((p) => ({ path: p, kind: 'added' })),
    ...(status.modified || []).map((p) => ({ path: p, kind: 'modified' })),
    ...(status.deleted || []).map((p) => ({ path: p, kind: 'deleted' })),
    ...(status.renamed || []).map((r) => ({
      path: typeof r === 'string' ? r : `${r.from} → ${r.to}`,
      kind: 'renamed'
    }))
  ]

  // git reports a staged new file in both created and not_added.
  const seen = new Set()
  const files = entries.filter((e) => {
    const key = `${e.kind}:${e.path}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  if (files.length === 0) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '1.25rem',
          background: 'rgba(0,0,0,0.2)',
          border: '1px solid var(--border)',
          borderRadius: '0.8rem',
          color: 'var(--text-secondary)',
          fontSize: '0.85rem'
        }}
      >
        <FileCheck size={16} style={{ color: 'var(--success)' }} />
        No local changes — everything here is already committed.
      </div>
    )
  }

  return (
    <div
      style={{
        background: 'rgba(0,0,0,0.2)',
        border: '1px solid var(--border)',
        borderRadius: '0.8rem',
        overflow: 'hidden'
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0.7rem 0.9rem',
          borderBottom: '1px solid var(--border)',
          fontSize: '0.8rem',
          color: 'var(--text-secondary)'
        }}
      >
        <span>Will be committed</span>
        <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{files.length}</span>
      </div>

      <div style={{ maxHeight: '190px', overflowY: 'auto' }}>
        {files.map((f) => {
          const tag = TAGS[f.kind]
          return (
            <div
              key={`${f.kind}-${f.path}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                padding: '0.4rem 0.9rem',
                fontSize: '0.78rem'
              }}
            >
              <span
                data-tip={tag.title}
                style={{
                  flexShrink: 0,
                  width: '1.15rem',
                  height: '1.15rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '0.25rem',
                  background: `rgba(${tag.rgb}, 0.15)`,
                  color: tag.color,
                  fontWeight: 700,
                  fontSize: '0.65rem'
                }}
              >
                {tag.label}
              </span>
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  direction: 'rtl',
                  textAlign: 'left'
                }}
                data-tip={f.path}
              >
                {f.path}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
