import { useState, useEffect, useCallback } from 'react'
import {
  GitMerge,
  GitPullRequest,
  RefreshCw,
  AlertTriangle,
  Check,
  ExternalLink,
  ArrowRight,
  X
} from 'lucide-react'
import { safeExternalUrl } from '../../../shared/links'
import InfoTip from './InfoTip'

/**
 * Promote one branch into another: either merged locally and pushed, or opened
 * as a pull request on GitHub for review first.
 */
export default function MergeBranch({ onChanged, refreshKey = 0 }) {
  const [branches, setBranches] = useState(null)
  const [repoInfo, setRepoInfo] = useState(null)
  const [from, setFrom] = useState('')
  const [into, setInto] = useState('')
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [conflicts, setConflicts] = useState([])
  const [result, setResult] = useState(null)

  const load = useCallback(async () => {
    const [b, info] = await Promise.all([window.api.gitBranches(), window.api.githubRepoInfo()])
    setBranches(b)
    setRepoInfo(info)

    if (b.success) {
      setFrom((prev) => prev || b.current || '')
      // Default the target to main/master when one exists.
      const preferred = ['main', 'master'].find(
        (n) => b.local.includes(n) || b.remoteOnly.includes(n)
      )
      setInto((prev) => prev || (preferred && preferred !== b.current ? preferred : ''))
    }
  }, [])

  // refreshKey changes after a push, pull, merge or branch switch elsewhere on
  // the tab; the uncommitted count shown below comes from this data.
  useEffect(() => {
    load()
  }, [load, refreshKey])

  if (!branches) {
    return (
      <div className="card">
        <RefreshCw size={18} className="spin" />
      </div>
    )
  }
  if (!branches.success) return null

  const all = [...branches.local, ...branches.remoteOnly]
  // GitHub can only open a pull request between branches it can see, so a
  // branch that has never been pushed is not a valid choice for one.
  const onRemote = new Set(branches.remote || [])
  const prReady = onRemote.has(from) && onRemote.has(into)
  const unpushed = [from, into].filter((b) => b && !onRemote.has(b))
  // Nothing to promote when the repository has a single branch.
  if (all.length < 2) return null

  const reset = () => {
    setError(null)
    setConflicts([])
    setResult(null)
  }

  const doMerge = async () => {
    reset()
    setBusy('merge')

    const res = await window.api.gitMergeBranch({ from, into, push: true })

    setBusy(null)
    if (!res.success) {
      setError(res.error)
      setConflicts(res.conflicts || [])
      return
    }

    setResult({
      kind: 'merge',
      alreadyUpToDate: res.alreadyUpToDate,
      pushed: res.pushed,
      pushError: res.pushError,
      from: res.from,
      into: res.into
    })
    await load()
    onChanged()
  }

  const doPullRequest = async () => {
    reset()
    setBusy('pr')

    const res = await window.api.githubCreatePr({ from, into })

    setBusy(null)
    if (!res.ok) {
      setError(res.error)
      return
    }
    setResult({
      kind: 'pr',
      url: res.data.url,
      number: res.data.number,
      alreadyOpen: res.data.alreadyOpen
    })
  }

  const canAct = from && into && from !== into && !busy

  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
        <GitMerge size={18} style={{ color: 'var(--accent)' }} />
        <h3 style={{ margin: 0 }}>Promote a branch</h3>
        <InfoTip tip="github.promote" label="Promote a branch" />
      </div>
      <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
        Move a tested loadout into the branch everyone uses.
      </p>

      <div
        style={{ display: 'flex', alignItems: 'flex-end', gap: '0.75rem', marginBottom: '1.25rem' }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Merge</label>
          <select value={from} onChange={(e) => setFrom(e.target.value)} disabled={!!busy}>
            <option value="">Choose…</option>
            {all.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        <ArrowRight
          size={16}
          style={{ color: 'var(--text-secondary)', marginBottom: '0.6rem', flexShrink: 0 }}
        />

        <div style={{ flex: 1, minWidth: 0 }}>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Into</label>
          <select value={into} onChange={(e) => setInto(e.target.value)} disabled={!!busy}>
            <option value="">Choose…</option>
            {all.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.6rem',
            marginBottom: '1.25rem',
            padding: '0.8rem',
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: '0.4rem',
            color: 'var(--danger)',
            fontSize: '0.85rem'
          }}
        >
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{error}</div>
            {conflicts.length > 0 && (
              <ul
                style={{
                  margin: '0.5rem 0 0 1rem',
                  color: 'var(--text-secondary)',
                  fontSize: '0.8rem'
                }}
              >
                {conflicts.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            )}
            {conflicts.length > 0 && (
              <div
                style={{ marginTop: '0.5rem', color: 'var(--text-secondary)', fontSize: '0.8rem' }}
              >
                Nothing was changed — your repository was left exactly as it was.
              </div>
            )}
          </div>
          <button
            onClick={reset}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--danger)',
              cursor: 'pointer'
            }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {result && (
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.6rem',
            marginBottom: '1.25rem',
            padding: '0.8rem',
            background: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            borderRadius: '0.4rem',
            color: 'var(--success)',
            fontSize: '0.85rem'
          }}
        >
          <Check size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            {result.kind === 'merge' ? (
              result.alreadyUpToDate ? (
                <span>
                  <strong>{result.into}</strong> already contains everything from{' '}
                  <strong>{result.from}</strong>. Nothing to do.
                </span>
              ) : (
                <span>
                  Merged <strong>{result.from}</strong> into <strong>{result.into}</strong>
                  {result.pushed ? ' and pushed to GitHub.' : '.'}
                  {result.pushError && (
                    <div style={{ color: 'var(--warning)', marginTop: '0.35rem' }}>
                      The merge is saved locally but could not be pushed: {result.pushError}
                    </div>
                  )}
                </span>
              )
            ) : (
              <span>
                {result.alreadyOpen ? 'A pull request is already open' : 'Pull request opened'} (#
                {result.number}).{' '}
                {safeExternalUrl(result.url) && (
                  <a
                    href={safeExternalUrl(result.url)}
                    target="_blank"
                    rel="noreferrer noopener"
                    style={{ color: 'var(--accent)' }}
                  >
                    View on GitHub <ExternalLink size={11} />
                  </a>
                )}
              </span>
            )}
          </div>
          <button
            onClick={reset}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--success)',
              cursor: 'pointer'
            }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {branches.uncommitted > 0 && (
        <div style={{ fontSize: '0.78rem', color: 'var(--warning)', marginBottom: '0.9rem' }}>
          You have {branches.uncommitted} uncommitted change{branches.uncommitted === 1 ? '' : 's'}.
          Push them before merging.
        </div>
      )}

      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
        <button className="btn" onClick={doMerge} disabled={!canAct}>
          {busy === 'merge' ? <RefreshCw size={15} className="spin" /> : <GitMerge size={15} />}
          Merge and push
        </button>

        {repoInfo?.repo && (
          <button
            className="btn btn-secondary"
            onClick={doPullRequest}
            disabled={!canAct || !prReady}
            data-tip={prReady ? undefined : 'Both branches must be pushed to GitHub first'}
          >
            {busy === 'pr' ? (
              <RefreshCw size={15} className="spin" />
            ) : (
              <GitPullRequest size={15} />
            )}
            Open pull request
          </button>
        )}
      </div>

      {repoInfo?.repo && (
        <p style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '0.9rem' }}>
          {unpushed.length > 0 ? (
            <>
              <strong>{unpushed.join(' and ')}</strong> {unpushed.length === 1 ? 'has' : 'have'} not
              been pushed to GitHub yet, so a pull request is not possible. Merging locally still
              works.
            </>
          ) : (
            <>
              A pull request lets changes be reviewed on GitHub before they reach{' '}
              <strong>{into || 'the target branch'}</strong>. It needs a token with &quot;Pull
              requests: Read and write&quot; access.
            </>
          )}
        </p>
      )}
    </div>
  )
}
