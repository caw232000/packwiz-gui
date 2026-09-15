import fs from 'fs'
import path from 'path'

/**
 * Emit THIRD_PARTY_LICENSES.txt with the license of every third-party
 * JavaScript package the app ships.
 *
 * The renderer bundle is minified with legal comments stripped, so without this
 * the MIT/ISC notices of React, lucide and friends were distributed nowhere.
 * The list comes from the real module graph rather than a hand-kept list, plus
 * the production dependencies electron-builder copies into the app for the
 * main process.
 */

const LICENSE_FILE = /^(licen[cs]e|copying)(\.(md|txt|markdown))?$/i

const toPosix = (p) => p.split(path.sep).join('/')

/** The node_modules/<name> directory a module id belongs to, if any. */
function packageRootOf(id) {
  const clean = toPosix(id).replace(/^\0/, '').split('?')[0]
  const marker = '/node_modules/'
  const at = clean.lastIndexOf(marker)
  if (at === -1) return null

  const parts = clean.slice(at + marker.length).split('/')
  const name = parts[0].startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0]
  return path.join(clean.slice(0, at), 'node_modules', name)
}

function readPackage(dir) {
  const manifest = path.join(dir, 'package.json')
  if (!fs.existsSync(manifest)) return null

  const pkg = JSON.parse(fs.readFileSync(manifest, 'utf8'))
  const licenseFile = fs.readdirSync(dir).find((f) => LICENSE_FILE.test(f))
  const license = typeof pkg.license === 'string' ? pkg.license : pkg.license?.type || 'UNKNOWN'
  const repository = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url

  return {
    name: pkg.name,
    version: pkg.version,
    license,
    url: pkg.homepage || repository || '',
    text: licenseFile ? fs.readFileSync(path.join(dir, licenseFile), 'utf8').trim() : null
  }
}

/**
 * Where Node would resolve `name` from inside `fromDir`: its own node_modules,
 * then each parent's, stopping at the project root.
 */
function resolvePackageDir(name, fromDir, projectRoot) {
  let dir = fromDir
  for (;;) {
    const candidate = path.join(dir, 'node_modules', name)
    if (fs.existsSync(path.join(candidate, 'package.json'))) return candidate
    const parent = path.dirname(dir)
    if (dir === projectRoot || parent === dir) return null
    dir = parent
  }
}

export default function thirdPartyLicenses({
  manifest = 'package.json',
  fileName = 'THIRD_PARTY_LICENSES.txt'
} = {}) {
  return {
    name: 'third-party-licenses',
    apply: 'build',

    generateBundle() {
      const roots = new Set()

      // Everything bundled into this build.
      for (const id of this.getModuleIds()) {
        const dir = packageRootOf(id)
        if (dir) roots.add(dir)
      }

      // Main-process production dependencies, which electron-builder copies into
      // the app as node_modules. This walks package.json "dependencies" the way
      // Node resolves them rather than trusting lockfile flags: npm marks
      // Electron as a peer dependency of @electron-toolkit, and Electron's own
      // dependencies carry no flag at all, so the lockfile would claim the app
      // ships got, @types/node and dozens more.
      const projectRoot = path.resolve('.')
      const visited = new Set()
      const visit = (name, fromDir) => {
        const dir = resolvePackageDir(name, fromDir, projectRoot)
        if (!dir || visited.has(dir)) return
        visited.add(dir)
        roots.add(dir)
        const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'))
        for (const dep of Object.keys(pkg.dependencies || {})) visit(dep, dir)
      }
      const rootManifest = JSON.parse(fs.readFileSync(path.join(projectRoot, manifest), 'utf8'))
      for (const dep of Object.keys(rootManifest.dependencies || {})) visit(dep, projectRoot)

      const byName = new Map()
      for (const dir of roots) {
        const info = readPackage(dir)
        if (info && !byName.has(info.name)) byName.set(info.name, info)
      }

      const rule = '='.repeat(78)
      const sections = [...byName.values()]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((p) =>
          [
            rule,
            `${p.name}@${p.version}`,
            `License: ${p.license}`,
            p.url ? `Source: ${p.url}` : null,
            '',
            p.text ||
              `No license file is distributed with this package. Its package.json declares: ${p.license}`
          ]
            .filter((line) => line !== null)
            .join('\n')
        )

      const source = [
        'PackWiz GUI includes the following third-party JavaScript packages.',
        'Notices for packwiz, Electron and Chromium are in THIRD_PARTY_NOTICES.md.',
        '',
        ...sections,
        ''
      ].join('\n')

      this.emitFile({ type: 'asset', fileName, source })
    }
  }
}
