/**
 * Pure helpers for keeping GitHub credentials out of logs, dialogs and
 * .git/config.
 *
 * They live apart from credentials.js, which needs Electron's safeStorage, so
 * that they - and git.js, which uses them - can be unit tested in plain Node.
 */

/**
 * git echoes remote URLs in its error text. If a URL ever carried credentials
 * (including packs configured by older versions of this app) they must never
 * reach the renderer or a dialog.
 */
export function redact(text, token) {
  if (!text) return text
  let out = String(text)
  if (token) out = out.split(token).join('***')
  // https://user:secret@host and https://secret@host
  out = out.replace(/(https?:\/\/)[^@/\s]+@/gi, '$1***@')
  // GitHub token formats, in case one is embedded some other way
  out = out.replace(/\bgh[pousr]_[A-Za-z0-9]{16,}/g, '***')
  out = out.replace(/\bgithub_pat_[A-Za-z0-9_]{20,}/g, '***')
  return out
}

/** Strip any embedded credentials from a remote URL. */
export function cleanUrl(url) {
  if (!url) return url
  return url.replace(/(https?:\/\/)[^@/\s]+@/i, '$1')
}

/**
 * Credentials are supplied per-operation via an HTTP header rather than being
 * written into .git/config. Returns the `-c key=value` prefix for a git call.
 */
export function authArgs(token) {
  if (!token) return []
  const basic = Buffer.from(`x-access-token:${token}`).toString('base64')
  return ['-c', `http.extraHeader=Authorization: Basic ${basic}`]
}
