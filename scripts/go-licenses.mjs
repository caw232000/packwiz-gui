import fs from 'fs'
import path from 'path'

/**
 * Collect the licenses of the Go modules compiled into a binary.
 *
 * packwiz is a statically linked Go program, so redistributing packwiz.exe also
 * redistributes every module it was built from, and their licenses have to
 * travel with it. `go version -m <binary>` lists exactly those modules.
 */

/** Modules from `go version -m` output, honouring replace directives. */
export function parseGoVersionM(output) {
  const modules = []
  for (const line of String(output).split(/\r?\n/)) {
    const [kind, modPath, version] = line.trim().split(/\s+/)
    if ((kind === 'mod' || kind === 'dep') && modPath && version) {
      modules.push({ path: modPath, version, main: kind === 'mod' })
    } else if (kind === '=>' && modPath && version && modules.length > 0) {
      // A replace directive: the module actually compiled in is the replacement.
      const replaced = modules[modules.length - 1]
      modules[modules.length - 1] = { ...replaced, path: modPath, version }
    }
  }
  return modules
}

/** The module cache stores uppercase letters as "!" followed by lowercase. */
export function escapeModulePath(value) {
  return String(value).replace(/[A-Z]/g, (c) => `!${c.toLowerCase()}`)
}

const LICENSE_FILE = /^(licen[cs]e|copying|notice)([.-].*)?$/i

/** License and notice files for one module, read from the module cache. */
export function findModuleLicenses(modCache, mod) {
  if (!modCache) return []
  const dir = path.join(modCache, `${escapeModulePath(mod.path)}@${escapeModulePath(mod.version)}`)
  if (!fs.existsSync(dir)) return []

  return fs
    .readdirSync(dir)
    .filter((f) => LICENSE_FILE.test(f) && fs.statSync(path.join(dir, f)).isFile())
    .sort()
    .map((file) => ({ file, text: fs.readFileSync(path.join(dir, file), 'utf8').trim() }))
}

/** The packwiz-licenses.txt document. `lookup(mod)` returns its license files. */
export function renderGoLicenses(modules, lookup) {
  const rule = '='.repeat(78)
  const ordered = [...modules].sort((a, b) =>
    a.main === b.main ? a.path.localeCompare(b.path) : a.main ? -1 : 1
  )

  const sections = ordered.map((mod) => {
    const files = lookup(mod)
    const body = files.length
      ? files.map((f) => (files.length > 1 ? `--- ${f.file} ---\n${f.text}` : f.text)).join('\n\n')
      : `No license file was found for this module. See https://pkg.go.dev/${mod.path}@${mod.version}?tab=licenses`
    return [
      rule,
      `${mod.path} ${mod.version}${mod.main ? '  (packwiz itself)' : ''}`,
      '',
      body
    ].join('\n')
  })

  return [
    'The packwiz executable bundled with PackWiz GUI is compiled from the Go modules below.',
    'Their license texts follow.',
    '',
    ...sections,
    ''
  ].join('\n')
}
