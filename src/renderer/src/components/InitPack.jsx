import { useState } from 'react'
import { Package, RefreshCw, AlertTriangle, FolderOpen } from 'lucide-react'
import InfoTip from './InfoTip'

const LOADERS = [
  { value: 'fabric', label: 'Fabric' },
  { value: 'forge', label: 'Forge' },
  { value: 'neoforge', label: 'NeoForge' },
  { value: 'quilt', label: 'Quilt' },
  { value: 'liteloader', label: 'LiteLoader' },
  { value: 'none', label: 'None (vanilla)' }
]

/**
 * packwiz init prompts interactively for every value it is not given, which
 * would hang the app behind the subprocess timeout. This form collects each
 * value up front so the main process can pass them all as flags.
 */
export default function InitPack({ projectPath, onSelectProject, onInitialized }) {
  const [name, setName] = useState('')
  const [author, setAuthor] = useState('')
  const [version, setVersion] = useState('1.0.0')
  const [mcVersion, setMcVersion] = useState('')
  const [modloader, setModloader] = useState('fabric')
  const [loaderVersion, setLoaderVersion] = useState('')

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const canSubmit = name.trim() && mcVersion.trim() && !busy

  const handleInit = async () => {
    setBusy(true)
    setError(null)

    const res = await window.api.packwizInit({
      name,
      author,
      version,
      mcVersion,
      modloader,
      loaderVersion
    })

    setBusy(false)

    if (res.success) {
      onInitialized()
    } else {
      setError(res.error || 'packwiz init failed for an unknown reason.')
    }
  }

  return (
    <div className="card" style={{ maxWidth: '640px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
        <Package size={32} style={{ color: 'var(--accent)' }} />
        <div>
          <h3 style={{ margin: 0 }}>Create a new modpack</h3>
          <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
            This folder has no <code>pack.toml</code> yet.
          </p>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
          padding: '0.8rem 1rem',
          background: 'rgba(0,0,0,0.25)',
          borderRadius: '0.5rem',
          marginBottom: '1.5rem'
        }}
      >
        <FolderOpen size={18} style={{ color: 'var(--accent)', flexShrink: 0 }} />
        <div
          style={{
            flex: 1,
            minWidth: 0,
            fontSize: '0.8rem',
            color: 'var(--text-secondary)',
            textOverflow: 'ellipsis',
            overflow: 'hidden',
            whiteSpace: 'nowrap'
          }}
        >
          {projectPath}
        </div>
        <button
          className="btn btn-secondary"
          style={{ flexShrink: 0 }}
          onClick={onSelectProject}
          disabled={busy}
        >
          Change
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
        <div>
          <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            Modpack Name *
          </label>
          <input
            placeholder="e.g. My Awesome Pack"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={busy}
          />
        </div>
        <div>
          <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Author</label>
          <input
            placeholder="e.g. Your Name"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            disabled={busy}
          />
        </div>
        <div>
          <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Pack Version</label>
          <input value={version} onChange={(e) => setVersion(e.target.value)} disabled={busy} />
        </div>
        <div>
          <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            Minecraft Version *
          </label>
          <input
            placeholder="e.g. 1.20.1"
            value={mcVersion}
            onChange={(e) => setMcVersion(e.target.value)}
            disabled={busy}
          />
        </div>
        <div>
          <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Mod Loader</label>
          <select value={modloader} onChange={(e) => setModloader(e.target.value)} disabled={busy}>
            {LOADERS.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            Loader Version <InfoTip tip="setup.loaderVersion" label="Loader Version" />
          </label>
          <input
            placeholder="Leave blank for latest"
            value={loaderVersion}
            onChange={(e) => setLoaderVersion(e.target.value)}
            disabled={busy || modloader === 'none'}
          />
        </div>
      </div>

      {error && (
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.6rem',
            marginTop: '1.5rem',
            padding: '0.8rem 1rem',
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: '0.5rem',
            color: 'var(--danger)',
            fontSize: '0.85rem',
            whiteSpace: 'pre-wrap'
          }}
        >
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
          <span>{error}</span>
        </div>
      )}

      <button
        className="btn"
        style={{ width: '100%', justifyContent: 'center', marginTop: '1.5rem', height: '3rem' }}
        onClick={handleInit}
        disabled={!canSubmit}
      >
        {busy ? (
          <>
            <RefreshCw size={18} className="spin" /> Creating pack&hellip;
          </>
        ) : (
          'Create Modpack'
        )}
      </button>

      <p
        style={{
          fontSize: '0.75rem',
          color: 'var(--text-secondary)',
          marginTop: '1rem',
          textAlign: 'center'
        }}
      >
        packwiz will download the version manifests for your Minecraft and loader versions, so this
        needs an internet connection and can take a moment.
      </p>
    </div>
  )
}
