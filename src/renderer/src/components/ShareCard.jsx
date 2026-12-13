import { useState, useEffect, useCallback } from 'react'
import { Link as LinkIcon, ExternalLink, RefreshCw, ShieldCheck, AlertTriangle } from 'lucide-react'
import CodeBlock from './CodeBlock'
import Banner from './Banner'
import InfoTip from './InfoTip'
import { useHelp } from '../lib/help'
import {
  packTomlUrl,
  launcherCommand,
  serverCommand,
  BOOTSTRAP_RELEASES
} from '../../../shared/share'

const fieldLabel = {
  display: 'block',
  fontSize: '0.8rem',
  color: 'var(--text-secondary)',
  marginBottom: '0.3rem'
}

const NOT_READY = {
  'no-project': 'Open a pack to see its link here.',
  'no-repo': 'This pack is not on GitHub yet, so it has no link to share.',
  'no-github': 'This pack is not linked to a GitHub repository, so it has no link to share.'
}

/** The banner for a Check link result. */
function checkBanner(res) {
  if (!res.ok) {
    return {
      tone: 'error',
      title: 'Could not check the link',
      detail: res.error || NOT_READY[res.reason] || ''
    }
  }
  if (res.result === 'not-pushed') {
    return {
      tone: 'warning',
      title: 'This branch is not on GitHub',
      detail: 'Push it first; its link works once it is there.'
    }
  }
  if (res.result === 'unreachable') {
    return res.status === 404
      ? {
          tone: 'error',
          title: 'GitHub says this file does not exist (404)',
          detail:
            'The repository may be private, or pack.toml is not on this branch yet. packwiz-installer cannot sign in to GitHub, so the repository must be public.'
        }
      : {
          tone: 'error',
          title: `GitHub answered with an error (HTTP ${res.status})`,
          detail: 'Try again in a moment.'
        }
  }
  if (res.result === 'not-a-pack') {
    return {
      tone: 'error',
      title: 'The link works, but it is not a pack',
      detail: 'The file at that address is not a valid pack.toml.'
    }
  }

  const served = [res.remote.name, res.remote.version].filter(Boolean).join(' ')
  if (res.isCurrentBranch && !res.upToDate) {
    return {
      tone: 'warning',
      title: 'The link works, but GitHub has an older version',
      detail: `Players get ${served} as it was last pushed, without your newer changes. Push them; if you just did, GitHub can take up to 5 minutes to catch up.`
    }
  }
  return {
    tone: 'success',
    title: 'The link works',
    detail: `Players get ${served}.${res.isCurrentBranch ? ' It matches your pack exactly.' : ''}`
  }
}

/**
 * The pack's GitHub link, and the Prism Launcher and server commands with it
 * filled in. Shown on the GitHub & Branches tab, and inside the Help article
 * on getting the pack to players (variant="inline").
 */
export default function ShareCard({ variant = 'card', refreshKey = 0 }) {
  const inline = variant === 'inline'
  const { openHelp } = useHelp()
  const [info, setInfo] = useState(null)
  const [branch, setBranch] = useState(null)
  const [check, setCheck] = useState(null)

  const load = useCallback(async () => {
    const res = await window.api.shareInfo()
    setInfo(res)
    if (res.ok) {
      // Keep a branch the user picked, as long as it still exists.
      setBranch((prev) =>
        prev && (res.pushed.includes(prev) || prev === res.current) ? prev : res.defaultBranch
      )
    }
  }, [])

  // refreshKey changes after a push or branch switch, which can change every
  // warning below.
  useEffect(() => {
    load()
  }, [load, refreshKey])

  const box = inline ? 'share-inline' : 'card'

  const title = !inline && (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
      <LinkIcon size={18} style={{ color: 'var(--accent)' }} />
      <h3 style={{ margin: 0 }}>Share your pack</h3>
      <InfoTip tip="github.share" label="Share your pack" />
    </div>
  )

  if (!info) {
    return (
      <div className={box}>
        {title}
        <RefreshCw size={16} className="spin" />
      </div>
    )
  }

  if (!info.ok) {
    return (
      <div className={box}>
        {title}
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          {NOT_READY[info.reason] || `Could not read the repository: ${info.error}`}{' '}
          {(info.reason === 'no-repo' || info.reason === 'no-github') && (
            <button type="button" className="help-link" onClick={() => openHelp('github-setup')}>
              How to set up GitHub
            </button>
          )}
        </p>
      </div>
    )
  }

  const options = [...new Set([info.defaultBranch, ...info.pushed, info.current])].filter(Boolean)
  const onGitHub = info.pushed.includes(branch)
  const url = branch
    ? packTomlUrl({ owner: info.owner, repo: info.repo, branch, prefix: info.prefix })
    : null

  const warnings = []
  if (branch && !onGitHub) {
    warnings.push('This branch is not on GitHub yet, so its link will not work until you push it.')
  }
  if (branch === info.current && (info.uncommitted > 0 || info.ahead > 0)) {
    warnings.push(
      'You have changes that are not pushed yet. Players get the pack as it is on GitHub, without them.'
    )
  }
  if (branch && info.defaultBranch && branch !== info.defaultBranch) {
    warnings.push(
      `This is not your main branch. Give this link to testers; players should use ${info.defaultBranch}.`
    )
  }

  const runCheck = async () => {
    setCheck({ busy: true })
    setCheck(await window.api.shareCheckLink(branch))
  }
  const result = check && !check.busy ? checkBanner(check) : null

  return (
    <div className={box}>
      {title}
      {!inline && (
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '1rem' }}>
          The link players and servers install the pack from, and the commands with it filled in.{' '}
          <button type="button" className="help-link" onClick={() => openHelp('distributing')}>
            How to use them
          </button>
        </p>
      )}

      <label style={{ display: 'block', marginBottom: '0.75rem' }}>
        <span style={fieldLabel}>Branch</span>
        <select
          value={branch || ''}
          onChange={(e) => {
            setBranch(e.target.value)
            setCheck(null)
          }}
          style={{ marginTop: 0 }}
        >
          {options.map((name) => (
            <option key={name} value={name}>
              {name}
              {name === info.defaultBranch ? ' (players)' : ''}
              {!info.pushed.includes(name) ? ' (not on GitHub yet)' : ''}
            </option>
          ))}
        </select>
      </label>

      {warnings.map((text) => (
        <div key={text} className="share-warning">
          <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: '0.15rem' }} />
          <span>{text}</span>
        </div>
      ))}

      {url && (
        <>
          <span style={fieldLabel}>Pack link</span>
          <CodeBlock code={url} />
          <span style={fieldLabel}>Prism Launcher pre-launch command</span>
          <CodeBlock code={launcherCommand(url)} />
          <span style={fieldLabel}>Server command</span>
          <CodeBlock code={serverCommand(url)} />
        </>
      )}

      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={runCheck}
          disabled={!onGitHub || !!check?.busy}
          data-tip="Fetches the link the way packwiz-installer would, and compares it with your pack"
        >
          {check?.busy ? <RefreshCw size={15} className="spin" /> : <ShieldCheck size={15} />}
          Check link
        </button>
        <a
          href={BOOTSTRAP_RELEASES}
          target="_blank"
          rel="noreferrer noopener"
          className="btn btn-secondary"
          style={{ textDecoration: 'none' }}
        >
          <ExternalLink size={15} />
          Get packwiz-installer-bootstrap.jar
        </a>
      </div>

      {result && (
        <Banner
          tone={result.tone}
          title={result.title}
          style={{ marginTop: '1rem', marginBottom: 0 }}
        >
          {result.detail}
        </Banner>
      )}

      {!inline && (
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', marginTop: '1rem' }}>
          The repository must be public. GitHub can take up to 5 minutes to serve a new push.
        </p>
      )}
    </div>
  )
}
