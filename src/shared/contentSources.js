/**
 * Validation for what the renderer may ask packwiz to add or change.
 *
 * packwiz is spawned without a shell, so these checks are not about command
 * injection. They exist so that the renderer can only request the handful of
 * operations the UI actually offers, with well-formed arguments.
 */
import { safeExternalUrl } from './links'

const HOSTS = {
  'modrinth.com': 'modrinth',
  'www.modrinth.com': 'modrinth',
  'curseforge.com': 'curseforge',
  'www.curseforge.com': 'curseforge',
  'legacy.curseforge.com': 'curseforge'
}

/** "modrinth" or "curseforge" for a link to either site, otherwise null. */
export function contentSourceOf(url) {
  if (typeof url !== 'string' || !url.trim()) return null

  let parsed
  try {
    parsed = new URL(url.trim())
  } catch {
    return null
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
  return HOSTS[parsed.hostname.toLowerCase()] || null
}

/**
 * A packwiz file name (the .pw.toml basename). It must start with a letter or
 * digit, so it can never be mistaken for a command-line flag.
 */
export function isValidSlug(slug) {
  return (
    typeof slug === 'string' && slug.length <= 128 && /^[A-Za-z0-9][A-Za-z0-9._+-]*$/.test(slug)
  )
}

/**
 * The kinds of content the app manages, and the folder packwiz keeps each in.
 * Datapacks are left out: packwiz refuses them until pack.toml sets a
 * datapack-folder option.
 */
export const CONTENT_KINDS = {
  mod: 'mods',
  resourcepack: 'resourcepacks',
  shaderpack: 'shaderpacks'
}

export const isContentKind = (kind) =>
  typeof kind === 'string' && Object.hasOwn(CONTENT_KINDS, kind)

export const folderForKind = (kind) => (isContentKind(kind) ? CONTENT_KINDS[kind] : null)

/**
 * The folder a CurseForge link has to be added to when packwiz would pick the
 * wrong one, or null when packwiz gets it right. packwiz's CurseForge folder
 * map has no entry for shaders, so without this they land in the pack root,
 * where neither this app nor Minecraft looks for them.
 */
export function curseforgeFolderFor(url) {
  if (contentSourceOf(url) !== 'curseforge') return null
  const [game, section] = new URL(url.trim()).pathname.split('/').filter(Boolean)
  return game === 'minecraft' && section === 'shaders' ? CONTENT_KINDS.shaderpack : null
}

/** The longest description the app writes into a file's [option] table. */
export const OPTION_DESCRIPTION_MAX = 500

// Sites with their own packwiz command, which records update metadata. packwiz
// refuses these for direct-URL adds too, unless it is given --force.
const SUPPORTED_SITES = /(^|\.)(modrinth\.com|curseforge\.com|forgecdn\.net)$/

/**
 * A direct download link for a file packwiz has no dedicated support for: the
 * normalised URL, or null when it is not a plain web link, or belongs to a site
 * that should be added through its own command instead.
 */
export function externalFileUrl(url) {
  const safe = safeExternalUrl(url)
  if (!safe) return null
  return SUPPORTED_SITES.test(new URL(safe).hostname.toLowerCase()) ? null : safe
}

/** The longest display name the app accepts for a file added by URL. */
export const DISPLAY_NAME_MAX = 100

/**
 * A display name for a file added by URL. packwiz takes it as a positional
 * argument and every command the app runs ends with -y, so there is no way to
 * separate a name that starts with a dash from the flags: it is refused here.
 */
export function isValidDisplayName(name) {
  if (typeof name !== 'string') return false
  const trimmed = name.trim()
  if (!trimmed || trimmed.length > DISPLAY_NAME_MAX || trimmed.startsWith('-')) return false
  return !Array.from(trimmed).some((ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127)
}

/**
 * The .pw.toml basename packwiz itself would generate for a display name, or
 * null when nothing usable is left of it. Mirrors packwiz's SlugifyName, so a
 * file added here is named the way packwiz would have named it.
 */
export function metaNameFor(name) {
  if (typeof name !== 'string') return null
  const slug = name
    .toLowerCase()
    .replace(/\(.*\)/g, '')
    .replace(/ - .+/g, '')
    .replace(/[^a-z\d]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return isValidSlug(slug) ? slug : null
}
