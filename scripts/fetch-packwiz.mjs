#!/usr/bin/env node
/**
 * Provide the packwiz binary that Windows builds ship with, and the licenses of
 * the Go modules compiled into it.
 *
 * packwiz publishes no GitHub releases or tags - its binaries only exist as
 * short-lived CI artifacts - so there is nothing stable to download. Instead
 * this builds a pinned commit from source with Go. Go verifies the module
 * source against its checksum database, so the commit pin is the integrity
 * guarantee.
 *
 * packwiz is statically linked, so the licenses of every Go module inside it
 * must accompany it. They are read from the binary with `go version -m` and
 * written to packwiz-licenses.txt beside it.
 *
 * Usage:
 *   node scripts/fetch-packwiz.mjs             use an existing binary, else build one
 *   node scripts/fetch-packwiz.mjs --force     rebuild even if a binary exists
 *   node scripts/fetch-packwiz.mjs --dest <p>  write somewhere other than the repo root
 *
 * PACKWIZ_TARGET selects the platform, as "goos/goarch" (default: this machine,
 * e.g. "windows/amd64" or "darwin/arm64").
 *
 * To update packwiz, set PACKWIZ_COMMIT to a newer commit from
 * https://github.com/packwiz/packwiz/commits/main
 */
import { spawnSync } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'
import { parseGoVersionM, findModuleLicenses, renderGoLicenses } from './go-licenses.mjs'

const PACKWIZ_MODULE = 'github.com/packwiz/packwiz'
const PACKWIZ_COMMIT = 'ef87d964f8cbd52b3b13ea42453ef322290e2b9e'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const force = args.includes('--force')

const GOOS = { win32: 'windows', darwin: 'darwin', linux: 'linux' }
const GOARCH = { x64: 'amd64', arm64: 'arm64' }
const hostTarget = `${GOOS[process.platform] || process.platform}/${GOARCH[process.arch] || process.arch}`
const [goos, goarch] = (process.env.PACKWIZ_TARGET || hostTarget).split('/')
const exeName = goos === 'windows' ? 'packwiz.exe' : 'packwiz'

const destFlag = args.indexOf('--dest')
const dest = destFlag !== -1 ? path.resolve(args[destFlag + 1]) : path.join(root, exeName)
const licensesFile = path.join(path.dirname(dest), 'packwiz-licenses.txt')

const log = (msg) => console.log(`[fetch-packwiz] ${msg}`)
const fail = (msg) => {
  console.error(`\n[fetch-packwiz] ${msg}\n`)
  process.exit(1)
}

function hasGo() {
  const go = spawnSync('go', ['version'], { encoding: 'utf8' })
  return !go.error && go.status === 0
}

/** Read the modules compiled into `binary` and write their licenses. */
function writeLicenses(binary) {
  const info = spawnSync('go', ['version', '-m', binary], { encoding: 'utf8' })
  if (info.status !== 0) {
    log(`Could not read module information from ${binary}; licenses were not collected.`)
    return false
  }

  const modules = parseGoVersionM(info.stdout)
  const modCache = spawnSync('go', ['env', 'GOMODCACHE'], { encoding: 'utf8' }).stdout.trim()

  // A binary built on another machine may reference modules this cache has
  // never seen; download just those so their license files can be read.
  for (const mod of modules) {
    if (findModuleLicenses(modCache, mod).length === 0) {
      spawnSync('go', ['mod', 'download', `${mod.path}@${mod.version}`], {
        cwd: os.tmpdir(),
        stdio: 'ignore'
      })
    }
  }

  const lookup = (mod) => findModuleLicenses(modCache, mod)
  fs.writeFileSync(licensesFile, renderGoLicenses(modules, lookup))

  const missing = modules.filter((mod) => lookup(mod).length === 0).length
  log(
    `Wrote ${path.basename(licensesFile)} (${modules.length} modules` +
      (missing ? `, ${missing} without a license file` : '') +
      ')'
  )
  return true
}

function writeUnavailableNotice() {
  fs.writeFileSync(
    licensesFile,
    [
      'The licenses of the Go modules compiled into packwiz.exe could not be',
      'collected, because Go was not installed when this build was made.',
      '',
      'This build must not be redistributed. Official releases are built in CI,',
      'where this file lists every module and its license.',
      ''
    ].join('\n')
  )
  console.warn(
    '[fetch-packwiz] WARNING: Go is not installed, so the licenses of the Go modules inside ' +
      'packwiz could not be collected. Do not distribute this build.'
  )
}

if (fs.existsSync(dest) && !force) {
  log(`Using existing ${path.relative(root, dest) || dest}`)
  if (hasGo()) writeLicenses(dest)
  else if (!fs.existsSync(licensesFile)) writeUnavailableNotice()
  else log(`Keeping the existing ${path.basename(licensesFile)} (Go is not installed).`)
  process.exit(0)
}

if (!hasGo()) {
  fail(
    [
      `${exeName} was not found and Go is not installed, so it cannot be built.`,
      '',
      'Either:',
      '  1. Install Go from https://go.dev/dl/ and run this again, or',
      '  2. Download a packwiz build from https://github.com/packwiz/packwiz/actions',
      '     (open the latest successful run on main) and place it at:',
      `     ${dest}`
    ].join('\n')
  )
}

// A throwaway GOPATH keeps the installed binary out of the user's own bin
// directory. The module cache is shared so repeat builds stay fast, and so the
// read-only cache files do not end up in a directory we then try to delete.
const modCache = spawnSync('go', ['env', 'GOMODCACHE'], { encoding: 'utf8' }).stdout.trim()
const gopath = fs.mkdtempSync(path.join(os.tmpdir(), 'packwiz-gopath-'))

const env = {
  ...process.env,
  GOPATH: gopath,
  GOOS: goos,
  GOARCH: goarch,
  CGO_ENABLED: '0',
  GOFLAGS: '-trimpath',
  ...(modCache ? { GOMODCACHE: modCache } : {})
}
// go refuses to install cross-compiled binaries while GOBIN is set.
delete env.GOBIN

log(`Building ${PACKWIZ_MODULE}@${PACKWIZ_COMMIT.slice(0, 12)} for ${goos}/${goarch}...`)
const build = spawnSync('go', ['install', `${PACKWIZ_MODULE}@${PACKWIZ_COMMIT}`], {
  env,
  stdio: 'inherit'
})

const cleanup = () => {
  try {
    fs.rmSync(gopath, { recursive: true, force: true })
  } catch {
    /* a leftover temp directory is harmless */
  }
}

if (build.status !== 0) {
  cleanup()
  fail('go install failed; see the output above.')
}

// Native builds land in bin/, cross-compiled ones in bin/<goos>_<goarch>/.
const built = [
  path.join(gopath, 'bin', exeName),
  path.join(gopath, 'bin', `${goos}_${goarch}`, exeName)
].find((p) => fs.existsSync(p))

if (!built) {
  cleanup()
  fail(`go install succeeded but no ${exeName} was produced under ${gopath}/bin.`)
}

fs.mkdirSync(path.dirname(dest), { recursive: true })
fs.copyFileSync(built, dest)
cleanup()
log(`Wrote ${dest}`)

// go install has just populated the module cache with everything it linked.
writeLicenses(dest)
