import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  CircleHelp,
  Package,
  GitBranch,
  FolderGit2,
  Settings as SettingsIcon,
  RefreshCw,
  FolderOpen,
  AlertTriangle,
  Image as ImageIcon,
  Sparkles
} from 'lucide-react'

// Internal Components
import ModList from './components/ModList'
import GitStatus from './components/GitStatus'
import Settings from './components/Settings'
import InitPack from './components/InitPack'
import CloneRepo from './components/CloneRepo'
import Banner from './components/Banner'
import ErrorBoundary from './components/ErrorBoundary'
import Help from './components/Help'
import Tooltips from './components/Tooltips'
import { HelpContext } from './lib/help'
import { ARTICLES, DEFAULT_ARTICLE } from './help'

// Each kind of content gets its own sidebar entry, all rendering the same list.
const CONTENT_VIEWS = [
  { view: 'mods', kind: 'mod', label: 'Mods', Icon: Package },
  { view: 'resourcepacks', kind: 'resourcepack', label: 'Resource Packs', Icon: ImageIcon },
  { view: 'shaderpacks', kind: 'shaderpack', label: 'Shaders', Icon: Sparkles }
]

function App() {
  const [view, setView] = useState('mods')
  const [projectPath, setProjectPath] = useState(null)
  const [packConfig, setPackConfig] = useState(null)
  const [packError, setPackError] = useState(null)
  const [mods, setMods] = useState([])
  const [loading, setLoading] = useState(true)
  const [showClone, setShowClone] = useState(false)
  const [notice, setNotice] = useState(null)
  const [helpArticle, setHelpArticle] = useState(DEFAULT_ARTICLE)

  // Opens the Help tab at an article; (i) buttons reach this through context.
  const openHelp = useCallback((id) => {
    setHelpArticle(ARTICLES[id] ? id : DEFAULT_ARTICLE)
    setView('help')
  }, [])
  const helpContext = useMemo(() => ({ openHelp }), [openHelp])

  const reloadData = async () => {
    setLoading(true)
    const currentPath = await window.api.getProjectPath()
    setProjectPath(currentPath)

    if (!currentPath) {
      setPackConfig(null)
      setPackError(null)
      setMods([])
      setLoading(false)
      return
    }

    const config = await window.api.readConfig()
    const list = await window.api.listMods()

    // read-config returns an envelope so a pack.toml that exists but fails to
    // parse is not mistaken for a folder with no pack at all.
    setPackConfig(config.config)
    setPackError(config.exists && config.error ? config.error : null)
    setMods(list.mods || [])
    setLoading(false)
  }

  const handleSelectProject = async () => {
    const selected = await window.api.selectPath(['openDirectory'])
    if (selected) {
      const res = await window.api.setProjectPath(selected)
      if (!res.success) {
        setNotice({ tone: 'error', title: 'Could not open that folder', detail: res.error })
        return
      }
      setNotice(null)
      setView('mods')
      reloadData()
    }
  }

  useEffect(() => {
    reloadData()
  }, [])

  const renderContent = () => {
    // Help is always reachable: it is most useful before a pack is open.
    if (view === 'help') return <Help articleId={helpArticle} onNavigate={setHelpArticle} />

    // Stage 1: No project selected. Settings stays reachable, so packwiz can be
    // located before any folder is open.
    if (!projectPath && view !== 'settings') {
      return (
        <div className="card" style={{ textAlign: 'center', padding: '4rem 2rem' }}>
          <FolderOpen size={64} style={{ color: 'var(--accent)', marginBottom: '1.5rem' }} />
          <h2 style={{ fontSize: '2rem' }}>Welcome to PackWiz GUI</h2>
          <p
            style={{
              color: 'var(--text-secondary)',
              marginBottom: '2.5rem',
              maxWidth: '500px',
              marginInline: 'auto'
            }}
          >
            Select a Minecraft modpack folder to get started. The app will manage your mods and help
            you push updates to GitHub.
          </p>
          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              className="btn"
              style={{ padding: '1rem 2rem', fontSize: '1.1rem' }}
              onClick={handleSelectProject}
            >
              <FolderOpen size={20} />
              Open Modpack Folder
            </button>
            <button
              className="btn btn-secondary"
              style={{ padding: '1rem 2rem', fontSize: '1.1rem' }}
              onClick={() => setShowClone(true)}
            >
              <FolderGit2 size={20} />
              Clone from GitHub
            </button>
          </div>
          <p
            style={{
              color: 'var(--text-secondary)',
              fontSize: '0.8rem',
              marginTop: '1.5rem'
            }}
          >
            Already have this pack on GitHub? Cloning downloads it here so you can edit from this
            computer.
          </p>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '0.5rem' }}>
            New to packwiz?{' '}
            <button type="button" className="help-link" onClick={() => openHelp('getting-started')}>
              Read Getting started
            </button>
          </p>
        </div>
      )
    }

    // Stage 2: pack.toml exists but could not be parsed. Offering to run init
    // here would overwrite a pack that is merely damaged, so do not.
    if (packError && view !== 'settings') {
      return (
        <div className="card" style={{ maxWidth: '640px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
            <AlertTriangle size={32} style={{ color: 'var(--danger)' }} />
            <h2 style={{ margin: 0 }}>Could not read pack.toml</h2>
          </div>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }}>
            The folder <code style={{ color: 'var(--accent)' }}>{projectPath}</code> contains a{' '}
            <code>pack.toml</code>, but it could not be parsed. Fix the file by hand, or pick a
            different folder.
          </p>
          <pre
            style={{
              background: 'rgba(0,0,0,0.3)',
              padding: '1rem',
              borderRadius: '0.5rem',
              color: 'var(--danger)',
              fontSize: '0.8rem',
              whiteSpace: 'pre-wrap',
              marginBottom: '1.5rem'
            }}
          >
            {packError}
          </pre>
          <div style={{ display: 'flex', gap: '1rem' }}>
            <button className="btn btn-secondary" onClick={handleSelectProject}>
              Pick Different Folder
            </button>
            <button className="btn" onClick={reloadData}>
              <RefreshCw size={16} />
              Retry
            </button>
          </div>
        </div>
      )
    }

    // Stage 3: Project selected but no pack.toml
    if (!packConfig && view !== 'settings') {
      return (
        <InitPack
          projectPath={projectPath}
          onSelectProject={handleSelectProject}
          onInitialized={() => {
            setView('mods')
            reloadData()
          }}
        />
      )
    }

    // Stage 4: Normal view. The content tabs share one list component; each
    // also gets the whole pack, for checks that span kinds.
    const contentView = CONTENT_VIEWS.find((c) => c.view === view)
    if (contentView) {
      return (
        <ModList
          kind={contentView.kind}
          mods={mods.filter((m) => m.kind === contentView.kind)}
          allMods={mods}
          onRefresh={reloadData}
        />
      )
    }

    switch (view) {
      case 'git':
        return <GitStatus onRefresh={reloadData} />
      case 'settings':
        return (
          <Settings
            config={packConfig}
            projectPath={projectPath}
            onRefresh={reloadData}
            onSelectProject={handleSelectProject}
          />
        )
      default:
        return null
    }
  }

  return (
    <HelpContext.Provider value={helpContext}>
      <div style={{ display: 'flex', width: '100%', height: '100%' }}>
        <aside className="sidebar">
          <h1>
            <Package size={24} />
            PackWiz GUI
          </h1>

          {/* Real buttons, so the sidebar works from the keyboard and with screen readers. */}
          <nav aria-label="Main" style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
            {CONTENT_VIEWS.map(({ view: target, kind, label, Icon }) => (
              <button
                key={target}
                type="button"
                className={`nav-item ${view === target ? 'active' : ''}`}
                aria-current={view === target ? 'page' : undefined}
                disabled={!projectPath}
                onClick={() => setView(target)}
              >
                <Icon size={18} />
                {label}
                {packConfig && (
                  <span className="nav-count">{mods.filter((m) => m.kind === kind).length}</span>
                )}
              </button>
            ))}

            <button
              type="button"
              className={`nav-item ${view === 'git' ? 'active' : ''}`}
              aria-current={view === 'git' ? 'page' : undefined}
              disabled={!packConfig}
              onClick={() => setView('git')}
            >
              <GitBranch size={18} />
              GitHub &amp; Branches
            </button>

            <div style={{ flex: 1 }}></div>

            <button
              type="button"
              className={`nav-item ${view === 'help' ? 'active' : ''}`}
              aria-current={view === 'help' ? 'page' : undefined}
              onClick={() => setView('help')}
            >
              <CircleHelp size={18} />
              Help
            </button>

            <button
              type="button"
              className={`nav-item ${view === 'settings' ? 'active' : ''}`}
              aria-current={view === 'settings' ? 'page' : undefined}
              onClick={() => setView('settings')}
            >
              <SettingsIcon size={18} />
              Settings
            </button>
          </nav>

          {packConfig && (
            <div style={{ marginTop: '1rem', padding: '0.5rem', opacity: 0.7, fontSize: '0.8rem' }}>
              <div style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                {packConfig.name}
              </div>
              <div style={{ color: 'var(--accent)' }}>v{packConfig.version}</div>
            </div>
          )}
        </aside>

        {showClone && (
          <CloneRepo
            onClose={() => setShowClone(false)}
            onCloned={(res) => {
              setShowClone(false)
              setView('mods')
              reloadData()
              setNotice(
                res.hasPack
                  ? { tone: 'success', title: 'Repository cloned', detail: res.path }
                  : {
                      tone: 'warning',
                      title: 'Cloned, but this is not a packwiz pack yet',
                      detail: `${res.path} has no pack.toml. You can initialise one below.`
                    }
              )
            }}
          />
        )}

        <main className="content">
          {loading && (
            <div style={{ position: 'absolute', top: '1.5rem', right: '1.5rem', zIndex: 10 }}>
              <RefreshCw size={20} className="spin" />
            </div>
          )}
          {notice && (
            <Banner tone={notice.tone} title={notice.title} onDismiss={() => setNotice(null)}>
              {notice.detail}
            </Banner>
          )}
          {/* One broken view must not blank the whole window. */}
          <ErrorBoundary key={`${view}:${projectPath}`} title="This view could not be displayed">
            {renderContent()}
          </ErrorBoundary>
        </main>

        <Tooltips />

        <style>{`
        .spin { animation: spin 1s linear infinite; }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
      </div>
    </HelpContext.Provider>
  )
}

export default App
