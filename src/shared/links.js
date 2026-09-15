/**
 * The only URLs the app will open outside itself.
 *
 * shell.openExternal hands a URL to whichever program is registered for its
 * scheme, so file:, ms-msdt: and custom protocols can launch local programs.
 * Links in this app include URLs from Modrinth and GitHub API data, which third
 * parties write, so both the main process and the renderer check them here.
 */

const ALLOWED_PROTOCOLS = new Set(['https:', 'http:'])

/** The normalised URL if it is a plain web link, otherwise null. */
export function safeExternalUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return null

  let parsed
  try {
    parsed = new URL(url.trim())
  } catch {
    return null
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) return null
  // Credentials embedded in a link are never legitimate here, and are a
  // classic way to disguise where a link really goes.
  if (parsed.username || parsed.password) return null

  return parsed.href
}
