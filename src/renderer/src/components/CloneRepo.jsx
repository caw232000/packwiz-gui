import { useState } from 'react'
import {
  FolderGit2,
  RefreshCw,
  AlertTriangle,
  FolderOpen,
  Download,
  Key,
  ExternalLink,
  X
} from 'lucide-react'
import PasteButton from './PasteButton'
import InfoTip from './InfoTip'
import { useEscapeKey, useFocusTrap } from '../lib/hooks'
import { repoNameFromUrl } from '../../../shared/repo'

/**
 * Clone an existing pack onto this machine. Previously the only way to work
 * from a second device was to clone by hand in a terminal first.
 */
export default function CloneRepo({ onCloned, onClose }) {
  const [url, setUrl] = useState('')
  const [parentDir, setParentDir] = useState('')
  const [branch, setBranch] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [needsToken, setNeedsToken] = useState(false)
  const [token, setToken] = useState('')

  // Do not let Escape cancel out mid-clone.
  useEscapeKey(onClose, !busy)
  const dialogRef = useFocusTrap()

  const repoName = repoNameFromUrl(url)
  const canClone = url.trim() && parentDir && !busy

  const pickFolder = async () => {
    const selected = await window.api.selectPath(['openDirectory'])
    if (selected) setParentDir(selected)
  }

  const doClone = async () => {
    setBusy(true)
    setError(null)

    const res = await window.api.gitClone({
      url: url.trim(),
      parentDir,
      branch: branch.trim() || undefined
    })

    setBusy(false)

    if (res.success) {
      onCloned(res)
      return
    }

    // A private repo reports as "not found" until credentials are supplied.
    if (res.isAuthError) setNeedsToken(true)
    setError(res.error)
  }

  const saveTokenAndRetry = async () => {
    if (!token) return
    setBusy(true)
    const saved = await window.api.gitSaveToken(token)
    if (!saved.success) {
      setBusy(false)
      setError(`Could not save the token: ${saved.error}`)
      return
    }
    setToken('')
    setNeedsToken(false)
    setBusy(false)
    await doClone()
  }

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(15, 23, 42, 0.88)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '2rem'
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Clone a modpack from GitHub"
        className="card"
        style={{
          maxWidth: '560px',
          width: '100%',
          border: '1px solid var(--accent)',
          marginBottom: 0,
          maxHeight: '100%',
          overflowY: 'auto'
        }}
      >
        <div
          style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}
        >
          <FolderGit2 size={24} style={{ color: 'var(--accent)' }} />
          <h3 style={{ margin: 0, flex: 1 }}>Clone a modpack from GitHub</h3>
          <button
            onClick={onClose}
            disabled={busy}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-secondary)',
              cursor: 'pointer'
            }}
          >
            <X size={18} />
          </button>
        </div>

        <p
          style={{
            color: 'var(--text-secondary)',
            fontSize: '0.9rem',
            lineHeight: 1.5,
            marginBottom: '1.5rem'
          }}
        >
          Download an existing pack onto this computer so you can carry on editing it here.
        </p>

        <div style={{ marginBottom: '1.25rem' }}>
          <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            Repository URL
          </label>
          <div
            style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginTop: '0.5rem' }}
          >
            <input
              data-autofocus
              placeholder="https://github.com/username/my-modpack"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              disabled={busy}
              style={{ marginTop: 0 }}
            />
            <PasteButton
              disabled={busy}
              onPaste={(text, err) => {
                if (err) setError(err)
                else setUrl(text)
              }}
            />
          </div>
        </div>

        <div style={{ marginBottom: '1.25rem' }}>
          <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Save into</label>
          <div
            style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginTop: '0.5rem' }}
          >
            <div
              style={{
                flex: 1,
                minWidth: 0,
                padding: '0.5rem',
                background: 'rgba(0,0,0,0.2)',
                border: '1px solid var(--border)',
                borderRadius: '0.4rem',
                fontSize: '0.8rem',
                color: parentDir ? 'var(--text-primary)' : 'var(--text-secondary)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}
            >
              {parentDir || 'No folder chosen'}
            </div>
            <button
              className="btn btn-secondary"
              onClick={pickFolder}
              disabled={busy}
              style={{ flexShrink: 0 }}
            >
              <FolderOpen size={15} />
              Choose
            </button>
          </div>
          {parentDir && repoName && (
            <div
              style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.5rem' }}
            >
              Will create <code style={{ color: 'var(--accent)' }}>{repoName}</code> inside that
              folder.
            </div>
          )}
        </div>

        <div style={{ marginBottom: '1.5rem' }}>
          <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            Branch (optional) <InfoTip tip="setup.cloneBranch" label="Branch" />
          </label>
          <input
            placeholder="Leave blank for the default branch"
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
            disabled={busy}
          />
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
            <span style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{error}</span>
          </div>
        )}

        {needsToken && (
          <div
            style={{
              padding: '1rem',
              background: 'rgba(0,0,0,0.3)',
              borderRadius: '0.4rem',
              borderLeft: '3px solid var(--accent)',
              marginBottom: '1.5rem'
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                marginBottom: '0.5rem',
                color: 'var(--accent)'
              }}
            >
              <Key size={16} />
              <strong style={{ fontSize: '0.85rem' }}>This repository needs a token</strong>
            </div>
            <p
              style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.8rem' }}
            >
              Private repositories report as &quot;not found&quot; until you sign in. Paste a
              fine-grained personal access token with <strong>Contents</strong> and{' '}
              <strong>Pull requests</strong> set to <strong>Read and write</strong>, so the same
              token also works for pushing and pull requests. It is encrypted with your operating
              system&apos;s keychain.
            </p>
            <a
              href="https://github.com/settings/personal-access-tokens/new"
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary"
              style={{
                width: '100%',
                fontSize: '0.8rem',
                padding: '0.4rem',
                marginBottom: '0.8rem',
                justifyContent: 'center'
              }}
            >
              Open GitHub Tokens Page <ExternalLink size={13} />
            </a>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <input
                type="password"
                placeholder="github_pat_..."
                value={token}
                onChange={(e) => setToken(e.target.value)}
                disabled={busy}
                style={{ marginTop: 0 }}
              />
              <PasteButton
                disabled={busy}
                onPaste={(text, err) => {
                  if (err) setError(err)
                  else setToken(text)
                }}
              />
            </div>
            <button
              className="btn"
              style={{ width: '100%', justifyContent: 'center', marginTop: '0.8rem' }}
              onClick={saveTokenAndRetry}
              disabled={busy || !token}
            >
              Save token and retry
            </button>
          </div>
        )}

        <div style={{ display: 'flex', gap: '1rem' }}>
          <button
            className="btn btn-secondary"
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            className="btn"
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={doClone}
            disabled={!canClone}
          >
            {busy ? (
              <>
                <RefreshCw size={16} className="spin" /> Cloning&hellip;
              </>
            ) : (
              <>
                <Download size={16} /> Clone
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
