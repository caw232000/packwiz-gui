/**
 * Validation for what the renderer may ask packwiz to add or change.
 *
 * packwiz is spawned without a shell, so these checks are not about command
 * injection. They exist so that the renderer can only request the handful of
 * operations the UI actually offers, with well-formed arguments.
 */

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

/** The longest description the app writes into a file's [option] table. */
export const OPTION_DESCRIPTION_MAX = 500
