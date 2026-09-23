import { useState, useRef, useEffect } from 'react'
import ModSearch from './ModSearch'
import Banner from './Banner'
import ConfirmDialog from './ConfirmDialog'
import ModFileDialog from './ModFileDialog'
import InfoTip from './InfoTip'
import { useEscapeKey, useFocusTrap } from '../lib/hooks'
import { hasShaderLoader, suggestedShaderLoader } from '../lib/shaderLoader'
import { contentSourceOf } from '../../../shared/contentSources'
import {
  Plus,
  Trash2,
  RefreshCw,
  Search,
  Download,
  FileText,
  ClipboardPaste,
  AlertTriangle,
  ArrowUpCircle,
  Pin,
  PinOff,
  Square,
  SlidersHorizontal
} from 'lucide-react'

// The wording for each content tab. Every tab holds a single kind, so rows no
// longer need a badge saying what they are.
const KIND_COPY = {
  mod: { title: 'Mods', add: 'Add Mod', one: 'mod', many: 'mods' },
  resourcepack: {
    title: 'Resource Packs',
    add: 'Add Resource Pack',
    one: 'resource pack',
    many: 'resource packs'
  },
  shaderpack: { title: 'Shaders', add: 'Add Shader', one: 'shader', many: 'shaders' }
}

const SOURCE_LABELS = {
  modrinth: 'Modrinth',
  curseforge: 'CurseForge',
  url: 'Direct URL',
  unknown: '—'
}

const hostOf = (url) => {
  try {
    return new URL(url).hostname
  } catch {
    return null
  }
}

const LOADER_NAMES = { fabric: 'Fabric', quilt: 'Quilt', neoforge: 'NeoForge', forge: 'Forge' }
const loaderName = (loader) => LOADER_NAMES[loader] || loader

export default function ModList({ kind = 'mod', mods, allMods = mods, onRefresh }) {
  const copy = KIND_COPY[kind] || KIND_COPY.mod
  const [searchTerm, setSearchTerm] = useState('')
  const [showSearch, setShowSearch] = useState(false)
  const [busyAction, setBusyAction] = useState(null)
  // slug -> { outdated, latestVersion }, populated by an explicit check.
  const [updates, setUpdates] = useState(null)
  const [checking, setChecking] = useState(false)

  // Surfaced errors that were previously swallowed silently.
  const [banner, setBanner] = useState(null)

  // Import States
  const [showImportModal, setShowImportModal] = useState(false)
  const [importText, setImportText] = useState('')
  const [isImporting, setIsImporting] = useState(false)
  const [importProgress, setImportProgress] = useState(null)
  const [importReport, setImportReport] = useState(null)
  // Errors raised while the modal is open must render inside it; the page-level
  // banner sits behind the overlay and would never be seen.
  const [importError, setImportError] = useState(null)
  // Set by the Stop button and checked between links.
  const cancelImport = useRef(false)
  const importDialogRef = useFocusTrap(showImportModal)

  const [confirmRemove, setConfirmRemove] = useState(null)
  const [editFile, setEditFile] = useState(null)
  const [savingFile, setSavingFile] = useState(false)

  // Update All runs file by file; this drives its progress line and Stop.
  const [updateProgress, setUpdateProgress] = useState(null)
  const cancelUpdate = useRef(false)

  // The shader loader to offer, once looked up, and a pending consent for it.
  const [loaderOffer, setLoaderOffer] = useState(null)
  const [confirmLoader, setConfirmLoader] = useState(null)

  // The whole pack, not just this tab: search and import must recognise a
  // project as installed whichever tab it lives on.
  const installedSlugs = new Set(allMods.map((m) => m.slug))

  const filteredMods = mods.filter((m) => m.name.toLowerCase().includes(searchTerm.toLowerCase()))

  const fail = (title, detail) => setBanner({ tone: 'error', title, detail })
  const notify = (tone, title, detail) => setBanner({ tone, title, detail })

  const handleRemove = async (mod) => {
    setConfirmRemove(null)
    setBusyAction(mod.slug)
    setBanner(null)
    // packwiz resolves by the .pw.toml basename, not the full filename.
    const res = await window.api.packwizRemove(mod.slug)
    setBusyAction(null)
    if (res.success) onRefresh()
    else fail(`Could not remove "${mod.name}"`, res.error)
  }

  const handleTogglePin = async (mod) => {
    setBusyAction(mod.slug)
    setBanner(null)
    const res = await window.api.packwizSetPinned({ slug: mod.slug, pinned: !mod.pinned })
    setBusyAction(null)
    if (res.success) onRefresh()
    else fail(`Could not ${mod.pinned ? 'unpin' : 'pin'} "${mod.name}"`, res.error)
  }

  const handleSaveFile = async (mod, settings) => {
    setSavingFile(true)
    setBanner(null)
    const res = await window.api.packwizSetFileSettings({
      slug: mod.slug,
      folder: mod.folder,
      ...settings
    })
    setSavingFile(false)
    setEditFile(null)
    if (res.success) onRefresh()
    else fail(`Could not change the settings for "${mod.name}"`, res.error)
  }

  // Direct-URL files have no update metadata, so packwiz cannot update them:
  // fetching the link again is the only way to pick up a new build.
  const handleRefetch = async (mod) => {
    setBusyAction(mod.slug)
    setBanner(null)
    const res = await window.api.packwizRefetchExternal(mod.slug, mod.folder)
    setBusyAction(null)

    if (!res.success) {
      fail(`Could not fetch "${mod.name}" again`, res.error)
      return
    }
    notify(
      res.changed ? 'success' : 'info',
      res.changed ? `Updated "${mod.name}"` : `"${mod.name}" is unchanged`,
      res.changed
        ? 'The file at that link had changed, so the pack now points at the new one.'
        : 'The file at that link is the same one the pack already has.'
    )
    onRefresh()
  }

  const handleCheckUpdates = async () => {
    setChecking(true)
    setBanner(null)
    const res = await window.api.checkUpdates({ kind })
    setChecking(false)

    if (!res.ok) {
      fail('Could not check for updates', res.error)
      return
    }

    const map = {}
    for (const r of res.results) map[r.slug] = r
    setUpdates(map)

    const outdated = res.results.filter((r) => r.outdated).length
    // Only Modrinth files can be checked; say so rather than implying full coverage.
    const notModrinth = mods.filter((m) => m.source !== 'modrinth').length
    const skipped =
      (res.failed ? ` ${res.failed} could not be checked.` : '') +
      (notModrinth
        ? ` ${notModrinth} CurseForge or direct-URL file${notModrinth === 1 ? ' was' : 's were'} not checked; Update All still updates CurseForge files.`
        : '')

    if (outdated === 0) {
      notify(
        'success',
        'Everything is up to date',
        `Checked ${res.checked} Modrinth file${res.checked === 1 ? '' : 's'}.${skipped}`
      )
    } else {
      notify(
        'info',
        `${outdated} update${outdated === 1 ? '' : 's'} available`,
        `Use the arrow on each row, or Update All.${skipped}`
      )
    }
  }

  const handleUpdateOne = async (mod) => {
    setBusyAction(mod.slug)
    setBanner(null)
    const res = await window.api.packwizUpdateOne(mod.slug, mod.folder)
    setBusyAction(null)

    if (res.success) {
      setUpdates((prev) =>
        prev ? { ...prev, [mod.slug]: { ...prev[mod.slug], outdated: false } } : prev
      )
      onRefresh()
    } else {
      fail(`Could not update "${mod.name}"`, res.error)
    }
  }

  // packwiz update --all cannot be limited to one folder, so each tab updates
  // its own files one at a time. Direct-URL files have no update system, and
  // pinned files are meant to stay where they are.
  const handleUpdateAll = async () => {
    const targets = mods.filter(
      (m) => (m.source === 'modrinth' || m.source === 'curseforge') && !m.pinned && !m.error
    )
    if (targets.length === 0) {
      notify(
        'info',
        `No ${copy.many} to update`,
        'Only Modrinth and CurseForge files that are not pinned can be updated.'
      )
      return
    }

    setBusyAction('update-all')
    setBanner(null)
    cancelUpdate.current = false
    const failures = []
    let updated = 0
    let done = 0

    for (const mod of targets) {
      if (cancelUpdate.current) break
      done++
      setUpdateProgress(`Updating ${done} of ${targets.length}: ${mod.name}`)
      const res = await window.api.packwizUpdateOne(mod.slug, mod.folder)
      if (!res.success) failures.push(`${mod.name}: ${res.error}`)
      else if (res.changed) updated++
    }

    setUpdateProgress(null)
    setBusyAction(null)
    setUpdates(null)
    onRefresh()

    const stopped = cancelUpdate.current ? ` Stopped after ${done} of ${targets.length}.` : ''
    const summary = `${updated} of ${done} ${done === 1 ? copy.one : copy.many} updated.${stopped}`
    if (failures.length > 0) {
      fail(`${failures.length} could not be updated`, `${summary}\n${failures.join('\n')}`)
    } else {
      notify('success', updated > 0 ? `Updated ${copy.many}` : 'Everything is up to date', summary)
    }
  }

  // Shader packs do nothing without a shader loader mod. Only asked on the
  // Shaders tab, and only once it actually has shaders.
  const needsShaderLoader = kind === 'shaderpack' && mods.length > 0 && !hasShaderLoader(allMods)

  useEffect(() => {
    if (!needsShaderLoader) return
    let cancelled = false
    const lookUp = async () => {
      const ctx = await window.api.packContext()
      const loader = suggestedShaderLoader(ctx.loader)
      // Offer a loader only when Modrinth has a build of it for this pack:
      // Oculus, for one, has none for recent Minecraft versions.
      const res = loader
        ? await window.api.modrinthVersions(loader.projectId, { kind: 'mod' })
        : null
      if (cancelled) return
      setLoaderOffer({
        loader,
        available: !!res?.ok && res.data.length > 0,
        mcVersion: ctx.mcVersion,
        packLoader: ctx.loader
      })
    }
    lookUp()
    return () => {
      cancelled = true
    }
  }, [needsShaderLoader])

  const installShaderLoader = async (loader) => {
    setConfirmLoader(null)
    setBusyAction('shader-loader')
    setBanner(null)
    const res = await window.api.packwizAddModrinth({ projectId: loader.projectId })
    setBusyAction(null)
    if (!res.success) {
      fail(`Could not add ${loader.name}`, res.error)
      return
    }
    const extras = (res.added || []).filter((slug) => slug !== loader.slug)
    notify(
      'success',
      `Added ${loader.name}`,
      extras.length > 0
        ? `packwiz also added ${extras.join(', ')}, which ${loader.name} needs. They are on the Mods tab.`
        : `It is on the Mods tab. Shaders in this pack can now load.`
    )
    onRefresh()
  }

  // The same consent rule as search: say what else packwiz will install first.
  const handleAddShaderLoader = async (loader) => {
    setBusyAction('shader-loader')
    const deps = await window.api.modrinthDependencies({
      projectId: loader.projectId,
      kind: 'mod'
    })
    setBusyAction(null)
    if (deps.ok && deps.data.length === 0) {
      await installShaderLoader(loader)
      return
    }
    setConfirmLoader({
      loader,
      deps: deps.ok ? deps.data : [],
      warning: deps.ok ? null : deps.error
    })
  }

  const handleSelectImportFile = async () => {
    const path = await window.api.selectPath(['openFile'])
    if (!path) return
    const res = await window.api.readFile(path)
    if (res.error) setImportError(`Could not read that file: ${res.error}`)
    else {
      setImportError(null)
      setImportText(res.content)
    }
  }

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText()
      setImportText(text)
    } catch {
      fail(
        'Clipboard unavailable',
        'Could not read the clipboard. Paste into the box with Ctrl+V instead.'
      )
    }
  }

  const parseAndImport = async () => {
    if (!importText.trim()) return
    setIsImporting(true)
    setImportReport(null)
    setImportError(null)
    cancelImport.current = false

    // Extract anything that looks like a URL, excluding trailing parentheses
    // often found in markdown/exports, and trailing sentence punctuation.
    const urlRegex = /https?:\/\/[^\s"'<>()[\]]+/g
    const matches = (importText.match(urlRegex) || []).map((u) => u.replace(/[.,;:]+$/, ''))

    // Only genuine Modrinth and CurseForge links, deduplicated: exported lists
    // routinely repeat the same project URL.
    const validUrls = [...new Set(matches.filter((u) => contentSourceOf(u)))]

    if (validUrls.length === 0) {
      setIsImporting(false)
      setImportError('No Modrinth or CurseForge URLs were found in that text.')
      return
    }

    const failures = []
    let skipped = 0
    let successCount = 0
    let processed = 0

    for (const url of validUrls) {
      if (cancelImport.current) break
      processed++

      // The last path segment is the project slug, which packwiz also uses as
      // the file name, so projects already in the pack are skipped up front.
      const slug = new URL(url).pathname.split('/').filter(Boolean).pop()
      if (slug && installedSlugs.has(slug)) {
        skipped++
        continue
      }

      setImportProgress(
        `Installing (${processed}/${validUrls.length}): ${(slug || url).substring(0, 40)}`
      )
      const res = await window.api.packwizAddUrl(url)
      if (res.success) successCount++
      else failures.push({ url, error: res.error })
    }

    setImportProgress(null)
    setIsImporting(false)
    setImportReport({
      total: validUrls.length,
      successCount,
      failures,
      skipped,
      cancelled: cancelImport.current,
      notAttempted: validUrls.length - processed
    })
    onRefresh()
  }

  const closeImportModal = () => {
    setShowImportModal(false)
    setImportReport(null)
    setImportError(null)
    setImportText('')
  }

  useEscapeKey(closeImportModal, showImportModal && !isImporting)

  return (
    <div style={{ position: 'relative' }}>
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '2rem'
        }}
      >
        <h2 style={{ marginBottom: 0 }}>
          {copy.title} ({mods.length})
        </h2>
        <div style={{ display: 'flex', gap: '1rem' }}>
          {/* An exported modlist mixes kinds; packwiz files each link by its
              real type, so importing lives on the Mods tab alone. */}
          {kind === 'mod' && (
            <button className="btn btn-secondary" onClick={() => setShowImportModal(true)}>
              <Download size={16} />
              Import List
            </button>
          )}
          <button
            className="btn btn-secondary"
            onClick={handleCheckUpdates}
            disabled={checking || busyAction === 'update-all'}
            data-tip={`Checks ${copy.many} added from Modrinth. CurseForge and direct-URL files are not checked.`}
            data-tip-pos="below"
          >
            <ArrowUpCircle size={16} className={checking ? 'spin' : ''} />
            Check Updates
          </button>
          <button
            className="btn btn-secondary"
            onClick={handleUpdateAll}
            disabled={busyAction === 'update-all'}
            data-tip={`Updates every ${copy.one} on this tab that packwiz can update, including CurseForge. Pinned files are left alone.`}
            data-tip-pos="below"
          >
            <RefreshCw size={16} className={busyAction === 'update-all' ? 'spin' : ''} />
            Update All
          </button>
          <InfoTip tip="content.updates" label="Check Updates and Update All" align="right" />
          <button className="btn" onClick={() => setShowSearch((v) => !v)}>
            <Plus size={16} />
            {copy.add}
          </button>
        </div>
      </header>

      {/* The result of the last action sits right under the buttons, above
          the standing shader loader warning. */}
      {banner && (
        <Banner
          tone={banner.tone || 'error'}
          title={banner.title}
          onDismiss={() => setBanner(null)}
        >
          {banner.detail}
        </Banner>
      )}

      {updateProgress && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            marginBottom: '1.25rem',
            padding: '0.7rem 1rem',
            background: 'rgba(56, 189, 248, 0.1)',
            border: '1px solid rgba(56, 189, 248, 0.3)',
            borderRadius: '0.5rem',
            color: 'var(--accent)',
            fontSize: '0.85rem'
          }}
        >
          <RefreshCw size={16} className="spin" style={{ flexShrink: 0 }} />
          <span style={{ flex: 1, minWidth: 0 }}>{updateProgress}</span>
          <button
            className="btn btn-secondary"
            style={{ padding: '0.3rem 0.8rem' }}
            onClick={() => {
              cancelUpdate.current = true
            }}
            data-tip="Finish the file being updated now, then stop"
            data-tip-pos="below"
          >
            <Square size={12} /> Stop
          </button>
        </div>
      )}

      {needsShaderLoader && loaderOffer && (
        <Banner tone="warning" title="These shaders need a shader loader">
          {loaderOffer.loader && loaderOffer.available ? (
            <>
              Shader packs do nothing on their own, and this pack has no Iris, Oculus or OptiFine.{' '}
              {loaderOffer.loader.name} loads them on {loaderName(loaderOffer.packLoader)}.
              <div style={{ marginTop: '0.6rem' }}>
                <button
                  className="btn"
                  style={{ padding: '0.35rem 0.9rem' }}
                  onClick={() => handleAddShaderLoader(loaderOffer.loader)}
                  disabled={busyAction === 'shader-loader'}
                >
                  {busyAction === 'shader-loader' ? (
                    <RefreshCw size={14} className="spin" />
                  ) : (
                    <Plus size={14} />
                  )}
                  Add {loaderOffer.loader.name}
                </button>
              </div>
            </>
          ) : loaderOffer.loader ? (
            `Shader packs do nothing on their own, and this pack has no Iris, Oculus or OptiFine. ${loaderOffer.loader.name} would load them, but Modrinth has no build of it for Minecraft ${loaderOffer.mcVersion} on ${loaderName(loaderOffer.packLoader)}, so the app cannot add it.`
          ) : (
            'Shader packs do nothing on their own: they need a shader loader mod such as Iris or OptiFine. This pack has no mod loader for Iris to run on, so the app cannot add one.'
          )}
        </Banner>
      )}

      {showSearch && (
        <ModSearch
          kind={kind}
          installedSlugs={installedSlugs}
          onAdded={onRefresh}
          onClose={() => setShowSearch(false)}
        />
      )}

      <div className="card">
        <div style={{ marginBottom: '1.5rem', position: 'relative' }}>
          <Search
            size={18}
            style={{
              position: 'absolute',
              left: '12px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-secondary)'
            }}
          />
          <input
            style={{ paddingLeft: '2.5rem' }}
            placeholder={`Search ${copy.many}...`}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <table className="mod-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>File</th>
              <th>
                Source <InfoTip tip="content.source" label="Source" />
              </th>
              <th>
                Side <InfoTip tip="content.side" label="Side" />
              </th>
              <th style={{ width: '210px' }}>
                Actions <InfoTip tip="content.actions" label="Actions" align="right" />
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredMods.map((mod) => (
              <tr key={mod.slug}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontWeight: 600 }}>{mod.name}</span>
                    {mod.pinned && (
                      <Pin
                        size={12}
                        style={{ color: 'var(--warning)', flexShrink: 0 }}
                        aria-label="Pinned"
                      />
                    )}
                    {mod.option && (
                      <span
                        className="status-badge"
                        data-tip={mod.option.description || undefined}
                        style={{
                          background: 'rgba(20, 184, 166, 0.12)',
                          color: '#14b8a6',
                          border: '1px solid rgba(20, 184, 166, 0.25)',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {mod.option.default ? 'Optional' : 'Optional · off'}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                    {mod.folder ? `${mod.folder}/${mod.filename}` : mod.filename}
                    {mod.source === 'url' &&
                      hostOf(mod.downloadUrl) &&
                      ` · ${hostOf(mod.downloadUrl)}`}
                  </div>
                </td>
                <td
                  style={{
                    fontSize: '0.8rem',
                    color: 'var(--text-secondary)',
                    wordBreak: 'break-all'
                  }}
                >
                  {mod.error ? (
                    <span style={{ color: 'var(--danger)' }}>{mod.error}</span>
                  ) : (
                    mod.jarFile || '—'
                  )}
                </td>
                <td style={{ fontSize: '0.8rem' }}>
                  {SOURCE_LABELS[mod.source] || SOURCE_LABELS.unknown}
                </td>
                <td>
                  {/* A button, not a badge: the side is editable, and a label
                      that looks inert invites a click that does nothing. */}
                  <button
                    type="button"
                    className={`status-badge side-${mod.side || 'both'} side-button`}
                    onClick={() => setEditFile(mod)}
                    disabled={busyAction === mod.slug || !!mod.error}
                    data-tip="Change which side this installs on"
                    aria-label={`Side: ${mod.side || 'both'}. Change settings for ${mod.name}`}
                  >
                    {mod.side || 'both'}
                  </button>
                </td>
                <td>
                  {updates?.[mod.slug]?.outdated && (
                    <button
                      onClick={() => handleUpdateOne(mod)}
                      disabled={busyAction === mod.slug}
                      data-tip={`Update to ${updates[mod.slug].latestVersion || 'the latest version'}`}
                      aria-label={`Update ${mod.name}`}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--success)',
                        cursor: 'pointer',
                        padding: '0.5rem'
                      }}
                    >
                      {busyAction === mod.slug ? (
                        <RefreshCw size={16} className="spin" />
                      ) : (
                        <ArrowUpCircle size={16} />
                      )}
                    </button>
                  )}
                  {mod.source === 'url' && (
                    <button
                      onClick={() => handleRefetch(mod)}
                      disabled={busyAction === mod.slug || !!mod.error}
                      data-tip={`Fetch this file again from ${hostOf(mod.downloadUrl) || 'its link'}, to pick up a new build`}
                      aria-label={`Fetch ${mod.name} again`}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--accent)',
                        cursor: 'pointer',
                        padding: '0.5rem'
                      }}
                    >
                      {busyAction === mod.slug ? (
                        <RefreshCw size={16} className="spin" />
                      ) : (
                        <Download size={16} />
                      )}
                    </button>
                  )}
                  <button
                    onClick={() => setEditFile(mod)}
                    disabled={busyAction === mod.slug || !!mod.error}
                    data-tip="Settings: which side this installs on, and whether players can leave it out"
                    aria-label={`Settings for ${mod.name}`}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: mod.option ? '#14b8a6' : 'var(--text-secondary)',
                      cursor: 'pointer',
                      padding: '0.5rem'
                    }}
                  >
                    <SlidersHorizontal size={16} />
                  </button>
                  <button
                    onClick={() => handleTogglePin(mod)}
                    disabled={busyAction === mod.slug}
                    data-tip={
                      mod.pinned
                        ? 'Unpin: let updates change this file again'
                        : 'Pin: keep this exact version when updating'
                    }
                    aria-label={mod.pinned ? `Unpin ${mod.name}` : `Pin ${mod.name}`}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: mod.pinned ? 'var(--warning)' : 'var(--text-secondary)',
                      cursor: 'pointer',
                      padding: '0.5rem'
                    }}
                  >
                    {mod.pinned ? <PinOff size={16} /> : <Pin size={16} />}
                  </button>
                  <button
                    onClick={() => setConfirmRemove(mod)}
                    disabled={busyAction === mod.slug}
                    data-tip="Remove from the pack"
                    aria-label={`Remove ${mod.name}`}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--danger)',
                      cursor: 'pointer',
                      padding: '0.5rem'
                    }}
                  >
                    {busyAction === mod.slug ? (
                      <RefreshCw size={16} className="spin" />
                    ) : (
                      <Trash2 size={16} />
                    )}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {filteredMods.length === 0 && (
          <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
            {mods.length === 0 ? `No ${copy.many} yet.` : 'Nothing matches your search.'}
          </div>
        )}
      </div>

      {confirmRemove && (
        <ConfirmDialog
          title={`Remove ${confirmRemove.name}?`}
          confirmLabel="Remove"
          danger
          onCancel={() => setConfirmRemove(null)}
          onConfirm={() => handleRemove(confirmRemove)}
        >
          This deletes{' '}
          <code>
            {confirmRemove.folder}/{confirmRemove.filename}
          </code>{' '}
          from the pack.
        </ConfirmDialog>
      )}

      {confirmLoader && (
        <ConfirmDialog
          title={`Add ${confirmLoader.loader.name}?`}
          confirmLabel={`Add ${confirmLoader.loader.name}`}
          onCancel={() => setConfirmLoader(null)}
          onConfirm={() => installShaderLoader(confirmLoader.loader)}
        >
          {confirmLoader.warning
            ? `Could not check what ${confirmLoader.loader.name} depends on (${confirmLoader.warning}). packwiz will still add anything it requires.`
            : `${confirmLoader.loader.name} needs ${confirmLoader.deps.map((d) => d.title).join(', ')}, so packwiz will add ${confirmLoader.deps.length === 1 ? 'that' : 'those'} to the Mods tab too.`}
        </ConfirmDialog>
      )}

      {editFile && (
        <ModFileDialog
          // A fresh dialog per file: its fields are seeded from the mod once,
          // when it mounts.
          key={editFile.slug}
          mod={editFile}
          busy={savingFile}
          onCancel={() => setEditFile(null)}
          onSave={(settings) => handleSaveFile(editFile, settings)}
        />
      )}

      {/* Import Modal */}
      {showImportModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15, 23, 42, 0.9)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '2rem'
          }}
        >
          <div
            ref={importDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Import modlist"
            className="card"
            style={{
              maxWidth: '600px',
              width: '100%',
              border: '1px solid var(--accent)',
              maxHeight: '100%',
              overflowY: 'auto'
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
              <Download size={24} />
              <h3 style={{ margin: 0 }}>Import Modlist</h3>
            </div>

            {importReport ? (
              <div>
                <p style={{ marginBottom: '1rem' }}>
                  Added{' '}
                  <strong style={{ color: 'var(--success)' }}>{importReport.successCount}</strong>{' '}
                  of {importReport.total} links.
                  {importReport.skipped > 0 && ` ${importReport.skipped} were already installed.`}
                  {importReport.cancelled &&
                    ` Stopped early, so ${importReport.notAttempted} were not attempted.`}
                </p>

                {importReport.failures.length > 0 && (
                  <div style={{ marginBottom: '1.5rem' }}>
                    <div
                      style={{ fontWeight: 600, color: 'var(--danger)', marginBottom: '0.5rem' }}
                    >
                      {importReport.failures.length} failed:
                    </div>
                    <div
                      style={{
                        maxHeight: '240px',
                        overflowY: 'auto',
                        background: 'rgba(0,0,0,0.3)',
                        borderRadius: '0.5rem',
                        padding: '0.8rem'
                      }}
                    >
                      {importReport.failures.map((f) => (
                        <div key={f.url} style={{ marginBottom: '0.8rem', fontSize: '0.8rem' }}>
                          <div style={{ color: 'var(--text-primary)', wordBreak: 'break-all' }}>
                            {f.url}
                          </div>
                          <div style={{ color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>
                            {f.error}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  className="btn"
                  style={{ width: '100%', justifyContent: 'center' }}
                  onClick={closeImportModal}
                >
                  Done
                </button>
              </div>
            ) : (
              <div>
                <p
                  style={{
                    color: 'var(--text-secondary)',
                    fontSize: '0.9rem',
                    lineHeight: '1.5',
                    marginBottom: '1.5rem'
                  }}
                >
                  Paste an exported modlist or load a file (e.g. from Prism Launcher). The app scans
                  the text for Modrinth and CurseForge URLs and installs them one by one.
                </p>

                <div
                  style={{
                    marginBottom: '1rem',
                    background: 'rgba(0,0,0,0.3)',
                    padding: '1rem',
                    borderRadius: '0.5rem'
                  }}
                >
                  <strong>Tip for Prism Launcher:</strong>
                  <ul
                    style={{
                      margin: '0.5rem 0 0 1.2rem',
                      fontSize: '0.85rem',
                      color: 'var(--text-secondary)'
                    }}
                  >
                    <li>Select your instance &gt; Export &gt; Export list...</li>
                    <li>Make sure to export as TXT or HTML.</li>
                    <li>
                      You can either copy the contents and paste them below, or select the file
                      directly.
                    </li>
                  </ul>
                </div>

                <textarea
                  style={{
                    width: '100%',
                    minHeight: '150px',
                    background: 'rgba(0,0,0,0.2)',
                    border: '1px solid var(--border)',
                    borderRadius: '0.5rem',
                    color: 'white',
                    padding: '0.8rem',
                    fontFamily: 'inherit',
                    marginBottom: '1rem'
                  }}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder="Paste text containing mod URLs here..."
                  disabled={isImporting}
                />

                {importProgress && (
                  <div
                    style={{
                      marginBottom: '1rem',
                      padding: '0.8rem',
                      background: 'rgba(56, 189, 248, 0.1)',
                      color: 'var(--accent)',
                      borderRadius: '0.4rem',
                      fontSize: '0.9rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem'
                    }}
                  >
                    <RefreshCw size={16} className="spin" />
                    {importProgress}
                  </div>
                )}

                {importError && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '0.5rem',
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
                    <span>{importError}</span>
                  </div>
                )}

                <div style={{ display: 'flex', gap: '1rem' }}>
                  <button
                    className="btn btn-secondary"
                    onClick={handleSelectImportFile}
                    disabled={isImporting}
                  >
                    <FileText size={16} /> Load File
                  </button>
                  <button
                    className="btn btn-secondary"
                    onClick={handlePasteClipboard}
                    disabled={isImporting}
                  >
                    <ClipboardPaste size={16} /> Paste Text
                  </button>
                  <div style={{ flex: 1 }} />
                  {isImporting ? (
                    <button
                      className="btn btn-secondary"
                      onClick={() => {
                        cancelImport.current = true
                      }}
                      data-tip="Finish the link being installed now, then stop"
                      data-tip-pos="below"
                    >
                      <Square size={14} /> Stop
                    </button>
                  ) : (
                    <button className="btn btn-secondary" onClick={closeImportModal}>
                      Cancel
                    </button>
                  )}
                  <button
                    className="btn"
                    onClick={parseAndImport}
                    disabled={isImporting || !importText.trim()}
                  >
                    {isImporting ? 'Importing...' : 'Start Import'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <style>{`
        .spin { animation: spin 1s linear infinite; }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  )
}
