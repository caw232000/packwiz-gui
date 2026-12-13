import { useState, useEffect } from 'react'
import {
  Folder,
  RefreshCw,
  CheckCircle,
  XCircle,
  FolderOpen,
  Save,
  RotateCcw,
  ExternalLink
} from 'lucide-react'
import Banner from './Banner'
import InfoTip from './InfoTip'
import TrackerLinks from './TrackerLinks'
import { homepage, version } from '../../../../package.json'

const LOADER_KEYS = ['fabric', 'forge', 'neoforge', 'quilt', 'liteloader']

export default function Settings({ config, projectPath, onRefresh, onSelectProject }) {
  const [packwiz, setPackwiz] = useState({ available: false, path: '', override: null })
  const [checking, setChecking] = useState(true)

  // Config States
  const [packName, setPackName] = useState('')
  const [packVersion, setPackVersion] = useState('')
  const [packAuthor, setPackAuthor] = useState('')
  const [isSavingConfig, setIsSavingConfig] = useState(false)
  const [message, setMessage] = useState(null)

  const checkPackwiz = async () => {
    setChecking(true)
    // packwiz has no --version flag, so this runs --help in the main process.
    const [check, location] = await Promise.all([
      window.api.checkPackwiz(),
      window.api.getPackwizPath()
    ])
    setPackwiz({ available: check.available, path: check.path, override: location.override })
    setChecking(false)
  }

  useEffect(() => {
    checkPackwiz()
  }, [projectPath])

  useEffect(() => {
    if (config) {
      setPackName(config.name || '')
      setPackVersion(config.version || '')
      setPackAuthor(config.author || '')
    }
  }, [config])

  const handleSelectPath = async () => {
    const selected = await window.api.selectPath(['openFile'])
    if (!selected) return
    // Tell the main process, otherwise the choice never reaches the process
    // that actually spawns packwiz.
    const res = await window.api.setPackwizPath(selected)
    if (!res.success) {
      setMessage({ tone: 'error', title: 'Could not use that file', detail: res.error })
      return
    }
    setMessage(null)
    await checkPackwiz()
  }

  const handleClearOverride = async () => {
    await window.api.setPackwizPath(null)
    await checkPackwiz()
  }

  const handleSaveConfig = async () => {
    setIsSavingConfig(true)
    const res = await window.api.updateConfig({
      name: packName,
      version: packVersion,
      author: packAuthor
    })

    if (res.success) {
      setMessage({ tone: 'success', title: 'Configuration saved' })
      onRefresh()
    } else {
      setMessage({ tone: 'error', title: 'Could not save configuration', detail: res.error })
    }
    setIsSavingConfig(false)
  }

  const loaderEntry = LOADER_KEYS.map((k) =>
    config?.versions?.[k] ? `${k} ${config.versions[k]}` : null
  ).find(Boolean)

  return (
    <div>
      <header style={{ marginBottom: '2rem' }}>
        <h2>App Settings</h2>
        <p style={{ color: 'var(--text-secondary)' }}>
          Manage your modpack and tool configuration.
        </p>
      </header>

      {message && (
        <Banner tone={message.tone} title={message.title} onDismiss={() => setMessage(null)}>
          {message.detail}
        </Banner>
      )}

      <div className="card">
        <h3>Active Project</h3>
        <div style={{ marginTop: '1rem' }}>
          <div
            style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '0.5rem' }}
          >
            <FolderOpen size={24} style={{ color: 'var(--accent)' }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600 }}>Project Path</div>
              <div
                style={{
                  fontSize: '0.8rem',
                  color: 'var(--text-secondary)',
                  textOverflow: 'ellipsis',
                  overflow: 'hidden',
                  whiteSpace: 'nowrap'
                }}
              >
                {projectPath || 'No project selected'}
              </div>
            </div>
            {projectPath && (
              <button
                className="btn btn-secondary"
                onClick={async () => {
                  const res = await window.api.openProjectFolder()
                  if (!res.success) {
                    setMessage({
                      tone: 'error',
                      title: 'Could not open that folder',
                      detail: res.error
                    })
                  }
                }}
                data-tip="Show this pack in your file manager"
              >
                <ExternalLink size={15} />
                Reveal
              </button>
            )}
            <button className="btn btn-secondary" onClick={onSelectProject}>
              {projectPath ? 'Switch Project' : 'Open Folder'}
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <h3>
          Modpack Configuration <InfoTip tip="settings.config" label="Modpack Configuration" />
        </h3>
        {!config && (
          <p style={{ color: 'var(--text-secondary)', marginTop: '0.5rem', fontSize: '0.9rem' }}>
            No pack.toml is loaded, so there is nothing to edit yet.
          </p>
        )}
        <div
          style={{
            marginTop: '1rem',
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '1.5rem'
          }}
        >
          <div>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block' }}>
              Modpack Name
            </label>
            <input
              value={packName}
              onChange={(e) => setPackName(e.target.value)}
              placeholder="e.g. My Awesome Pack"
              disabled={!config}
            />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block' }}>
              Version
            </label>
            <input
              value={packVersion}
              onChange={(e) => setPackVersion(e.target.value)}
              placeholder="e.g. 1.0.0"
              disabled={!config}
            />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block' }}>
              Author (Optional)
            </label>
            <input
              value={packAuthor}
              onChange={(e) => setPackAuthor(e.target.value)}
              placeholder="e.g. Your Name"
              disabled={!config}
            />
          </div>
          <div style={{ display: 'flex', gap: '1rem' }}>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Minecraft Version
              </label>
              <div
                style={{
                  padding: '0.5rem',
                  background: 'rgba(0,0,0,0.2)',
                  border: '1px solid var(--border)',
                  borderRadius: '0.4rem',
                  marginTop: '0.5rem',
                  color: 'var(--text-secondary)'
                }}
              >
                {config?.versions?.minecraft || 'N/A'}
              </div>
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Mod Loader
              </label>
              <div
                style={{
                  padding: '0.5rem',
                  background: 'rgba(0,0,0,0.2)',
                  border: '1px solid var(--border)',
                  borderRadius: '0.4rem',
                  marginTop: '0.5rem',
                  color: 'var(--text-secondary)',
                  textTransform: 'capitalize'
                }}
              >
                {loaderEntry || 'Vanilla'}
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '1rem', marginTop: '1.5rem' }}>
          <button className="btn" onClick={handleSaveConfig} disabled={isSavingConfig || !config}>
            {isSavingConfig ? <RefreshCw size={16} className="spin" /> : <Save size={16} />}
            Save Configuration
          </button>
          <button className="btn btn-secondary" onClick={onRefresh} disabled={isSavingConfig}>
            <RefreshCw size={16} />
            Reload From Disk
          </button>
        </div>
      </div>

      <div className="card">
        <h3>
          PackWiz Tool <InfoTip tip="settings.packwiz" label="PackWiz Tool" />
        </h3>
        <div style={{ marginTop: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
            {checking ? (
              <RefreshCw size={24} className="spin" style={{ color: 'var(--accent)' }} />
            ) : packwiz.available ? (
              <CheckCircle size={24} style={{ color: 'var(--success)' }} />
            ) : (
              <XCircle size={24} style={{ color: 'var(--danger)' }} />
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600 }}>
                {checking
                  ? 'Checking...'
                  : packwiz.available
                    ? 'PackWiz is functional'
                    : 'PackWiz not found'}
              </div>
              <div
                style={{
                  fontSize: '0.8rem',
                  color: 'var(--text-secondary)',
                  wordBreak: 'break-all'
                }}
              >
                {packwiz.path === 'packwiz' ? 'Resolved from system PATH' : packwiz.path}
                {packwiz.override ? ' (manually set)' : ''}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '1rem' }}>
            <button className="btn btn-secondary" onClick={handleSelectPath}>
              <Folder size={16} />
              Locate packwiz manually
            </button>
            {packwiz.override && (
              <button className="btn btn-secondary" onClick={handleClearOverride}>
                <RotateCcw size={16} />
                Use automatic discovery
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <h3>About</h3>
        <p
          style={{
            color: 'var(--text-secondary)',
            fontSize: '0.85rem',
            lineHeight: 1.6,
            marginTop: '0.75rem'
          }}
        >
          PackWiz GUI {version} is an unofficial, independent project. It is not affiliated with, or
          endorsed by, Mojang Studios, Microsoft, Modrinth, CurseForge or the packwiz project.
          Minecraft is a trademark of Mojang Synergies AB.
        </p>
        <p
          style={{
            color: 'var(--text-secondary)',
            fontSize: '0.85rem',
            lineHeight: 1.6,
            marginTop: '0.5rem'
          }}
        >
          There is no automatic updater. New versions are published on the{' '}
          <a
            href={`${homepage}/releases`}
            target="_blank"
            rel="noreferrer noopener"
            style={{ color: 'var(--accent)' }}
          >
            Releases page
          </a>
          . License texts for the app and everything it bundles are in its resources folder.
        </p>
        <TrackerLinks />
      </div>

      <style>{`
        .spin { animation: spin 1s linear infinite; }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  )
}
