import { useState, useEffect } from 'react'
import {
  FolderGit2,
  Upload,
  RefreshCw,
  AlertTriangle,
  User,
  Mail,
  ExternalLink,
  Key,
  Link as LinkIcon,
  Download
} from 'lucide-react'
import BranchPicker from './BranchPicker'
import Banner from './Banner'
import ChangedFiles from './ChangedFiles'
import VersionBump from './VersionBump'
import MergeBranch from './MergeBranch'
import ShareCard from './ShareCard'
import InfoTip from './InfoTip'
import PasteButton from './PasteButton'
import ConfirmDialog from './ConfirmDialog'
import { useEscapeKey, useFocusTrap } from '../lib/hooks'
import { isHttpsGithubRepoUrl } from '../../../shared/repo'
import { findSensitiveFiles } from '../lib/sensitiveFiles'

export default function GitStatus({ onRefresh }) {
  const [status, setStatus] = useState(null)

  // Identity States
  const [newName, setNewName] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [savingIdentity, setSavingIdentity] = useState(false)

  // Remote Setup States
  const [newRepoUrl, setNewRepoUrl] = useState('')
  const [savingRemote, setSavingRemote] = useState(false)

  // Push & Auth States
  const [commitMessage, setCommitMessage] = useState('Update modpack')
  const [loading, setLoading] = useState(true)
  const [showTokenModal, setShowTokenModal] = useState(false)
  const [showPullModal, setShowPullModal] = useState(false)
  const [patToken, setPatToken] = useState('')
  // Replaces the native alert() dialogs: those blocked the window and looked
  // nothing like the rest of the app.
  const [message, setMessage] = useState(null)
  // True while the background fetch after opening the tab is still running.
  const [fetching, setFetching] = useState(false)
  // Bumped whenever git state changes, so the branch components reload.
  const [gitVersion, setGitVersion] = useState(0)
  const [confirmForget, setConfirmForget] = useState(false)
  // Files that look like secrets, held until the user confirms the push.
  const [sensitiveFiles, setSensitiveFiles] = useState(null)

  const tokenDialogRef = useFocusTrap(showTokenModal)
  const pullDialogRef = useFocusTrap(showPullModal)
  useEscapeKey(() => setShowTokenModal(false), showTokenModal && !loading)
  useEscapeKey(() => setShowPullModal(false), showPullModal)

  const checkStatus = async () => {
    setLoading(true)
    const res = await window.api.gitStatus({ fetch: true })
    setStatus(res)
    setLoading(false)
    // The branch components hold their own copy of the branch list, which
    // includes the uncommitted count. Without this they kept showing the state
    // from when the tab was opened until something unmounted them.
    setGitVersion((v) => v + 1)
  }

  useEffect(() => {
    // Show local state straight away, then check GitHub in the background, so
    // a slow or unreachable remote never leaves the tab on a spinner.
    let cancelled = false
    const load = async () => {
      const local = await window.api.gitStatus({ fetch: false })
      if (cancelled) return
      setStatus(local)
      setLoading(false)
      if (!local.isRepo || !local.remotes?.length) return

      setFetching(true)
      const fresh = await window.api.gitStatus({ fetch: true })
      if (cancelled) return
      setStatus(fresh)
      setFetching(false)
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  const handleInit = async () => {
    const res = await window.api.gitInit()
    if (res.success) checkStatus()
  }

  const identityValid = !!newName.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim())

  const handleSaveIdentity = async () => {
    if (!identityValid) return
    setSavingIdentity(true)
    const res = await window.api.gitSetConfig({ name: newName.trim(), email: newEmail.trim() })
    if (res.success) {
      await checkStatus()
    } else {
      setMessage({ tone: 'error', title: 'Could not save your identity', detail: res.error })
    }
    setSavingIdentity(false)
  }

  const handleSetRemote = async () => {
    if (!newRepoUrl) return
    setSavingRemote(true)
    const res = await window.api.gitRemoteAdd(newRepoUrl)
    if (res.success) {
      await checkStatus()
    } else {
      setMessage({ tone: 'error', title: 'Could not connect that repository', detail: res.error })
    }
    setSavingRemote(false)
  }

  // Every push stages everything in the folder, and the repository may well be
  // public, so stop and ask before publishing anything that looks like a secret.
  const handlePush = async () => {
    const current = await window.api.gitStatus({ fetch: false })
    const risky = findSensitiveFiles(current?.status)
    if (risky.length > 0) {
      setSensitiveFiles(risky)
      return
    }
    await performPush()
  }

  const performPush = async () => {
    setSensitiveFiles(null)
    setLoading(true)
    setMessage(null)
    const res = await window.api.gitPush(commitMessage)
    if (res.success) {
      setShowTokenModal(false)
      setPatToken('')
      setMessage(
        res.noop
          ? {
              tone: 'info',
              title: 'Everything is already up to date',
              detail: 'There was nothing to push.'
            }
          : { tone: 'success', title: 'Changes pushed to GitHub' }
      )
      checkStatus()
      if (onRefresh) onRefresh()
    } else {
      if (res.isAuthError) {
        setShowTokenModal(true)
      } else if (res.isPullRequired) {
        setShowPullModal(true)
      } else {
        setMessage({ tone: 'error', title: 'Push failed', detail: res.error })
      }
    }
    setLoading(false)
  }

  const handleSetTokenAndPush = async () => {
    if (!patToken) return
    setLoading(true)

    // The token is encrypted with the OS keychain in the main process; it is
    // never written into the remote URL.
    const saveRes = await window.api.gitSaveToken(patToken)
    if (!saveRes.success) {
      setLoading(false)
      setMessage({ tone: 'error', title: 'Could not save the token', detail: saveRes.error })
      return
    }

    setPatToken('')
    // The user already chose to push (and confirmed any sensitive files) before
    // GitHub asked for a token, so retry the push directly.
    await performPush()
    setLoading(false)
  }

  const handleForgetToken = async () => {
    setConfirmForget(false)
    await window.api.gitClearToken()
    checkStatus()
  }

  const handlePull = async () => {
    setLoading(true)
    setMessage(null)
    const res = await window.api.gitPull()
    if (res.success) {
      setMessage({ tone: 'success', title: 'Pulled the latest changes from GitHub' })
      checkStatus()
      if (onRefresh) onRefresh()
    } else {
      if (res.isAuthError) {
        setShowTokenModal(true)
      } else {
        setMessage({ tone: 'error', title: 'Pull failed', detail: res.error })
      }
    }
    setLoading(false)
  }

  if (loading && !status)
    return (
      <div
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}
      >
        <RefreshCw size={32} className="spin" />
        <span style={{ marginLeft: '1rem' }}>Checking Git status...</span>
      </div>
    )

  // 1. Not Initialized
  if (!status.isRepo) {
    if (status.error) {
      return (
        <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
          <AlertTriangle size={48} style={{ color: 'var(--danger)', marginBottom: '1rem' }} />
          <h2>Could not read Git status</h2>
          <p style={{ color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>{status.error}</p>
          <button className="btn" style={{ marginTop: '1.5rem' }} onClick={checkStatus}>
            <RefreshCw size={16} /> Retry
          </button>
        </div>
      )
    }
    return (
      <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
        <AlertTriangle size={48} style={{ color: 'var(--accent)', marginBottom: '1rem' }} />
        <h2>Git Not Initialized</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>
          This folder is not a Git repository yet. Initializing Git allows you to track changes and
          push to GitHub.
        </p>
        <button className="btn" onClick={handleInit}>
          Initialize Git Repository
        </button>
      </div>
    )
  }

  // 2. Identity Setup View
  if (!status.config?.name || !status.config?.email) {
    return (
      <div>
        <header style={{ marginBottom: '2rem' }}>
          <h2>Git Identity Setup</h2>
          <p style={{ color: 'var(--text-secondary)' }}>
            Git needs to know who you are before you can commit changes.
          </p>
        </header>

        <div className="card" style={{ maxWidth: '600px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '2rem' }}>
            <User size={32} style={{ color: 'var(--accent)' }} />
            <div>
              <h3 style={{ margin: 0 }}>Who are you?</h3>
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                These details will be attached to your commits.
              </p>
            </div>
          </div>

          <div style={{ marginBottom: '1.5rem' }}>
            <label
              style={{
                display: 'block',
                fontSize: '0.8rem',
                color: 'var(--text-secondary)',
                marginBottom: '0.5rem'
              }}
            >
              Full Name
            </label>
            <div style={{ position: 'relative' }}>
              <User
                size={16}
                style={{
                  position: 'absolute',
                  left: '0.8rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  opacity: 0.5
                }}
              />
              <input
                placeholder="e.g. John Doe"
                style={{ paddingLeft: '2.5rem' }}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </div>
          </div>

          <div style={{ marginBottom: '2rem' }}>
            <label
              style={{
                display: 'block',
                fontSize: '0.8rem',
                color: 'var(--text-secondary)',
                marginBottom: '0.5rem'
              }}
            >
              Email Address
            </label>
            <div style={{ position: 'relative' }}>
              <Mail
                size={16}
                style={{
                  position: 'absolute',
                  left: '0.8rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  opacity: 0.5
                }}
              />
              <input
                placeholder="e.g. john@example.com"
                style={{ paddingLeft: '2.5rem' }}
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
              />
            </div>
          </div>

          <button
            className="btn"
            style={{ width: '100%', justifyContent: 'center' }}
            onClick={handleSaveIdentity}
            disabled={savingIdentity || !identityValid}
          >
            {savingIdentity ? <RefreshCw size={18} className="spin" /> : 'Save Identity (Local)'}
          </button>
        </div>
      </div>
    )
  }

  // 3. Remote Setup View
  if (!status.remotes || status.remotes.length === 0) {
    return (
      <div>
        <header style={{ marginBottom: '2rem' }}>
          <h2>Configure Remote</h2>
          <p style={{ color: 'var(--text-secondary)' }}>
            Connect a GitHub repository to back up your modpack.
          </p>
        </header>

        <div className="card" style={{ maxWidth: '600px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '2rem' }}>
            <FolderGit2 size={32} style={{ color: 'var(--accent)' }} />
            <div>
              <h3 style={{ margin: 0 }}>Link GitHub Repository</h3>
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                You need to create an empty repository on GitHub first.
              </p>
            </div>
          </div>

          <div style={{ marginBottom: '2rem' }}>
            <label
              style={{
                display: 'block',
                fontSize: '0.8rem',
                color: 'var(--text-secondary)',
                marginBottom: '0.5rem'
              }}
            >
              Repository URL
            </label>
            <div style={{ position: 'relative' }}>
              <LinkIcon
                size={16}
                style={{
                  position: 'absolute',
                  left: '0.8rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  opacity: 0.5
                }}
              />
              <input
                placeholder="https://github.com/username/repository.git"
                style={{ paddingLeft: '2.5rem' }}
                value={newRepoUrl}
                onChange={(e) => setNewRepoUrl(e.target.value)}
              />
            </div>
            {newRepoUrl.trim() && !isHttpsGithubRepoUrl(newRepoUrl) && (
              <div style={{ fontSize: '0.75rem', color: 'var(--warning)', marginTop: '0.5rem' }}>
                Use the repository&apos;s https://github.com/owner/repository address. SSH addresses
                (git@github.com:...) are not supported by the in-app sign-in.
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
              <PasteButton
                onPaste={(text, err) => {
                  if (err)
                    setMessage({ tone: 'warning', title: 'Clipboard unavailable', detail: err })
                  else setNewRepoUrl(text)
                }}
              />
            </div>
          </div>

          <button
            className="btn"
            style={{ width: '100%', justifyContent: 'center' }}
            onClick={handleSetRemote}
            disabled={savingRemote || !isHttpsGithubRepoUrl(newRepoUrl)}
          >
            {savingRemote ? <RefreshCw size={18} className="spin" /> : 'Connect Repository'}
          </button>
        </div>
      </div>
    )
  }

  // 4. Main View
  return (
    <div style={{ position: 'relative' }}>
      <header style={{ marginBottom: '2rem' }}>
        <h2>GitHub Integration</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.5rem' }}>
          <div className={`status-dot ${status.status?.behind > 0 ? 'warning' : 'success'}`} />
          <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
            {fetching
              ? 'Checking GitHub for changes...'
              : status.status?.behind > 0
                ? 'Remote has newer changes'
                : 'Synced with remote'}
          </span>
        </div>
      </header>

      {message && (
        <Banner tone={message.tone} title={message.title} onDismiss={() => setMessage(null)}>
          {message.detail}
        </Banner>
      )}

      {status.fetchError && (
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.75rem',
            marginBottom: '1.5rem',
            padding: '0.8rem 1rem',
            background: 'rgba(245, 158, 11, 0.1)',
            border: '1px solid rgba(245, 158, 11, 0.3)',
            borderRadius: '0.5rem',
            fontSize: '0.85rem'
          }}
        >
          <AlertTriangle
            size={16}
            style={{ color: 'var(--warning)', flexShrink: 0, marginTop: '2px' }}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, color: 'var(--warning)' }}>
              Could not reach the remote
            </div>
            <div style={{ color: 'var(--text-secondary)', wordBreak: 'break-word' }}>
              Sync status below may be out of date.
            </div>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap-reverse', gap: '2rem' }}>
        <div className="card" style={{ flex: '1 1 350px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '1.5rem'
            }}
          >
            <div style={{ minWidth: 0 }}>
              <h3 style={{ margin: 0 }}>
                Pending Changes <InfoTip tip="github.pending" label="Pending Changes" />
              </h3>
              <div
                style={{
                  marginTop: '0.35rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.25rem'
                }}
              >
                <BranchPicker
                  refreshKey={gitVersion}
                  onSwitched={() => {
                    checkStatus()
                    if (onRefresh) onRefresh()
                  }}
                />
                <InfoTip tip="github.branches" label="Branches" />
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexShrink: 0 }}>
              <button
                className={`btn ${status.status?.behind > 0 ? '' : 'btn-secondary'}`}
                style={{
                  padding: '0.4rem 0.8rem',
                  background: status.status?.behind > 0 ? 'var(--warning)' : undefined
                }}
                onClick={handlePull}
                disabled={loading}
              >
                <Download size={14} />
                Pull
              </button>
              <InfoTip tip="github.pull" label="Pull" align="right" />
              <button
                className="btn btn-secondary"
                style={{ padding: '0.4rem 0.8rem' }}
                onClick={checkStatus}
              >
                <RefreshCw size={14} className={loading ? 'spin' : ''} />
              </button>
            </div>
          </div>

          <div style={{ marginBottom: '1.5rem' }}>
            <ChangedFiles status={status.status} />
          </div>

          <VersionBump
            onChanged={() => {
              checkStatus()
              if (onRefresh) onRefresh()
            }}
          />

          <div style={{ marginBottom: '1rem' }}>
            <label
              style={{
                fontSize: '0.8rem',
                color: 'var(--text-secondary)',
                display: 'block',
                marginBottom: '0.5rem'
              }}
            >
              Commit Summary <InfoTip tip="github.commitSummary" label="Commit Summary" />
            </label>
            <textarea
              style={{
                width: '100%',
                minHeight: '100px',
                background: 'rgba(0,0,0,0.2)',
                border: '1px solid var(--border)',
                borderRadius: '0.5rem',
                color: 'white',
                padding: '0.8rem',
                fontFamily: 'inherit'
              }}
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              placeholder="What changed in this update?"
            />
          </div>

          <button
            className="btn"
            style={{
              width: '100%',
              justifyContent: 'center',
              height: '3.5rem',
              fontSize: '1.1rem'
            }}
            onClick={handlePush}
            disabled={loading}
          >
            {loading ? (
              <RefreshCw size={20} className="spin" />
            ) : (
              <>
                <Upload size={20} /> Submit & Push to GitHub
              </>
            )}
          </button>
        </div>

        <div style={{ flex: '1 1 250px' }}>
          <div className="card" style={{ marginBottom: '1.5rem' }}>
            <h4 style={{ margin: '0 0 1rem 0' }}>Remote Info</h4>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontWeight: 600,
                    fontSize: '0.9rem',
                    textOverflow: 'ellipsis',
                    overflow: 'hidden'
                  }}
                >
                  {status.remotes[0]?.name || 'origin'}
                </div>
                <div
                  style={{
                    fontSize: '0.8rem',
                    color: 'var(--text-secondary)',
                    textOverflow: 'ellipsis',
                    overflow: 'hidden'
                  }}
                >
                  {/* Credentials are stripped in the main process before this point */}
                  {status.remotes[0]?.refs?.push || 'No Push URL'}
                </div>
              </div>
            </div>

            {status.hasToken && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  marginTop: '1rem',
                  paddingTop: '1rem',
                  borderTop: '1px solid var(--border)',
                  fontSize: '0.8rem'
                }}
              >
                <Key size={14} style={{ color: 'var(--success)', flexShrink: 0 }} />
                <span style={{ color: 'var(--text-secondary)', flex: 1 }}>
                  Token saved (encrypted) <InfoTip tip="github.token" label="Token" />
                </span>
                <button
                  onClick={() => setConfirmForget(true)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--danger)',
                    cursor: 'pointer',
                    fontSize: '0.8rem',
                    padding: 0
                  }}
                >
                  Forget
                </button>
              </div>
            )}
          </div>

          <MergeBranch
            refreshKey={gitVersion}
            onChanged={() => {
              checkStatus()
              if (onRefresh) onRefresh()
            }}
          />

          <div className="card" style={{ marginBottom: '1.5rem' }}>
            <h4 style={{ margin: '0 0 1rem 0' }}>Author Info</h4>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '50%',
                  background: 'var(--accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 'bold'
                }}
              >
                {status.config.name?.[0]?.toUpperCase() || '?'}
              </div>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontWeight: 600,
                    fontSize: '0.9rem',
                    textOverflow: 'ellipsis',
                    overflow: 'hidden'
                  }}
                >
                  {status.config.name}
                </div>
                <div
                  style={{
                    fontSize: '0.8rem',
                    color: 'var(--text-secondary)',
                    textOverflow: 'ellipsis',
                    overflow: 'hidden'
                  }}
                >
                  {status.config.email}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Full width: pack links are long, and the columns above are narrow. */}
      <ShareCard refreshKey={gitVersion} />

      {/* Auth Failed Modal */}
      {showTokenModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15, 23, 42, 0.8)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999
          }}
        >
          <div
            ref={tokenDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Authentication required"
            className="card"
            style={{ maxWidth: '450px', width: '100%', border: '1px solid var(--accent)' }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                marginBottom: '1rem',
                color: 'var(--accent)'
              }}
            >
              <Key size={24} />
              <h3 style={{ margin: 0 }}>Authentication Required</h3>
            </div>

            <p
              style={{
                color: 'var(--text-secondary)',
                fontSize: '0.9rem',
                lineHeight: '1.5',
                marginBottom: '1rem'
              }}
            >
              GitHub needs a personal access token for this app to push, pull and open pull
              requests. It is encrypted with your operating system&apos;s keychain.
            </p>

            <div
              style={{
                padding: '1rem',
                background: 'rgba(0,0,0,0.3)',
                borderRadius: '0.4rem',
                borderLeft: '3px solid var(--accent)',
                marginBottom: '1.5rem'
              }}
            >
              <p style={{ fontSize: '0.8rem', margin: '0 0 0.5rem 0' }}>
                <strong>How to get a token:</strong>
              </p>
              <ol
                style={{
                  fontSize: '0.8rem',
                  paddingLeft: '1.2rem',
                  color: 'var(--text-secondary)'
                }}
              >
                <li>Click the button below to visit GitHub.</li>
                <li>
                  Generate a <strong>Fine-grained personal access token</strong>.
                </li>
                <li>Give it access to your modpack repository.</li>
                <li>
                  Under Repository permissions, set <strong>Contents</strong> and{' '}
                  <strong>Pull requests</strong> to <strong>Read and write</strong>.
                </li>
              </ol>
              <a
                href="https://github.com/settings/personal-access-tokens/new"
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary"
                style={{
                  width: '100%',
                  fontSize: '0.8rem',
                  padding: '0.5rem',
                  marginTop: '0.8rem',
                  justifyContent: 'center'
                }}
              >
                Open GitHub Tokens Page <ExternalLink size={14} />
              </a>
            </div>

            <div style={{ marginBottom: '1.5rem' }}>
              <label
                style={{
                  display: 'block',
                  fontSize: '0.8rem',
                  color: 'var(--text-secondary)',
                  marginBottom: '0.5rem'
                }}
              >
                Paste Token Here
              </label>
              <input
                type="password"
                data-autofocus
                placeholder="github_pat_..."
                value={patToken}
                onChange={(e) => setPatToken(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', gap: '1rem' }}>
              <button
                className="btn btn-secondary"
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => setShowTokenModal(false)}
              >
                Cancel
              </button>
              <button
                className="btn"
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={handleSetTokenAndPush}
                disabled={loading || !patToken}
              >
                {loading ? <RefreshCw size={16} className="spin" /> : 'Save & Retry'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sync Required Modal */}
      {showPullModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15, 23, 42, 0.8)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999
          }}
        >
          <div
            ref={pullDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Sync required"
            className="card"
            style={{ maxWidth: '450px', width: '100%', border: '1px solid var(--warning)' }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                marginBottom: '1rem',
                color: 'var(--warning)'
              }}
            >
              <Download size={24} />
              <h3 style={{ margin: 0 }}>Sync Required</h3>
            </div>

            <p style={{ color: 'var(--text-primary)', fontWeight: 600, marginBottom: '0.5rem' }}>
              GitHub has newer changes.
            </p>
            <p
              style={{
                color: 'var(--text-secondary)',
                fontSize: '0.9rem',
                lineHeight: '1.5',
                marginBottom: '1.5rem'
              }}
            >
              Your repository contains work that you do not have locally. You must pull these
              changes before you can push your own updates.
            </p>

            <div style={{ display: 'flex', gap: '1rem' }}>
              <button
                className="btn btn-secondary"
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => setShowPullModal(false)}
              >
                Stay Here
              </button>
              <button
                className="btn"
                style={{ flex: 1, justifyContent: 'center', background: 'var(--warning)' }}
                onClick={async () => {
                  setShowPullModal(false)
                  await handlePull()
                }}
              >
                <Download size={16} /> Pull & Sync
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmForget && (
        <ConfirmDialog
          title="Forget the saved GitHub token?"
          confirmLabel="Forget token"
          danger
          onCancel={() => setConfirmForget(false)}
          onConfirm={handleForgetToken}
        >
          The token is removed from this computer. You will be asked for one again the next time
          GitHub needs it.
        </ConfirmDialog>
      )}

      {sensitiveFiles && (
        <ConfirmDialog
          title="These files look like secrets"
          confirmLabel="Push anyway"
          danger
          onCancel={() => setSensitiveFiles(null)}
          onConfirm={performPush}
        >
          <p style={{ marginBottom: '0.6rem' }}>
            Pushing publishes every changed file. If this repository is public, anyone will be able
            to read these:
          </p>
          <ul style={{ margin: '0 0 0.6rem 1.2rem', fontFamily: 'monospace', fontSize: '0.8rem' }}>
            {sensitiveFiles.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          <p>If they should stay private, cancel and add them to .gitignore.</p>
        </ConfirmDialog>
      )}

      <style>{`
        .status-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
        .status-dot.success { background: var(--success); box-shadow: 0 0 8px var(--success); }
        .status-dot.warning { background: var(--warning); box-shadow: 0 0 8px var(--warning); }
        .spin { animation: spin 1s linear infinite; }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  )
}
