import { ipcMain, dialog, app, BrowserWindow, shell } from 'electron'
import { execFile } from 'child_process'
import fs from 'fs'
import path from 'path'
import * as TOML from '@iarna/toml'
import {
  saveToken,
  loadToken,
  clearToken,
  hasToken,
  redact,
  cleanUrl,
  authArgs
} from './credentials'
import * as modrinth from './modrinth'
import * as gitOps from './git'
import * as github from './github'
import { readModOption, setModOption, setModSide, SIDES } from './modFile'
import {
  isValidSlug,
  contentSourceOf,
  externalFileUrl,
  isValidDisplayName,
  metaNameFor,
  isContentKind,
  folderForKind,
  curseforgeFolderFor
} from '../shared/contentSources'
import { isHttpsGithubRepoUrl } from '../shared/repo'
import { packTomlUrl, defaultBranchOf } from '../shared/share'
import { getUserAgent } from './userAgent'

const PACKWIZ_BIN = process.platform === 'win32' ? 'packwiz.exe' : 'packwiz'

// packwiz downloads version manifests and mod files, so give it room. init and
// bulk updates hit the network repeatedly and need considerably more.
const TIMEOUT_DEFAULT = 60_000
const TIMEOUT_INIT = 180_000
const TIMEOUT_UPDATE = 300_000
// packwiz downloads the whole file to hash it before adding it by URL.
const TIMEOUT_EXTERNAL = 300_000

export function setupHandlers() {
  // Only adopt the launch directory as the active project when it actually
  // looks like a modpack. Defaulting to cwd unconditionally meant the renderer
  // never saw a null path and the welcome screen was unreachable.
  const launchDir = process.env.PORTABLE_EXECUTABLE_DIR || process.cwd()
  let projectPath = fs.existsSync(path.join(launchDir, 'pack.toml')) ? launchDir : null

  // Kill a git command that has produced no output for this long. Without it a
  // fetch against an unreachable remote hangs the GitHub tab indefinitely.
  const GIT_SILENCE_TIMEOUT = 25_000
  const newGit = (dir) => gitOps.createGit(dir, { timeout: { block: GIT_SILENCE_TIMEOUT } })

  let git = projectPath ? newGit(projectPath) : null
  let packwizOverride = null

  // Paths the user has explicitly picked through a file or folder dialog. The
  // renderer can only read a file, adopt a project folder, clone into a folder
  // or choose a packwiz binary from these sets - never name a path itself.
  const pickedFiles = new Set()
  const pickedDirs = new Set()

  const noProject = () => ({ success: false, error: 'No modpack folder is selected.' })

  // The window is looked up per call: on macOS the original window can be
  // destroyed and recreated, which would leave a captured reference dangling.
  const currentWindow = () => BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0]

  // Discovery order: manual override > project folder > install dir > bundled
  // resources > cwd > system PATH.
  function resolvePackwiz() {
    const candidates = [
      packwizOverride,
      projectPath && path.join(projectPath, PACKWIZ_BIN),
      path.join(path.dirname(app.getPath('exe')), PACKWIZ_BIN),
      process.resourcesPath && path.join(process.resourcesPath, PACKWIZ_BIN),
      path.join(process.cwd(), PACKWIZ_BIN)
    ]

    for (const candidate of candidates) {
      if (candidate && fs.existsSync(candidate)) return candidate
    }
    return 'packwiz'
  }

  // Args are passed as an array and spawned without a shell. Building a shell
  // string here meant any & | ^ > in a mod URL or filename split the command.
  function runPackwiz(args, { timeout = TIMEOUT_DEFAULT, input = '', assumeYes = true } = {}) {
    if (!projectPath) return Promise.resolve({ ...noProject(), stdout: '', stderr: '' })

    const exe = resolvePackwiz()
    // -y answers prompts with their default instead of blocking on stdin.
    // Without it the caller supplies the answers as input; stdin is closed
    // after that, so a prompt it did not expect fails instead of hanging.
    const fullArgs = assumeYes ? [...args, '-y'] : args

    return new Promise((resolve) => {
      const child = execFile(
        exe,
        fullArgs,
        { cwd: projectPath, timeout, windowsHide: true, maxBuffer: 10 * 1024 * 1024 },
        (error, stdout, stderr) => {
          if (!error) return resolve({ success: true, stdout, stderr, error: '' })

          let message
          if (error.killed || error.signal) {
            message =
              'packwiz timed out after ' +
              Math.round(timeout / 1000) +
              's and was stopped. It may have been waiting for input, or the network is slow.'
          } else if (error.code === 'ENOENT') {
            message =
              'Could not run packwiz (looked for "' + exe + '"). Set its location in Settings.'
          } else {
            message = stderr.trim() || stdout.trim() || error.message
          }
          resolve({ success: false, stdout, stderr, error: message })
        }
      )

      // Close stdin so an unanticipated prompt fails immediately rather than
      // hanging until the timeout expires.
      if (child.stdin) {
        child.stdin.on('error', () => {})
        if (input) child.stdin.write(input)
        child.stdin.end()
      }
    })
  }

  const LOADER_KEYS = ['fabric', 'quilt', 'neoforge', 'forge', 'liteloader']

  // packwiz files each kind of content in its own folder. Scanning only mods/
  // made resource packs and shaders in a cloned pack invisible.
  const CONTENT_FOLDERS = [
    { folder: 'mods', kind: 'mod' },
    { folder: 'resourcepacks', kind: 'resourcepack' },
    { folder: 'shaderpacks', kind: 'shaderpack' }
  ]

  // The Minecraft version and loader the pack targets, used to filter searches
  // so a 1.21 jar is never offered for a 1.20.1 pack.
  function packContext() {
    if (!projectPath) return { mcVersion: null, loader: null }
    try {
      const packPath = path.join(projectPath, 'pack.toml')
      if (!fs.existsSync(packPath)) return { mcVersion: null, loader: null }
      const data = TOML.parse(fs.readFileSync(packPath, 'utf8'))
      const versions = data.versions || {}
      return {
        mcVersion: versions.minecraft || null,
        loader: LOADER_KEYS.find((k) => versions[k]) || null
      }
    } catch {
      return { mcVersion: null, loader: null }
    }
  }

  ipcMain.handle('pack-context', async () => packContext())

  // Every .pw.toml in the pack as a "folder/name" key, across all content
  // folders. The folder is kept because a mod and a resource pack can share a
  // name, and the kind of what was just added decides how it is treated.
  function contentEntries() {
    const out = []
    for (const { folder } of CONTENT_FOLDERS) {
      try {
        const dir = path.join(projectPath, folder)
        if (!fs.existsSync(dir)) continue
        for (const f of fs.readdirSync(dir)) {
          if (f.endsWith('.pw.toml')) out.push(`${folder}/${f.replace(/\.pw\.toml$/, '')}`)
        }
      } catch {
        /* skip unreadable folders */
      }
    }
    return out
  }

  const slugOfEntry = (entry) => entry.slice(entry.indexOf('/') + 1)

  // Every .pw.toml basename currently in the pack, across all content folders.
  const contentSlugs = () => contentEntries().map(slugOfEntry)

  const CLIENT_ONLY_FOLDERS = new Set(['resourcepacks', 'shaderpacks'])

  /**
   * Resource packs and shaders only ever run on clients, but Modrinth reports
   * their environment as "unknown" and CurseForge reports none, so packwiz
   * marks them "both" and servers download them for nothing. Newly added ones
   * are switched to client; anything already marked client or server is left
   * alone. If the index cannot be refreshed, the files are put back as packwiz
   * wrote them, since the add itself has already succeeded.
   */
  async function defaultToClientSide(entries) {
    const originals = new Map()
    for (const entry of entries) {
      const folder = entry.slice(0, entry.indexOf('/'))
      if (!CLIENT_ONLY_FOLDERS.has(folder)) continue
      const file = path.join(projectPath, folder, `${slugOfEntry(entry)}.pw.toml`)
      try {
        const text = fs.readFileSync(file, 'utf8')
        const side = TOML.parse(text).side
        if (side && side !== 'both') continue
        fs.writeFileSync(file, setModSide(text, 'client'))
        originals.set(file, text)
      } catch {
        /* a file that cannot be edited safely keeps the side packwiz gave it */
      }
    }
    if (originals.size === 0) return

    const res = await runPackwiz(['refresh'])
    if (!res.success) {
      for (const [file, text] of originals) {
        try {
          fs.writeFileSync(file, text)
        } catch {
          /* nothing more can be done; the next refresh will reconcile it */
        }
      }
    }
  }

  /**
   * Run a packwiz add - or several, passed as a function - reporting the names
   * that were added and fixing up their side.
   */
  async function addAndReport(argsOrRun, opts) {
    const before = new Set(contentEntries())
    const res =
      typeof argsOrRun === 'function' ? await argsOrRun() : await runPackwiz(argsOrRun, opts)
    const addedEntries = contentEntries().filter((entry) => !before.has(entry))
    if (res.success) await defaultToClientSide(addedEntries)
    return {
      ...res,
      added: addedEntries.map(slugOfEntry),
      // Where each file landed: packwiz files by real type, so a shader link
      // pasted on the Mods tab still ends up under shaderpacks/.
      addedIn: addedEntries.map((entry) => ({
        folder: entry.slice(0, entry.indexOf('/')),
        slug: slugOfEntry(entry)
      }))
    }
  }

  /** Modrinth project ids already in the pack, from every content folder. */
  function installedModrinthIds() {
    const ids = []
    for (const { folder } of CONTENT_FOLDERS) {
      try {
        const dir = path.join(projectPath, folder)
        if (!fs.existsSync(dir)) continue
        for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.pw.toml'))) {
          try {
            const data = TOML.parse(fs.readFileSync(path.join(dir, file), 'utf8'))
            const id = data.update?.modrinth?.['mod-id']
            if (id) ids.push(id)
          } catch {
            /* skip unparseable metadata */
          }
        }
      } catch {
        /* skip unreadable folders */
      }
    }
    return ids
  }

  const kindOrMod = (kind) => (isContentKind(kind) ? kind : 'mod')

  // Required dependencies that are not already installed. Advisory only:
  // packwiz does its own resolution at install time, so this exists to tell the
  // user what is about to be pulled in rather than to drive the install.
  ipcMain.handle('modrinth-dependencies', async (event, { projectId, versionId, kind } = {}) => {
    if (!projectId) return { ok: false, error: 'No project id supplied.' }
    if (!projectPath) return { ok: false, error: 'No modpack folder is selected.' }
    const { mcVersion, loader } = packContext()

    // Match installed content by Modrinth project id so a dependency already
    // in the pack under a different slug is not offered again.
    return modrinth.requiredDependencies(projectId, versionId, {
      mcVersion,
      loader,
      kind: kindOrMod(kind),
      installedProjectIds: installedModrinthIds()
    })
  })

  // Modrinth search. CurseForge is not searchable without an API key, so it
  // stays URL-only and goes through packwiz-add-url.
  ipcMain.handle('modrinth-search', async (event, { query, index, limit, offset, kind } = {}) => {
    const { mcVersion, loader } = packContext()
    return modrinth.search(query, {
      kind: kindOrMod(kind),
      mcVersion,
      loader,
      index,
      limit,
      offset
    })
  })

  ipcMain.handle('modrinth-project', async (event, idOrSlug) => {
    if (!idOrSlug) return { ok: false, error: 'No project supplied.' }
    return modrinth.project(idOrSlug)
  })

  ipcMain.handle('modrinth-versions', async (event, projectId, { kind } = {}) => {
    if (!projectId) return { ok: false, error: 'No project id supplied.' }
    const { mcVersion, loader } = packContext()
    return modrinth.versions(projectId, { mcVersion, loader, kind: kindOrMod(kind) })
  })

  // Install a Modrinth project by id. Omitting the version id lets packwiz
  // resolve the latest version compatible with the pack.
  // Modrinth project ids are base62, so a valid one can never be read as a flag.
  const isModrinthId = (id) => typeof id === 'string' && /^[A-Za-z0-9]{1,64}$/.test(id)

  ipcMain.handle(
    'packwiz-add-modrinth',
    async (event, { projectId, versionId, dependencies } = {}) => {
      if (!projectPath) return noProject()
      if (!projectId) return { success: false, error: 'No project id supplied.' }
      const args = ['modrinth', 'add', '--project-id', String(projectId)]
      if (versionId) args.push('--version-id', String(versionId))

      // packwiz installs required dependencies alongside the requested project,
      // and files each in its own folder by project type. Diffing the content
      // folders reports exactly what landed without parsing its output.
      if (dependencies === undefined) return addAndReport(args)

      // A plan means some dependencies were left out. packwiz only asks "add
      // them all?", so it is told no, and each chosen dependency is added after
      // it: with its own dependencies where nothing below it was left out, and
      // without where something was (the plan then lists those itself).
      if (
        !Array.isArray(dependencies) ||
        !dependencies.every((step) => isModrinthId(step?.projectId))
      ) {
        return { success: false, error: 'That list of dependencies is not valid.' }
      }

      return addAndReport(async () => {
        const res = await runPackwiz(args, { assumeYes: false, input: 'n\n' })
        if (!res.success) return res

        const dependencyErrors = []
        for (const step of dependencies) {
          const depArgs = ['modrinth', 'add', `--project-id=${step.projectId}`]
          const dep = step.withDependencies
            ? await runPackwiz(depArgs)
            : await runPackwiz(depArgs, { assumeYes: false, input: 'n\n' })
          if (!dep.success) dependencyErrors.push({ projectId: step.projectId, error: dep.error })
        }
        return { ...res, dependencyErrors }
      })
    }
  )

  // Set Project Path
  ipcMain.handle('set-project-path', async (event, newPath) => {
    if (!newPath || !pickedDirs.has(path.resolve(newPath))) {
      return { success: false, error: 'That folder was not selected through the folder picker.' }
    }
    if (fs.existsSync(newPath) && fs.statSync(newPath).isDirectory()) {
      projectPath = newPath
      git = newGit(projectPath)
      return { success: true, path: projectPath }
    }
    return { success: false, error: 'Invalid path' }
  })

  // Get Current Path
  ipcMain.handle('get-project-path', async () => projectPath)

  // Reveal the pack in the system file manager, for the times you need to edit
  // something the app does not cover.
  ipcMain.handle('open-project-folder', async () => {
    if (!projectPath) return noProject()
    const error = await shell.openPath(projectPath)
    return error ? { success: false, error } : { success: true }
  })

  // Narrow packwiz entry points. The renderer used to be able to pass packwiz
  // any argument list ("serve", "init --reinit", ...); now each action the UI
  // actually performs has its own handler that validates its input.
  ipcMain.handle('packwiz-remove', async (event, slug) => {
    if (!isValidSlug(slug)) return { success: false, error: 'That is not a valid file name.' }
    return runPackwiz(['remove', slug])
  })

  ipcMain.handle('packwiz-add-url', async (event, url) => {
    const source = contentSourceOf(url)
    if (!source) {
      return { success: false, error: 'Only Modrinth and CurseForge links can be added.' }
    }
    // Same diff as packwiz-add-modrinth, so URL adds can report dependencies too.
    const args = [source, 'add', url.trim()]
    const folder = curseforgeFolderFor(url)
    if (folder) args.push(`--meta-folder=${folder}`)
    return addAndReport(args)
  })

  ipcMain.handle('packwiz-set-pinned', async (event, { slug, pinned } = {}) => {
    if (!isValidSlug(slug)) return { success: false, error: 'That is not a valid file name.' }
    return runPackwiz([pinned ? 'pin' : 'unpin', slug])
  })

  /**
   * The .pw.toml for a file name. Given a folder, only that folder is looked
   * in: a mod and a resource pack can share a name, and the first match would
   * then be the wrong file. Without one, the first content folder with it wins.
   */
  const modFilePath = (slug, folder) => {
    const folders = CONTENT_FOLDERS.map((c) => c.folder).filter((f) => !folder || f === folder)
    return (
      folders
        .map((f) => path.join(projectPath, f, `${slug}.pw.toml`))
        .find((candidate) => fs.existsSync(candidate)) || null
    )
  }

  // packwiz has no command for the [option] table or for changing which side a
  // file installs on, so the file is edited here and packwiz refresh then
  // records its new hash in index.toml. Both are written in one pass, so a
  // dialog that changes them together costs a single refresh.
  ipcMain.handle('packwiz-set-file-settings', async (event, opts = {}) => {
    const { slug, folder, side, optional, default: enabledByDefault, description } = opts
    if (!projectPath) return noProject()
    if (!isValidSlug(slug)) return { success: false, error: 'That is not a valid file name.' }
    if (side !== undefined && !SIDES.includes(side)) {
      return { success: false, error: `"${side}" is not a side packwiz understands.` }
    }

    const file = modFilePath(slug, folder)
    if (!file) return { success: false, error: `Could not find ${slug}.pw.toml in the pack.` }

    let original
    let updated
    try {
      original = fs.readFileSync(file, 'utf8')
      updated = setModOption(original, {
        optional: optional === true,
        default: enabledByDefault === true,
        description
      })
      if (side !== undefined) updated = setModSide(updated, side)
    } catch (err) {
      return { success: false, error: err.message }
    }
    if (updated === original) return { success: true, stdout: '', stderr: '', error: '' }

    try {
      fs.writeFileSync(file, updated)
    } catch (err) {
      return { success: false, error: err.message }
    }

    const res = await runPackwiz(['refresh'])
    if (!res.success) {
      // Put the file back so it still matches the hash index.toml holds for it.
      try {
        fs.writeFileSync(file, original)
      } catch {
        /* the refresh error below is the one worth reporting */
      }
    }
    return res
  })

  // PackWiz Init - every value is passed as a flag so packwiz never prompts.
  ipcMain.handle('packwiz-init', async (event, options = {}) => {
    if (!projectPath) return noProject()

    const { name, author, version, mcVersion, modloader, loaderVersion } = options
    const text = (value) => (typeof value === 'string' ? value.trim() : '')

    if (!text(name)) return { success: false, error: 'A modpack name is required.' }
    if (!text(mcVersion)) return { success: false, error: 'A Minecraft version is required.' }

    const loader = text(modloader) || 'none'
    if (loader !== 'none' && !LOADER_KEYS.includes(loader)) {
      return { success: false, error: `Unknown mod loader "${loader}".` }
    }

    // Always --flag=value, never "--flag value", so a value that starts with a
    // dash can never be read as another flag.
    const args = ['init', `--name=${text(name)}`, `--mc-version=${text(mcVersion)}`]
    if (text(author)) args.push(`--author=${text(author)}`)
    if (text(version)) args.push(`--version=${text(version)}`)
    args.push(`--modloader=${loader}`)

    // Each loader has its own version flag; use the explicit version when the
    // user supplied one, otherwise let packwiz select the latest. Re-initialising
    // an existing pack is deliberately not offered.
    if (loader !== 'none') {
      args.push(
        text(loaderVersion) ? `--${loader}-version=${text(loaderVersion)}` : `--${loader}-latest`
      )
    }

    return runPackwiz(args, { timeout: TIMEOUT_INIT })
  })

  /** Write a side packwiz did not set, then record the new hash in the index. */
  async function applySide(slug, side, folder) {
    const file = modFilePath(slug, folder)
    if (!file) return { success: false, error: `Could not find ${slug}.pw.toml in the pack.` }
    try {
      fs.writeFileSync(file, setModSide(fs.readFileSync(file, 'utf8'), side))
    } catch (err) {
      return { success: false, error: err.message }
    }
    return runPackwiz(['refresh'])
  }

  // packwiz url add: a file from a direct download link, for anything not on
  // Modrinth or CurseForge. packwiz downloads it to hash it, so this is slow.
  ipcMain.handle('packwiz-add-external', async (event, opts = {}) => {
    if (!projectPath) return noProject()
    const { name, url, side } = opts
    // packwiz files every direct-URL add under mods/ unless told otherwise.
    const kind = kindOrMod(opts.kind)
    const folder = folderForKind(kind)

    const safeUrl = externalFileUrl(url)
    if (!safeUrl) {
      return {
        success: false,
        error:
          'That is not a direct download link. Use an http or https link to the file itself; Modrinth and CurseForge links are added by search instead.'
      }
    }
    if (!isValidDisplayName(name)) {
      return { success: false, error: 'Enter a name for this file. It cannot start with a dash.' }
    }
    const slug = metaNameFor(name)
    if (!slug) {
      return {
        success: false,
        error: 'That name has no letters or digits to build a file name from.'
      }
    }
    if (contentSlugs().includes(slug)) {
      return { success: false, error: `This pack already has a file called "${slug}.pw.toml".` }
    }

    const res = await runPackwiz(
      ['url', 'add', name.trim(), safeUrl, `--meta-name=${slug}`, `--meta-folder=${folder}`],
      { timeout: TIMEOUT_EXTERNAL }
    )
    if (!res.success) return res

    // packwiz writes side = "both" for these, so anything else is set after
    // it. Resource packs and shaders are client-only unless told otherwise.
    const wantedSide = SIDES.includes(side) ? side : kind === 'mod' ? 'both' : 'client'
    if (wantedSide !== 'both') {
      const sided = await applySide(slug, wantedSide, folder)
      if (!sided.success) return { ...sided, added: [slug] }
    }
    return { ...res, added: [slug], slug }
  })

  /**
   * Fetch a direct-URL file again, to pick up a new build at the same link.
   *
   * These files carry no update metadata, so packwiz cannot update them; adding
   * them again is the only way. That writes a fresh metadata file, so the side
   * and the [option] table are restored afterwards.
   */
  ipcMain.handle('packwiz-refetch-external', async (event, slug, folder) => {
    if (!projectPath) return noProject()
    if (!isValidSlug(slug)) return { success: false, error: 'That is not a valid file name.' }

    const file = modFilePath(slug, folder)
    if (!file) return { success: false, error: `Could not find ${slug}.pw.toml in the pack.` }

    let data
    try {
      data = TOML.parse(fs.readFileSync(file, 'utf8'))
    } catch (err) {
      return { success: false, error: err.message }
    }

    const safeUrl = externalFileUrl(data.download?.url)
    if (!safeUrl) {
      return {
        success: false,
        error: 'This file has no direct download link, so there is nothing to fetch again.'
      }
    }
    if (data.update && Object.keys(data.update).length > 0) {
      return {
        success: false,
        error: 'This file comes from Modrinth or CurseForge. Use Check Updates instead.'
      }
    }

    const name = isValidDisplayName(data.name) ? data.name.trim() : slug
    const previousHash = data.download?.hash || ''
    const side = SIDES.includes(data.side) ? data.side : 'both'
    const option = readModOption(data)

    // Re-add into the folder the file is in now. packwiz would otherwise put it
    // under mods/, leaving a resource pack or shader duplicated in two places.
    const currentFolder = path.basename(path.dirname(file))
    const res = await runPackwiz(
      ['url', 'add', name, safeUrl, `--meta-name=${slug}`, `--meta-folder=${currentFolder}`],
      { timeout: TIMEOUT_EXTERNAL }
    )
    if (!res.success) return res

    try {
      let text = fs.readFileSync(file, 'utf8')
      if (side !== 'both') text = setModSide(text, side)
      if (option) text = setModOption(text, option)
      fs.writeFileSync(file, text)
    } catch (err) {
      return {
        success: false,
        error: `The file was fetched again, but its settings could not be restored: ${err.message}`
      }
    }

    const refreshed = await runPackwiz(['refresh'])
    if (!refreshed.success) return refreshed

    let changed = true
    try {
      changed = TOML.parse(fs.readFileSync(file, 'utf8')).download?.hash !== previousHash
    } catch {
      /* the fetch worked; an unreadable file is reported by the next refresh */
    }
    return { ...refreshed, changed }
  })

  // Update one file. packwiz update --all cannot be limited to a folder, so a
  // content tab's Update All calls this once per file. `changed` says whether
  // packwiz actually moved the file to a new version.
  ipcMain.handle('packwiz-update-one', async (event, slug, folder) => {
    if (!projectPath) return noProject()
    if (!isValidSlug(slug)) return { success: false, error: 'That is not a valid file name.' }

    const file = modFilePath(slug, folder)
    const readFile = () => {
      try {
        return file ? fs.readFileSync(file, 'utf8') : null
      } catch {
        return null
      }
    }

    const before = readFile()
    const res = await runPackwiz(['update', slug], { timeout: TIMEOUT_UPDATE })
    return { ...res, changed: readFile() !== before }
  })

  /**
   * Compare every Modrinth-sourced file against the newest version that fits
   * the pack. Pinned files are skipped, because a pin means "do not update".
   *
   * Modrinth has no bulk "latest version per project" endpoint, so this is one
   * request per project, run a few at a time to stay well inside the rate limit.
   */
  ipcMain.handle('check-updates', async (event, { kind: onlyKind } = {}) => {
    if (!projectPath) return { ok: false, error: 'No modpack folder is selected.' }

    const { mcVersion, loader } = packContext()
    const candidates = []

    // Each content tab checks only its own kind; without one, everything.
    const folders = isContentKind(onlyKind)
      ? CONTENT_FOLDERS.filter((c) => c.kind === onlyKind)
      : CONTENT_FOLDERS
    for (const { folder, kind } of folders) {
      const dir = path.join(projectPath, folder)
      if (!fs.existsSync(dir)) continue
      for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.pw.toml'))) {
        try {
          const data = TOML.parse(fs.readFileSync(path.join(dir, file), 'utf8'))
          const projectId = data.update?.modrinth?.['mod-id']
          if (!projectId || data.pin) continue
          candidates.push({
            slug: file.replace(/\.pw\.toml$/, ''),
            // Resource packs and shaders are versioned against Minecraft or a
            // shader loader, not the pack's mod loader.
            kind,
            projectId,
            versionId: data.update.modrinth.version || null
          })
        } catch {
          /* unparseable metadata cannot be checked */
        }
      }
    }

    const results = []
    let failed = 0
    const CONCURRENCY = 5

    for (let i = 0; i < candidates.length; i += CONCURRENCY) {
      const batch = candidates.slice(i, i + CONCURRENCY)
      const settled = await Promise.all(
        batch.map(async (c) => {
          const res = await modrinth.versions(c.projectId, { mcVersion, loader, kind: c.kind })
          if (!res.ok || res.data.length === 0) return null
          const latest = res.data[0]
          return {
            slug: c.slug,
            outdated: !!c.versionId && latest.id !== c.versionId,
            latestVersion: latest.versionNumber,
            latestFile: latest.filename
          }
        })
      )
      for (const r of settled) {
        if (r) results.push(r)
        else failed++
      }
    }

    return { ok: true, results, checked: candidates.length, failed }
  })

  // PackWiz location
  ipcMain.handle('get-packwiz-path', async () => ({
    resolved: resolvePackwiz(),
    override: packwizOverride
  }))

  ipcMain.handle('set-packwiz-path', async (event, newPath) => {
    if (!newPath) {
      packwizOverride = null
      return { success: true, resolved: resolvePackwiz() }
    }
    // Only a file picked in the dialog can become the executable the app runs.
    if (!pickedFiles.has(path.resolve(newPath))) {
      return { success: false, error: 'That file was not selected through the file picker.' }
    }
    if (!fs.existsSync(newPath)) return { success: false, error: 'That file does not exist.' }
    packwizOverride = newPath
    return { success: true, resolved: resolvePackwiz() }
  })

  // Verify packwiz actually runs. Note packwiz has no --version flag; --help is
  // the cheapest command that exits 0 without needing a pack.
  ipcMain.handle('check-packwiz', async () => {
    const exe = resolvePackwiz()
    return new Promise((resolve) => {
      execFile(exe, ['--help'], { timeout: 15_000, windowsHide: true }, (error) => {
        resolve({ available: !error, path: exe, error: error?.message || '' })
      })
    })
  })

  // Git Status. With { fetch: false } it answers from local state immediately;
  // the renderer then asks again with a fetch in the background, so a slow or
  // unreachable remote never blocks the GitHub tab.
  ipcMain.handle('git-status', async (event, { fetch: shouldFetch = true } = {}) => {
    if (!git) return { isRepo: false }
    try {
      const isRepo = await git.checkIsRepo()
      if (!isRepo) return { isRepo: false }

      // ahead/behind are computed against the remote-tracking ref, which stays
      // stale until we fetch. Failing to fetch (offline, no auth, no remote)
      // must not break the rest of the status.
      const token = await loadToken()
      let fetchError = null
      if (shouldFetch) {
        try {
          await git.raw([...authArgs(token), 'fetch', '--prune'])
        } catch (err) {
          fetchError = redact(err.message, token)
        }
      }

      const status = await git.status()
      const name = await git.getConfig('user.name')
      const email = await git.getConfig('user.email')
      const remotes = await git.getRemotes(true)

      return {
        isRepo: true,
        status: JSON.parse(JSON.stringify(status)),
        config: { name: name.value, email: email.value },
        remotes: JSON.parse(JSON.stringify(remotes)).map((r) => ({
          ...r,
          refs: {
            fetch: cleanUrl(r.refs?.fetch),
            push: cleanUrl(r.refs?.push)
          }
        })),
        hasToken: await hasToken(),
        fetched: shouldFetch,
        fetchError
      }
    } catch (err) {
      return { isRepo: false, error: err.message }
    }
  })

  // Git Set Config
  ipcMain.handle('git-set-config', async (event, { name, email } = {}) => {
    if (!git) return noProject()
    const cleanName = typeof name === 'string' ? name.trim() : ''
    const cleanEmail = typeof email === 'string' ? email.trim() : ''
    if (!cleanName) return { success: false, error: 'Enter your name.' }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { success: false, error: 'Enter a valid email address, like you@example.com.' }
    }
    try {
      // Always this repository only. A global option used to exist; the UI never
      // used it, and it would silently change the user's Git setup everywhere.
      await git.addConfig('user.name', cleanName)
      await git.addConfig('user.email', cleanEmail)
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  })

  // Git Init
  ipcMain.handle('git-init', async () => {
    if (!git) return noProject()
    try {
      await git.init(['-b', 'main'])

      // Auto-generate standard .gitignore if it doesn't exist
      const gitignorePath = path.join(projectPath, '.gitignore')
      if (!fs.existsSync(gitignorePath)) {
        const defaultIgnore =
          [
            '# Binaries and archives',
            '*.exe',
            '*.jar',
            '*.zip',
            '',
            '# Secrets - never publish these',
            '.env',
            '.env.*',
            '*.pem',
            '*.key',
            '*.p12',
            '*.pfx',
            '',
            '# Editor and OS files',
            '.DS_Store',
            'Thumbs.db',
            '.idea/',
            '.vscode/',
            'node_modules/',
            'dist/'
          ].join('\n') + '\n'
        fs.writeFileSync(gitignorePath, defaultIgnore, 'utf8')
      }

      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  })

  // Git Remote Add (No Token)
  ipcMain.handle('git-remote-add', async (event, url) => {
    if (!git) return noProject()
    // The in-app sign-in sends an HTTPS token header, which SSH remotes ignore.
    if (!isHttpsGithubRepoUrl(url)) {
      return {
        success: false,
        error:
          'Enter an https://github.com/owner/repository URL. SSH remotes are not supported by the in-app sign-in.'
      }
    }
    try {
      // Remove existing origin if it exists to avoid errors when changing URL
      try {
        await git.removeRemote('origin')
      } catch {
        /* no existing origin */
      }
      // Never persist credentials in .git/config; they are supplied per call.
      await git.addRemote('origin', cleanUrl(url.trim()))
      // The local branch is deliberately not renamed. Repositories this app
      // creates already start on main, and renaming an existing "master" would
      // push a second default branch to GitHub.

      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  })

  // Store the PAT encrypted with the OS keychain. The remote URL is left
  // clean; credentials are attached per-operation instead of persisted.
  ipcMain.handle('git-save-token', async (event, token) => {
    const res = await saveToken(typeof token === 'string' ? token.trim() : token)
    if (!res.success) return res

    // If an older version of this app baked a token into origin, strip it now.
    if (git) {
      try {
        const remotes = await git.getRemotes(true)
        const origin = remotes.find((r) => r.name === 'origin')
        const current = origin?.refs?.push || origin?.refs?.fetch
        if (current && current !== cleanUrl(current)) {
          await git.remote(['set-url', 'origin', cleanUrl(current)])
        }
      } catch {
        /* leave the remote alone if it cannot be rewritten */
      }
    }
    return { success: true }
  })

  ipcMain.handle('git-clear-token', async () => clearToken())

  // Git Push
  ipcMain.handle('git-push', async (event, commitMessage) => {
    if (!git) return noProject()
    const token = await loadToken()
    try {
      await git.add('.')

      // Committing with nothing staged makes git exit 1, which previously
      // surfaced as a push failure and blocked pushing already-made commits.
      const staged = await git.status()
      const hasChanges =
        staged.staged.length > 0 ||
        staged.created.length > 0 ||
        staged.deleted.length > 0 ||
        staged.renamed.length > 0

      if (hasChanges) {
        await git.commit(commitMessage || 'Update modpack')
      }

      // Nothing new to commit and nothing unpushed: there is no work to do.
      if (!hasChanges && staged.tracking && staged.ahead === 0) {
        return { success: true, noop: true }
      }

      const currentBranch = staged.current || 'main'
      // -c http.extraHeader keeps the token out of .git/config while still
      // pushing to the normal origin remote, so upstream tracking still works.
      await git.raw([...authArgs(token), 'push', '-u', 'origin', currentBranch])

      return { success: true, committed: hasChanges }
    } catch (err) {
      const safe = redact(err.message, token)
      const msg = safe.toLowerCase()

      if (gitOps.isSshAuthFailure(safe)) {
        return { success: false, error: gitOps.SSH_REMOTE_MESSAGE, isSshError: true }
      }

      if (
        msg.includes('auth') ||
        msg.includes('403') ||
        msg.includes('401') ||
        msg.includes('credential') ||
        msg.includes('could not read username') ||
        msg.includes('support for password authentication was removed')
      ) {
        return { success: false, error: safe, isAuthError: true }
      }

      if (
        msg.includes('[rejected]') ||
        msg.includes('fetch first') ||
        msg.includes('updates were rejected')
      ) {
        return { success: false, error: safe, isPullRequired: true }
      }

      return { success: false, error: safe }
    }
  })

  // Clone a repository and make it the active project. This is how a pack gets
  // onto a second machine without touching a terminal.
  ipcMain.handle('git-clone', async (event, { url, parentDir, branch } = {}) => {
    if (!parentDir || !pickedDirs.has(path.resolve(parentDir))) {
      return { success: false, error: 'Choose where to clone with the folder picker.' }
    }
    const token = await loadToken()
    const res = await gitOps.cloneRepo({ url, parentDir, branch, token })
    if (!res.success) return res

    // Adopt the clone as the active project.
    projectPath = res.path
    git = newGit(projectPath)

    return res
  })

  ipcMain.handle('git-branches', async () => {
    if (!git) return { success: false, error: 'No modpack folder is selected.' }
    try {
      const isRepo = await git.checkIsRepo()
      if (!isRepo) return { success: false, error: 'This folder is not a Git repository.' }
      const branches = await gitOps.listBranches(git)
      return { success: true, ...branches, uncommitted: await gitOps.uncommittedCount(git) }
    } catch (err) {
      return { success: false, error: redact(err.message, await loadToken()) }
    }
  })

  ipcMain.handle('git-switch-branch', async (event, { name, create } = {}) => {
    if (!git) return noProject()
    return gitOps.switchBranch(git, name, { create })
  })

  ipcMain.handle('git-delete-branch', async (event, { name, force, alsoRemote } = {}) => {
    if (!git) return noProject()

    const local = await gitOps.deleteBranch(git, name, { force })
    if (!local.success) return local

    if (!alsoRemote) return { success: true, deletedRemote: false }

    const remote = await gitOps.deleteRemoteBranch(git, name, await loadToken())
    return remote.success
      ? { success: true, deletedRemote: true }
      : {
          success: true,
          deletedRemote: false,
          remoteError: remote.error,
          isAuthError: remote.isAuthError
        }
  })

  ipcMain.handle('git-merge-branch', async (event, { from, into, push } = {}) => {
    if (!git) return noProject()
    return gitOps.mergeBranch(git, { from, into, token: await loadToken(), push })
  })

  // Which GitHub repository "origin" points at, so the UI can offer pull requests.
  async function originRepo() {
    if (!git) return null
    try {
      const remotes = await git.getRemotes(true)
      const origin = remotes.find((r) => r.name === 'origin')
      return github.parseRepo(origin?.refs?.push || origin?.refs?.fetch)
    } catch {
      return null
    }
  }

  ipcMain.handle('github-repo-info', async () => ({
    repo: await originRepo(),
    hasToken: await hasToken()
  }))

  /**
   * Everything the share card needs: the GitHub repository, where the pack
   * sits in it, which branches GitHub has, which one players should use, and
   * whether there is work players would not get yet.
   */
  async function shareContext() {
    if (!git) return { ok: false, reason: 'no-project' }
    if (!(await git.checkIsRepo())) return { ok: false, reason: 'no-repo' }
    const repo = await originRepo()
    if (!repo) return { ok: false, reason: 'no-github' }

    const [branches, prefix, remoteDefault, status] = await Promise.all([
      gitOps.listBranches(git),
      gitOps.repoPrefix(git),
      gitOps.remoteDefaultBranch(git),
      git.status()
    ])
    return {
      ok: true,
      owner: repo.owner,
      repo: repo.repo,
      prefix,
      current: branches.current,
      pushed: branches.remote,
      defaultBranch: defaultBranchOf({
        remoteDefault,
        pushed: branches.remote,
        current: branches.current
      }),
      uncommitted: status.files.length,
      ahead: status.ahead || 0
    }
  }

  ipcMain.handle('share-info', async () => {
    try {
      return await shareContext()
    } catch (err) {
      return { ok: false, reason: 'error', error: redact(err.message, await loadToken()) }
    }
  })

  const SHARE_CHECK_TIMEOUT = 10_000
  const packSummary = (data) => ({
    name: data?.name || null,
    version: data?.version || null,
    indexHash: data?.index?.hash || null
  })

  /**
   * Fetch the pack's link the way packwiz-installer would, and compare what
   * GitHub serves with the pack on disk. The URL is built here from the
   * repository and a branch GitHub has - never taken from the renderer - so
   * this can only ever fetch this pack's own pack.toml.
   */
  ipcMain.handle('share-check-link', async (event, branch) => {
    let ctx
    try {
      ctx = await shareContext()
    } catch (err) {
      return { ok: false, reason: 'error', error: redact(err.message, await loadToken()) }
    }
    if (!ctx.ok) return ctx
    if (typeof branch !== 'string' || !ctx.pushed.includes(branch)) {
      return { ok: true, result: 'not-pushed' }
    }

    const url = packTomlUrl({ owner: ctx.owner, repo: ctx.repo, branch, prefix: ctx.prefix })
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), SHARE_CHECK_TIMEOUT)
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': getUserAgent() },
        signal: controller.signal
      })
      if (!res.ok) return { ok: true, result: 'unreachable', status: res.status, url }

      let remote
      try {
        remote = packSummary(TOML.parse(await res.text()))
      } catch {
        return { ok: true, result: 'not-a-pack', url }
      }

      let local = null
      try {
        local = packSummary(
          TOML.parse(fs.readFileSync(path.join(projectPath, 'pack.toml'), 'utf8'))
        )
      } catch {
        /* compared only when it can be read */
      }

      // Only the checked-out branch matches the files on disk, so only it can
      // be compared. pack.toml records the index's hash, which changes with
      // every file in the pack; name and version cover pack.toml itself.
      const isCurrentBranch = branch === ctx.current
      const upToDate =
        !!local &&
        local.indexHash === remote.indexHash &&
        local.version === remote.version &&
        local.name === remote.name
      return { ok: true, result: 'reachable', url, remote, isCurrentBranch, upToDate }
    } catch (err) {
      return {
        ok: false,
        reason: 'network',
        error: err.name === 'AbortError' ? 'GitHub did not answer in time.' : err.message
      }
    } finally {
      clearTimeout(timer)
    }
  })

  ipcMain.handle('github-create-pr', async (event, { from, into, title, body } = {}) => {
    if (!git) return { ok: false, error: 'No modpack folder is selected.' }

    const repo = await originRepo()
    if (!repo) {
      return { ok: false, error: 'This project is not connected to a GitHub repository.' }
    }
    if (!from || !into)
      return { ok: false, error: 'Pick the branch to merge and the branch to merge into.' }
    if (from === into) return { ok: false, error: 'Pick two different branches.' }

    const token = await loadToken()
    if (!token) {
      return {
        ok: false,
        needsToken: true,
        error:
          'Opening a pull request needs a GitHub token with "Pull requests: Read and write" access.'
      }
    }

    return github.createPullRequest({
      owner: repo.owner,
      repo: repo.repo,
      head: from,
      base: into,
      title: title || `Merge ${from} into ${into}`,
      body,
      token
    })
  })

  // Git Pull - rolled back rather than left mid-rebase if it conflicts.
  ipcMain.handle('git-pull', async () => {
    if (!git) return noProject()
    return gitOps.pullBranch(git, { token: await loadToken() })
  })

  // List Mods
  ipcMain.handle('list-mods', async () => {
    if (!projectPath) return { mods: [], error: null }
    try {
      const mods = []

      for (const { folder, kind } of CONTENT_FOLDERS) {
        const dir = path.join(projectPath, folder)
        if (!fs.existsSync(dir)) continue

        for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.pw.toml'))) {
          // packwiz identifies files by the .pw.toml basename, not the full
          // filename: "packwiz remove sodium.pw.toml" fails, "sodium" works.
          const slug = file.replace(/\.pw\.toml$/, '')

          try {
            const data = TOML.parse(fs.readFileSync(path.join(dir, file), 'utf8'))

            let source = 'unknown'
            if (data.update?.modrinth) source = 'modrinth'
            else if (data.update?.curseforge) source = 'curseforge'
            else if (data.download?.url) source = 'url'

            mods.push({
              filename: file,
              slug,
              kind,
              folder,
              name: data.name || slug,
              // A .pw.toml has no readable version: [update.modrinth] version
              // is an opaque project version id. The jar filename is the only
              // human-readable version information available.
              jarFile: data.filename || null,
              downloadUrl: data.download?.url || null,
              projectId: data.update?.modrinth?.['mod-id'] || null,
              versionId: data.update?.modrinth?.version || null,
              side: data.side,
              pinned: !!data.pin,
              option: readModOption(data),
              source
            })
          } catch {
            mods.push({
              filename: file,
              slug,
              kind,
              folder,
              name: slug,
              jarFile: null,
              downloadUrl: null,
              projectId: null,
              versionId: null,
              side: null,
              pinned: false,
              option: null,
              source: 'unknown',
              error: 'Invalid TOML'
            })
          }
        }
      }

      mods.sort((a, b) => a.name.localeCompare(b.name))
      return { mods, error: null }
    } catch (err) {
      return { mods: [], error: err.message }
    }
  })

  // Select Path. Electron opens the dialog in Downloads every time, so it
  // starts in the last folder picked, or else beside the open pack.
  let lastPickedDir = null
  ipcMain.handle('select-path', async (event, properties = ['openDirectory']) => {
    const defaultPath = lastPickedDir || (projectPath && path.dirname(projectPath)) || undefined
    const result = await dialog.showOpenDialog(currentWindow(), { properties, defaultPath })
    const picked = result.filePaths[0]
    // Its parent, so the next dialog shows it among its neighbours.
    if (picked) lastPickedDir = path.dirname(picked)
    if (picked && properties.includes('openFile')) pickedFiles.add(path.resolve(picked))
    if (picked && properties.includes('openDirectory')) pickedDirs.add(path.resolve(picked))
    return picked
  })

  // Read pack.toml. Distinguishes "no pack here" from "pack is broken" so the
  // renderer never offers to initialise over a pack that merely failed to parse.
  ipcMain.handle('read-config', async () => {
    if (!projectPath) return { exists: false, config: null, error: null }
    try {
      const packPath = path.join(projectPath, 'pack.toml')
      if (!fs.existsSync(packPath)) return { exists: false, config: null, error: null }
      const content = fs.readFileSync(packPath, 'utf8')
      return { exists: true, config: TOML.parse(content), error: null }
    } catch (err) {
      return { exists: true, config: null, error: err.message }
    }
  })

  // Update Config
  ipcMain.handle('update-config', async (event, newValues) => {
    if (!projectPath) return noProject()
    try {
      const packPath = path.join(projectPath, 'pack.toml')
      if (!fs.existsSync(packPath)) return { success: false, error: 'pack.toml not found' }
      const content = fs.readFileSync(packPath, 'utf8')
      const data = TOML.parse(content)

      if (newValues.name !== undefined) {
        if (!newValues.name.trim())
          return { success: false, error: 'Modpack name cannot be empty.' }
        data.name = newValues.name.trim()
      }
      if (newValues.version !== undefined) data.version = newValues.version
      if (newValues.author !== undefined) data.author = newValues.author

      fs.writeFileSync(packPath, TOML.stringify(data), 'utf8')
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  })

  // Read Arbitrary File (for imports)
  ipcMain.handle('read-file', async (event, targetPath) => {
    try {
      if (!targetPath || !pickedFiles.has(path.resolve(targetPath))) {
        return { content: null, error: 'That file was not selected through the file picker.' }
      }
      if (!fs.existsSync(targetPath)) return { content: null, error: 'File not found.' }
      return { content: fs.readFileSync(targetPath, 'utf8'), error: null }
    } catch (err) {
      return { content: null, error: err.message }
    }
  })
}
