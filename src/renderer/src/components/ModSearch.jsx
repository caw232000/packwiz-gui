import { useState, useEffect, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import ModPreview from './ModPreview'
import ErrorBoundary from './ErrorBoundary'
import InfoTip from './InfoTip'
import { useEscapeKey, useFocusTrap } from '../lib/hooks'
import { SIDE_CHOICES } from '../lib/sides'
import {
  TYPE_LABELS,
  dependencyNoun,
  dependencySelection,
  installPlan,
  isOptionalDependency
} from '../lib/dependencies'
import {
  contentSourceOf,
  externalFileUrl,
  folderForKind,
  DISPLAY_NAME_MAX
} from '../../../shared/contentSources'
import {
  Package,
  Eye,
  Search,
  RefreshCw,
  Download,
  Check,
  AlertTriangle,
  X,
  ChevronDown,
  ChevronRight,
  Link as LinkIcon
} from 'lucide-react'

const SORTS = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'downloads', label: 'Downloads' },
  { value: 'updated', label: 'Recently updated' },
  { value: 'follows', label: 'Followers' }
]

const compactNumber = (n) => {
  if (n == null) return '—'
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`
  return String(n)
}

const isUrl = (text) => /^https?:\/\//i.test(text.trim())

const KIND_TEXT = {
  mod: { title: 'Add a Mod', many: 'mods' },
  resourcepack: { title: 'Add a Resource Pack', many: 'resource packs' },
  shaderpack: { title: 'Add a Shader', many: 'shaders' }
}

// The tab each content folder is shown on, to say where an add landed.
const FOLDER_TABS = { mods: 'Mods', resourcepacks: 'Resource Packs', shaderpacks: 'Shaders' }

const urlPanel = {
  display: 'flex',
  alignItems: 'center',
  gap: '1rem',
  padding: '1rem',
  background: 'rgba(0,0,0,0.2)',
  borderRadius: '0.5rem'
}

/**
 * Modrinth search with a per-result version picker. CurseForge has no key-free
 * search API, so CurseForge links are handled through the URL path instead.
 */
export default function ModSearch({ kind = 'mod', installedSlugs, onAdded, onClose }) {
  const text = KIND_TEXT[kind] || KIND_TEXT.mod
  // Resource packs and shaders only ever run on clients.
  const defaultSide = kind === 'mod' ? 'both' : 'client'
  // Only mods are filtered by the pack's mod loader; the rest by Minecraft
  // version alone, so the loader is only worth showing for mods.
  const showLoader = kind === 'mod'

  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('relevance')
  const [results, setResults] = useState([])
  const [totalHits, setTotalHits] = useState(0)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState(null)
  const [context, setContext] = useState({ mcVersion: null, loader: null })

  // Per-project version state, loaded only when a row is expanded.
  const [expanded, setExpanded] = useState(null)
  const [versions, setVersions] = useState({})
  const [chosenVersion, setChosenVersion] = useState({})
  const [adding, setAdding] = useState(null)
  const [justAdded, setJustAdded] = useState([])

  // Dependency consent: packwiz installs required dependencies itself, and we
  // pass -y, so without this the user would get extra mods with no warning.
  const [pendingAdd, setPendingAdd] = useState(null)
  const [lastAdded, setLastAdded] = useState(null)

  // packwiz url add needs a name of its own: a direct link carries nothing the
  // app could use as one.
  const [externalName, setExternalName] = useState('')
  const [externalSide, setExternalSide] = useState(defaultSide)

  // Project being previewed, so a mod can be judged before adding it.
  const [preview, setPreview] = useState(null)
  const gateRef = useFocusTrap(!!pendingAdd)

  // Guards against an older in-flight search overwriting a newer one.
  const requestId = useRef(0)
  const inputRef = useRef(null)

  // Escape backs out one layer at a time rather than closing everything.
  useEscapeKey(() => {
    if (pendingAdd) setPendingAdd(null)
    else if (!preview) onClose()
  }, !preview || !!pendingAdd)

  useEffect(() => {
    window.api.packContext().then(setContext)
    inputRef.current?.focus()
  }, [])

  const runSearch = useCallback(
    async (q, index) => {
      const id = ++requestId.current
      setSearching(true)
      setError(null)

      const res = await window.api.modrinthSearch({ query: q, index, limit: 20, kind })

      if (id !== requestId.current) return // a newer search superseded this one
      setSearching(false)

      if (!res.ok) {
        setError(res.error)
        setResults([])
        return
      }
      setResults(res.data.hits)
      setTotalHits(res.data.totalHits)
    },
    [kind]
  )

  // packwiz files what it adds by its real type, so a link pasted on the wrong
  // tab still lands in the right folder. Say which tab, so it is not "missing".
  const elsewhereOf = (addedIn = []) => {
    const tabs = [
      ...new Set(
        addedIn
          .filter((a) => a.folder !== folderForKind(kind))
          .map((a) => FOLDER_TABS[a.folder])
          .filter(Boolean)
      )
    ]
    return tabs.length > 0 ? tabs.join(' and ') : null
  }

  // Debounce typing so a search is not fired on every keystroke.
  useEffect(() => {
    if (isUrl(query)) {
      setResults([])
      return
    }
    const t = setTimeout(() => runSearch(query, sort), 350)
    return () => clearTimeout(t)
  }, [query, sort, runSearch])

  const toggleExpand = async (hit) => {
    if (expanded === hit.projectId) {
      setExpanded(null)
      return
    }
    setExpanded(hit.projectId)

    if (versions[hit.projectId]) return
    const res = await window.api.modrinthVersions(hit.projectId, { kind })
    setVersions((prev) => ({
      ...prev,
      [hit.projectId]: res.ok ? res.data : { error: res.error }
    }))
  }

  // `plan` is set only when some dependencies were left out; without one,
  // packwiz installs every required dependency itself.
  const performAdd = async (hit, versionId, plan) => {
    setPendingAdd(null)
    setAdding(hit.projectId)
    setError(null)

    const res = await window.api.packwizAddModrinth({
      projectId: hit.projectId,
      versionId,
      ...(plan ? { dependencies: plan } : {})
    })

    setAdding(null)
    if (res.success) {
      // res.added is a diff of mods/, so it reflects what packwiz actually
      // installed rather than what we predicted.
      const added = res.added?.length ? res.added : [hit.slug]
      setJustAdded((prev) => [...prev, hit.slug, ...added])
      setLastAdded({ title: hit.title, added, elsewhere: elsewhereOf(res.addedIn) })
      if (res.dependencyErrors?.length) {
        const titleOf = (id) => plan?.find((s) => s.projectId === id)?.title || id
        setError(
          `${hit.title} was added, but ${res.dependencyErrors.length === 1 ? 'a dependency' : 'some dependencies'} could not be:\n` +
            res.dependencyErrors.map((e) => `${titleOf(e.projectId)}: ${e.error}`).join('\n')
        )
      }
      onAdded()
    } else {
      setError(`Could not add "${hit.title}": ${res.error}`)
    }
  }

  const handleAdd = async (hit, explicitVersionId) => {
    const versionId = explicitVersionId ?? chosenVersion[hit.projectId] ?? null
    setError(null)
    setLastAdded(null)
    setAdding(hit.projectId)

    const res = await window.api.modrinthDependencies({
      projectId: hit.projectId,
      versionId,
      kind
    })
    setAdding(null)

    // A failed dependency lookup must not block the install; packwiz resolves
    // dependencies on its own regardless, so warn and let the user decide.
    if (!res.ok) {
      setPendingAdd({ hit, versionId, deps: [], warning: res.error })
      return
    }
    if (res.data.length === 0) {
      await performAdd(hit, versionId)
      return
    }
    setPendingAdd({ hit, versionId, deps: res.data, unticked: [] })
  }

  const handleAddUrl = async () => {
    const url = query.trim()
    if (!contentSourceOf(url)) return
    setAdding('url')
    setError(null)
    setLastAdded(null)

    const res = await window.api.packwizAddUrl(url)

    setAdding(null)
    if (res.success) {
      setQuery('')
      if (res.added?.length) {
        setJustAdded((prev) => [...prev, ...res.added])
        setLastAdded({
          title: res.added[0],
          added: res.added,
          elsewhere: elsewhereOf(res.addedIn)
        })
      }
      onAdded()
    } else {
      setError(res.error)
    }
  }

  const handleAddExternal = async () => {
    const name = externalName.trim()
    if (!externalUrl || !name) return
    setAdding('url')
    setError(null)
    setLastAdded(null)

    const res = await window.api.packwizAddExternal({
      name,
      url: externalUrl,
      side: externalSide,
      kind
    })

    setAdding(null)
    if (res.success) {
      setQuery('')
      setExternalName('')
      setExternalSide(defaultSide)
      if (res.added?.length) {
        setJustAdded((prev) => [...prev, ...res.added])
        setLastAdded({ title: name, added: res.added })
      }
      onAdded()
    } else {
      setError(res.error)
    }
  }

  const isInstalled = (hit) => installedSlugs.has(hit.slug) || justAdded.includes(hit.slug)

  const urlMode = isUrl(query)
  // Only real Modrinth and CurseForge links, not any URL that mentions them.
  const urlSource = urlMode ? contentSourceOf(query) : null
  // Anything else that is a plain web link can still be added as a direct
  // download, with a name and side supplied here.
  const externalUrl = urlMode && !urlSource ? externalFileUrl(query) : null

  // The dependency gate: which listed dependencies would be installed, and
  // whether any of them can be left out at all.
  const gateDeps = pendingAdd?.deps || []
  const gateUnticked = new Set(pendingAdd?.unticked || [])
  const gateIncluded = dependencySelection(gateDeps, pendingAdd?.hit.projectId, gateUnticked)
  const gateCount = [...gateIncluded.values()].filter(Boolean).length
  const gateChoosable = gateDeps.some(isOptionalDependency)
  const gateTitles = new Map(gateDeps.map((d) => [d.projectId, d.title]))
  const toggleDependency = (id) =>
    setPendingAdd((prev) => ({
      ...prev,
      unticked: prev.unticked.includes(id)
        ? prev.unticked.filter((x) => x !== id)
        : [...prev.unticked, id]
    }))

  return (
    <div className="card" style={{ marginBottom: '2rem', border: '1px solid var(--accent)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
        <h3 style={{ margin: 0, flex: 1 }}>{text.title}</h3>
        {context.mcVersion && (
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            filtered to{' '}
            <strong style={{ color: 'var(--accent)' }}>
              {context.mcVersion}
              {showLoader && context.loader ? ` · ${context.loader}` : ''}
            </strong>{' '}
            <InfoTip tip="add.filtered" label="Search filters" align="right" />
          </span>
        )}
        <button
          onClick={onClose}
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

      <div
        style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end', marginBottom: '1.25rem' }}
      >
        <div style={{ flex: 1, position: 'relative' }}>
          <Search
            size={18}
            style={{
              position: 'absolute',
              left: '12px',
              top: 'calc(50% + 0.25rem)',
              transform: 'translateY(-50%)',
              color: 'var(--text-secondary)',
              pointerEvents: 'none'
            }}
          />
          <input
            ref={inputRef}
            style={{ paddingLeft: '2.5rem' }}
            placeholder={`Search Modrinth ${text.many}, or paste a link`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {!urlMode && (
          <div style={{ width: '180px' }}>
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {error && (
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.6rem',
            marginBottom: '1rem',
            padding: '0.8rem',
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: '0.4rem',
            color: 'var(--danger)',
            fontSize: '0.85rem'
          }}
        >
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
          <span style={{ flex: 1, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{error}</span>
        </div>
      )}

      {lastAdded && (
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.6rem',
            marginBottom: '1rem',
            padding: '0.8rem',
            background: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            borderRadius: '0.4rem',
            color: 'var(--success)',
            fontSize: '0.85rem'
          }}
        >
          <Check size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
          <span style={{ flex: 1 }}>
            Added <strong>{lastAdded.title}</strong>
            {lastAdded.added.length > 1 &&
              ` and ${lastAdded.added.length - 1} dependency file(s): `}
            {lastAdded.added.length > 1 && lastAdded.added.join(', ')}
            {lastAdded.elsewhere && `. See the ${lastAdded.elsewhere} tab.`}
          </span>
          <button
            onClick={() => setLastAdded(null)}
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

      {urlMode ? (
        urlSource ? (
          <div style={urlPanel}>
            <LinkIcon size={20} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <div
              style={{ flex: 1, minWidth: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}
            >
              {`Install directly from this ${urlSource === 'curseforge' ? 'CurseForge' : 'Modrinth'} link. packwiz picks the version that matches your pack. Resource packs and shaders work too.`}
            </div>
            <button className="btn" onClick={handleAddUrl} disabled={adding === 'url'}>
              {adding === 'url' ? <RefreshCw size={16} className="spin" /> : <Download size={16} />}
              Install
            </button>
          </div>
        ) : externalUrl ? (
          <div style={{ ...urlPanel, display: 'block' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.75rem',
                marginBottom: '0.75rem'
              }}
            >
              <LinkIcon size={20} style={{ color: 'var(--accent)', flexShrink: 0 }} />
              <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                A direct download link. packwiz downloads the file to record its checksum, which can
                take a moment for a large one. Files added this way carry no update information, so
                use <strong>Fetch again</strong> in the list when you publish a new build.
              </div>
            </div>
            <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end' }}>
              <label style={{ flex: 1, fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Name
                <input
                  value={externalName}
                  onChange={(e) => setExternalName(e.target.value)}
                  maxLength={DISPLAY_NAME_MAX}
                  placeholder="My Cool Mod"
                  disabled={adding === 'url'}
                />
              </label>
              <label style={{ width: '170px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Side
                <select
                  value={externalSide}
                  onChange={(e) => setExternalSide(e.target.value)}
                  disabled={adding === 'url'}
                >
                  {SIDE_CHOICES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="btn"
                onClick={handleAddExternal}
                disabled={!externalName.trim() || adding === 'url'}
              >
                {adding === 'url' ? (
                  <RefreshCw size={16} className="spin" />
                ) : (
                  <Download size={16} />
                )}
                Add
              </button>
            </div>
          </div>
        ) : (
          <div style={urlPanel}>
            <LinkIcon size={20} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <div
              style={{ flex: 1, minWidth: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}
            >
              Only http and https links can be added.
            </div>
          </div>
        )
      ) : (
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              fontSize: '0.75rem',
              color: 'var(--text-secondary)',
              marginBottom: '0.75rem',
              minHeight: '1rem'
            }}
          >
            {searching ? (
              <>
                <RefreshCw size={12} className="spin" /> Searching Modrinth&hellip;
              </>
            ) : (
              results.length > 0 && `${results.length} of ${totalHits} results`
            )}
          </div>

          <div
            style={{
              maxHeight: '420px',
              overflowY: 'auto',
              marginInline: '-0.5rem',
              paddingInline: '0.5rem'
            }}
          >
            {results.map((hit) => {
              const installed = isInstalled(hit)
              const rowVersions = versions[hit.projectId]
              const open = expanded === hit.projectId

              return (
                <div
                  key={hit.projectId}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    padding: '0.85rem',
                    marginBottom: '0.5rem',
                    background: 'rgba(0,0,0,0.2)',
                    border: '1px solid var(--border)',
                    borderRadius: '0.6rem'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
                    {hit.iconUrl ? (
                      <img
                        src={hit.iconUrl}
                        alt=""
                        width={44}
                        height={44}
                        style={{ borderRadius: '0.4rem', flexShrink: 0, objectFit: 'cover' }}
                      />
                    ) : (
                      <div
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: '0.4rem',
                          background: 'rgba(255,255,255,0.06)',
                          flexShrink: 0
                        }}
                      />
                    )}

                    <div
                      style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
                      onClick={() => setPreview(hit)}
                      data-tip="See screenshots and the full description"
                    >
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
                        <span style={{ fontWeight: 600 }}>{hit.title}</span>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                          by {hit.author}
                        </span>
                      </div>
                      <div
                        style={{
                          fontSize: '0.8rem',
                          color: 'var(--text-secondary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {hit.description}
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          fontSize: '0.72rem',
                          color: 'var(--text-secondary)',
                          marginTop: '0.2rem'
                        }}
                      >
                        <Download size={11} />
                        {compactNumber(hit.downloads)}
                      </div>
                    </div>

                    <button
                      onClick={() => setPreview(hit)}
                      data-tip="See screenshots and the full description"
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-secondary)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.2rem',
                        fontSize: '0.75rem',
                        flexShrink: 0
                      }}
                    >
                      <Eye size={14} />
                      Details
                    </button>

                    <button
                      onClick={() => toggleExpand(hit)}
                      data-tip="Choose a specific version"
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-secondary)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.2rem',
                        fontSize: '0.75rem',
                        flexShrink: 0
                      }}
                    >
                      {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      Version
                    </button>

                    {installed ? (
                      <span
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          color: 'var(--success)',
                          fontSize: '0.8rem',
                          flexShrink: 0,
                          minWidth: '86px',
                          justifyContent: 'center'
                        }}
                      >
                        <Check size={14} /> Installed
                      </span>
                    ) : (
                      <button
                        className="btn"
                        style={{ flexShrink: 0, minWidth: '86px', justifyContent: 'center' }}
                        onClick={() => handleAdd(hit)}
                        disabled={adding === hit.projectId}
                      >
                        {adding === hit.projectId ? (
                          <RefreshCw size={14} className="spin" />
                        ) : (
                          'Add'
                        )}
                      </button>
                    )}
                  </div>

                  {open && (
                    <div
                      style={{
                        marginTop: '0.8rem',
                        paddingTop: '0.8rem',
                        borderTop: '1px solid var(--border)'
                      }}
                    >
                      {!rowVersions && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            fontSize: '0.8rem',
                            color: 'var(--text-secondary)'
                          }}
                        >
                          <RefreshCw size={12} className="spin" /> Loading versions&hellip;
                        </div>
                      )}

                      {rowVersions?.error && (
                        <div style={{ fontSize: '0.8rem', color: 'var(--danger)' }}>
                          {rowVersions.error}
                        </div>
                      )}

                      {Array.isArray(rowVersions) && rowVersions.length === 0 && (
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          No versions match {context.mcVersion}
                          {showLoader && context.loader ? ` / ${context.loader}` : ''}.
                        </div>
                      )}

                      {Array.isArray(rowVersions) && rowVersions.length > 0 && (
                        <div>
                          <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                            Version to install{' '}
                            <InfoTip tip="add.latest" label="Version to install" />
                          </label>
                          <select
                            value={chosenVersion[hit.projectId] || ''}
                            onChange={(e) =>
                              setChosenVersion((prev) => ({
                                ...prev,
                                [hit.projectId]: e.target.value
                              }))
                            }
                          >
                            <option value="">
                              Latest compatible ({rowVersions[0].versionNumber})
                            </option>
                            {rowVersions.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.versionNumber}
                                {v.type !== 'release' ? ` · ${v.type}` : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}

            {!searching && results.length === 0 && (
              <div
                style={{
                  textAlign: 'center',
                  padding: '2rem',
                  color: 'var(--text-secondary)',
                  fontSize: '0.9rem'
                }}
              >
                {query.trim()
                  ? `No ${text.many} found for "${query.trim()}"${
                      context.mcVersion
                        ? ` on ${context.mcVersion}${showLoader && context.loader ? ` / ${context.loader}` : ''}`
                        : ''
                    }.`
                  : `Start typing to search Modrinth ${text.many}, or paste a Modrinth, CurseForge or direct download link.`}
              </div>
            )}
          </div>
        </div>
      )}

      {/* The preview and the dependency window are drawn at the top of the
          page. This panel is a .card, whose backdrop-filter makes it the
          frame for position: fixed, so drawn in here they only covered it. */}
      {preview &&
        createPortal(
          <ErrorBoundary
            fallback={({ error: renderError }) => (
              <PreviewFailed error={renderError} onClose={() => setPreview(null)} />
            )}
          >
            <ModPreview
              kind={kind}
              hit={preview}
              installed={isInstalled(preview)}
              onClose={() => setPreview(null)}
              onAdd={(versionId) => {
                const hit = preview
                setPreview(null)
                // Goes through the normal add path, so the dependency check still runs.
                handleAdd(hit, versionId)
              }}
            />
          </ErrorBoundary>,
          document.body
        )}

      {pendingAdd &&
        createPortal(
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: 'rgba(15, 23, 42, 0.85)',
              backdropFilter: 'blur(6px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 9999,
              padding: '2rem'
            }}
          >
            <div
              ref={gateRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="dependency-gate-title"
              className="card"
              style={{
                maxWidth: '460px',
                width: '100%',
                border: '1px solid var(--accent)',
                marginBottom: 0
              }}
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
                <Package size={22} />
                <h3 id="dependency-gate-title" style={{ margin: 0 }}>
                  {pendingAdd.warning
                    ? 'Could not check dependencies'
                    : `Additional ${dependencyNoun(gateDeps)} ${gateChoosable ? 'listed' : 'required'}`}
                </h3>
                <InfoTip tip="deps.title" label="Dependencies" />
              </div>

              {pendingAdd.warning ? (
                <p
                  style={{
                    color: 'var(--text-secondary)',
                    fontSize: '0.9rem',
                    lineHeight: 1.5,
                    marginBottom: '1.5rem'
                  }}
                >
                  <strong style={{ color: 'var(--text-primary)' }}>{pendingAdd.hit.title}</strong>{' '}
                  can still be installed — packwiz resolves required dependencies itself — but this
                  app could not list them first: {pendingAdd.warning}
                </p>
              ) : (
                <>
                  <p
                    style={{
                      color: 'var(--text-secondary)',
                      fontSize: '0.9rem',
                      lineHeight: 1.5,
                      marginBottom: '1rem'
                    }}
                  >
                    <strong style={{ color: 'var(--text-primary)' }}>{pendingAdd.hit.title}</strong>{' '}
                    depends on {gateDeps.length === 1 ? 'this' : `these ${gateDeps.length}`}, which
                    your pack does not have yet.{' '}
                    {gateChoosable
                      ? `Resource packs are often optional extras, so untick any you don't want${
                          gateDeps.some((d) => !isOptionalDependency(d))
                            ? '; anything else it needs is always installed'
                            : ''
                        }.`
                      : `packwiz will install ${gateDeps.length === 1 ? 'it' : 'them'} too.`}
                  </p>

                  <div
                    style={{
                      background: 'rgba(0,0,0,0.25)',
                      borderRadius: '0.5rem',
                      padding: '0.5rem',
                      marginBottom: '1.5rem',
                      maxHeight: '220px',
                      overflowY: 'auto'
                    }}
                  >
                    {gateDeps.map((d) => {
                      const on = gateIncluded.get(d.projectId)
                      // Undefined when the root pulled it in directly.
                      const parentTitle = gateTitles.get(d.requiredBy)
                      const parentOn = parentTitle === undefined || gateIncluded.get(d.requiredBy)
                      const canToggle = isOptionalDependency(d) && parentOn
                      return (
                        <label
                          key={d.projectId}
                          data-tip={
                            !gateChoosable
                              ? undefined
                              : !isOptionalDependency(d)
                                ? 'Needed for it to work, so always installed'
                                : !parentOn
                                  ? `Only needed by ${parentTitle}, which is left out`
                                  : undefined
                          }
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.7rem',
                            padding: '0.5rem',
                            opacity: on ? 1 : 0.5,
                            cursor: canToggle ? 'pointer' : 'default'
                          }}
                        >
                          {gateChoosable && (
                            <input
                              type="checkbox"
                              checked={on}
                              disabled={!canToggle}
                              onChange={() => toggleDependency(d.projectId)}
                              style={{ width: 'auto', margin: 0, flexShrink: 0 }}
                            />
                          )}
                          {d.iconUrl ? (
                            <img
                              src={d.iconUrl}
                              alt=""
                              width={28}
                              height={28}
                              style={{ borderRadius: '0.3rem', flexShrink: 0, objectFit: 'cover' }}
                            />
                          ) : (
                            <div
                              style={{
                                width: 28,
                                height: 28,
                                borderRadius: '0.3rem',
                                background: 'rgba(255,255,255,0.06)',
                                flexShrink: 0
                              }}
                            />
                          )}
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{d.title}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                              {TYPE_LABELS[d.projectType] || 'Project'} ·{' '}
                              {parentTitle ? `needed by ${parentTitle}` : d.slug}
                            </div>
                          </div>
                        </label>
                      )
                    })}
                  </div>
                </>
              )}

              <div style={{ display: 'flex', gap: '1rem' }}>
                <button
                  className="btn btn-secondary"
                  data-autofocus
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => setPendingAdd(null)}
                >
                  Cancel
                </button>
                <button
                  className="btn"
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() =>
                    performAdd(
                      pendingAdd.hit,
                      pendingAdd.versionId,
                      pendingAdd.warning
                        ? null
                        : installPlan(gateDeps, pendingAdd.hit.projectId, gateUnticked)
                    )
                  }
                >
                  <Download size={16} />
                  {pendingAdd.warning
                    ? 'Install anyway'
                    : gateCount === gateDeps.length
                      ? `Install all ${gateCount + 1}`
                      : gateCount === 0
                        ? 'Install without them'
                        : `Install ${gateCount + 1}`}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  )
}

/** Shown if a project's data breaks the preview, instead of blanking the app. */
function PreviewFailed({ error, onClose }) {
  useEscapeKey(onClose)
  const dialogRef = useFocusTrap()

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(15, 23, 42, 0.9)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9998,
        padding: '2rem'
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-label="This project could not be shown"
        className="card"
        style={{
          maxWidth: '460px',
          width: '100%',
          marginBottom: 0,
          border: '1px solid var(--danger)'
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginBottom: '0.75rem',
            color: 'var(--danger)'
          }}
        >
          <AlertTriangle size={20} />
          <h3 style={{ margin: 0 }}>This project could not be shown</h3>
        </div>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1rem' }}>
          Its details could not be displayed. The rest of the app is unaffected.
        </p>
        <pre
          style={{
            background: 'rgba(0,0,0,0.3)',
            padding: '0.75rem',
            borderRadius: '0.4rem',
            fontSize: '0.78rem',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            color: 'var(--danger)',
            marginBottom: '1.25rem'
          }}
        >
          {String(error?.message || error)}
        </pre>
        <button className="btn" data-autofocus onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  )
}
