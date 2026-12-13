import { useState, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { GitBranch, RefreshCw, Plus, Check, Cloud, AlertTriangle, X, Trash2 } from 'lucide-react'
import { useEscapeKey, useOutsideClick, useFocusTrap } from '../lib/hooks'

/**
 * Branch switcher. The push handler always pushes the checked-out branch, so
 * switching here is what lets a loadout be tried on a test branch before it is
 * merged into main and reaches everyone.
 */
export default function BranchPicker({ onSwitched, refreshKey = 0 }) {
  const [state, setState] = useState(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  // Branch queued for deletion, held until the user confirms.
  const [confirmDelete, setConfirmDelete] = useState(null)

  // The dropdown stays open over other controls otherwise.
  const closeMenu = useCallback(() => {
    setOpen(false)
    setCreating(false)
  }, [])
  const menuRef = useOutsideClick(closeMenu, open && !confirmDelete)
  useEscapeKey(closeMenu, open && !confirmDelete)

  const load = useCallback(async () => {
    const res = await window.api.gitBranches()
    setState(res)
  }, [])

  // Reload when git state changes elsewhere on the tab, not just on mount.
  useEffect(() => {
    load()
  }, [load, refreshKey])

  const switchTo = async (name, create = false) => {
    setBusy(true)
    setError(null)

    const res = await window.api.gitSwitchBranch({ name, create })

    setBusy(false)
    if (!res.success) {
      setError(res.error)
      return
    }

    setOpen(false)
    setCreating(false)
    setNewName('')
    await load()
    onSwitched()
  }

  const removeBranch = async (name, { force = false, alsoRemote = false } = {}) => {
    setBusy(true)
    setError(null)

    const res = await window.api.gitDeleteBranch({ name, force, alsoRemote })

    setBusy(false)
    if (!res.success) {
      // An unmerged branch needs an explicit second confirmation.
      if (res.notMerged) {
        setConfirmDelete((prev) => ({ ...prev, name, notMerged: true, message: res.error }))
        return
      }
      setError(res.error)
      setConfirmDelete(null)
      return
    }

    setConfirmDelete(null)
    if (res.remoteError)
      setError(`Deleted locally, but the remote copy could not be removed: ${res.remoteError}`)
    await load()
    onSwitched()
  }

  if (!state) {
    return (
      <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--accent)' }}>
        <RefreshCw size={20} className="spin" />
      </div>
    )
  }

  if (!state.success) {
    return <div style={{ fontSize: '1rem', color: 'var(--text-secondary)' }}>{state.error}</div>
  }

  const others = [
    ...state.local.filter((b) => b !== state.current).map((b) => ({ name: b, remote: false })),
    ...state.remoteOnly.map((b) => ({ name: b, remote: true }))
  ]

  return (
    <div style={{ position: 'relative' }} ref={menuRef}>
      <button
        onClick={() => setOpen((v) => !v)}
        style={{
          background: 'transparent',
          border: 'none',
          padding: 0,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '0.4rem',
          color: 'var(--accent)',
          fontSize: '1.6rem',
          fontWeight: 700,
          maxWidth: '100%'
        }}
        data-tip="Switch branch"
        data-tip-pos="below"
      >
        <GitBranch size={20} style={{ flexShrink: 0 }} />
        <span
          style={{
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {state.current || 'none'}
        </span>
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 0.5rem)',
            left: 0,
            minWidth: '260px',
            maxWidth: '320px',
            background: '#111c31',
            border: '1px solid var(--border)',
            borderRadius: '0.6rem',
            boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
            zIndex: 50,
            overflow: 'hidden'
          }}
        >
          {state.uncommitted > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.5rem',
                padding: '0.7rem 0.9rem',
                background: 'rgba(245, 158, 11, 0.12)',
                borderBottom: '1px solid var(--border)',
                fontSize: '0.75rem',
                color: 'var(--warning)'
              }}
            >
              <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: '1px' }} />
              <span>
                {state.uncommitted} uncommitted change{state.uncommitted === 1 ? '' : 's'} will move
                with you.
              </span>
            </div>
          )}

          {error && (
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.5rem',
                padding: '0.7rem 0.9rem',
                background: 'rgba(239, 68, 68, 0.12)',
                borderBottom: '1px solid var(--border)',
                fontSize: '0.75rem',
                color: 'var(--danger)'
              }}
            >
              <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: '1px' }} />
              <span style={{ flex: 1, wordBreak: 'break-word' }}>{error}</span>
              <button
                onClick={() => setError(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--danger)',
                  cursor: 'pointer'
                }}
              >
                <X size={12} />
              </button>
            </div>
          )}

          <div style={{ maxHeight: '240px', overflowY: 'auto' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.6rem 0.9rem',
                fontSize: '0.85rem',
                color: 'var(--success)'
              }}
            >
              <Check size={14} style={{ flexShrink: 0 }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {state.current}
              </span>
            </div>

            {others.map((b) => (
              <div
                key={`${b.remote ? 'r' : 'l'}-${b.name}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  borderTop: '1px solid var(--border)'
                }}
              >
                <button
                  onClick={() => switchTo(b.name)}
                  disabled={busy}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    flex: 1,
                    minWidth: 0,
                    padding: '0.6rem 0.9rem',
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-primary)',
                    cursor: busy ? 'default' : 'pointer',
                    fontSize: '0.85rem',
                    textAlign: 'left'
                  }}
                >
                  {b.remote ? (
                    <Cloud size={14} style={{ flexShrink: 0, color: 'var(--text-secondary)' }} />
                  ) : (
                    <GitBranch
                      size={14}
                      style={{ flexShrink: 0, color: 'var(--text-secondary)' }}
                    />
                  )}
                  <span
                    style={{
                      flex: 1,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {b.name}
                  </span>
                  {b.remote && (
                    <span
                      style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', flexShrink: 0 }}
                    >
                      remote
                    </span>
                  )}
                </button>

                {!b.remote && (
                  <button
                    onClick={() =>
                      setConfirmDelete({
                        name: b.name,
                        existsOnRemote: (state.remote || []).includes(b.name)
                      })
                    }
                    disabled={busy}
                    data-tip={`Delete branch "${b.name}"`}
                    aria-label={`Delete branch "${b.name}"`}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                      padding: '0.6rem 0.7rem',
                      flexShrink: 0
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div style={{ borderTop: '1px solid var(--border)' }}>
            {creating ? (
              <div style={{ padding: '0.7rem 0.9rem' }}>
                <input
                  autoFocus
                  placeholder="e.g. test"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newName.trim()) switchTo(newName.trim(), true)
                    if (e.key === 'Escape') setCreating(false)
                  }}
                  disabled={busy}
                  style={{ marginTop: 0, fontSize: '0.85rem' }}
                />
                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.6rem' }}>
                  <button
                    className="btn btn-secondary"
                    style={{
                      flex: 1,
                      justifyContent: 'center',
                      fontSize: '0.8rem',
                      padding: '0.35rem'
                    }}
                    onClick={() => setCreating(false)}
                    disabled={busy}
                  >
                    Cancel
                  </button>
                  <button
                    className="btn"
                    style={{
                      flex: 1,
                      justifyContent: 'center',
                      fontSize: '0.8rem',
                      padding: '0.35rem'
                    }}
                    onClick={() => switchTo(newName.trim(), true)}
                    disabled={busy || !newName.trim()}
                  >
                    {busy ? <RefreshCw size={13} className="spin" /> : 'Create'}
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setCreating(true)}
                disabled={busy}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  width: '100%',
                  padding: '0.6rem 0.9rem',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--accent)',
                  cursor: 'pointer',
                  fontSize: '0.85rem',
                  textAlign: 'left'
                }}
              >
                <Plus size={14} />
                New branch from here
              </button>
            )}
          </div>
        </div>
      )}

      {confirmDelete && (
        <DeleteBranchDialog
          info={confirmDelete}
          busy={busy}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={(opts) => removeBranch(confirmDelete.name, opts)}
        />
      )}
    </div>
  )
}

/**
 * Deleting a branch throws work away, so it always asks first - and asks a
 * second time, more loudly, when git reports the branch was never merged.
 */
function DeleteBranchDialog({ info, busy, onCancel, onConfirm }) {
  const [alsoRemote, setAlsoRemote] = useState(false)
  const dialogRef = useFocusTrap()
  useEscapeKey(onCancel, !busy)

  // Drawn at the top of the page: the branch picker sits inside a .card, whose
  // backdrop-filter makes it the frame for position: fixed.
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
        zIndex: 10000,
        padding: '2rem'
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-label="Delete branch"
        className="card"
        style={{
          maxWidth: '440px',
          width: '100%',
          marginBottom: 0,
          border: `1px solid ${info.notMerged ? 'var(--danger)' : 'var(--border)'}`
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginBottom: '1rem',
            color: info.notMerged ? 'var(--danger)' : 'var(--text-primary)'
          }}
        >
          {info.notMerged ? <AlertTriangle size={22} /> : <Trash2 size={20} />}
          <h3 style={{ margin: 0 }}>
            {info.notMerged ? 'This branch has unmerged work' : 'Delete branch'}
          </h3>
        </div>

        <p
          style={{
            color: 'var(--text-secondary)',
            fontSize: '0.9rem',
            lineHeight: 1.5,
            marginBottom: '1.25rem'
          }}
        >
          {info.notMerged ? (
            <>{info.message} This cannot be undone from inside the app.</>
          ) : (
            <>
              Delete the local branch{' '}
              <strong style={{ color: 'var(--accent)' }}>{info.name}</strong>?
            </>
          )}
        </p>

        {info.existsOnRemote ? (
          <label
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.5rem',
              marginBottom: '1.5rem',
              fontSize: '0.82rem',
              color: 'var(--text-secondary)',
              cursor: 'pointer'
            }}
          >
            <input
              type="checkbox"
              checked={alsoRemote}
              onChange={(e) => setAlsoRemote(e.target.checked)}
              disabled={busy}
              style={{ width: 'auto', marginTop: '0.15rem' }}
            />
            <span>
              Also delete <code>origin/{info.name}</code> on GitHub — this removes it for everyone
              using the repository.
            </span>
          </label>
        ) : (
          <p
            style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '1.5rem' }}
          >
            This branch only exists on this computer — there is nothing to remove from GitHub.
          </p>
        )}

        <div style={{ display: 'flex', gap: '1rem' }}>
          <button
            className="btn btn-secondary"
            data-autofocus
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={onCancel}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            className="btn"
            style={{
              flex: 1,
              justifyContent: 'center',
              background: info.notMerged ? 'var(--danger)' : undefined
            }}
            onClick={() => onConfirm({ force: !!info.notMerged, alsoRemote })}
            disabled={busy}
          >
            {busy ? (
              <RefreshCw size={15} className="spin" />
            ) : (
              <>
                <Trash2 size={15} />
                {info.notMerged ? 'Delete anyway' : 'Delete'}
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
