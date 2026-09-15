/**
 * Repository URL helpers used by both the main process and the renderer, so
 * the two sides can never disagree about what a URL means.
 */

/** "https://github.com/me/my-pack.git" -> "my-pack" */
export function repoNameFromUrl(url) {
  if (!url) return null
  const cleaned = String(url)
    .trim()
    // Accept Windows-style separators too, so a pasted local path works.
    .replace(/\\/g, '/')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '')
  // SSH remotes (git@host:owner/repo) have no slash before the owner.
  const last = cleaned.split(/[/:]/).pop()
  if (!last || !/^[A-Za-z0-9._-]+$/.test(last) || last === '.' || last === '..') return null
  return last
}

/**
 * "https://github.com/owner/repo.git" -> { owner, repo }.
 * GitHub must be the host itself, not merely appear somewhere in the string.
 */
export function parseRepo(url) {
  if (!url) return null
  const cleaned = String(url)
    .trim()
    // Strip any embedded credentials before parsing.
    .replace(/^(https?:\/\/)[^@/\s]+@/i, '$1')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '')

  const match = cleaned.match(
    /^(?:https?:\/\/(?:www\.)?github\.com\/|ssh:\/\/git@github\.com\/|git@github\.com:)([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)$/i
  )
  if (!match) return null
  return { owner: match[1], repo: match[2] }
}

/**
 * An https://github.com/owner/repo URL. The app authenticates remotes with an
 * HTTPS token header, which SSH remotes never see.
 */
export function isHttpsGithubRepoUrl(url) {
  if (!url) return false
  let parsed
  try {
    parsed = new URL(String(url).trim())
  } catch {
    return false
  }
  if (parsed.protocol !== 'https:') return false
  if (!['github.com', 'www.github.com'].includes(parsed.hostname.toLowerCase())) return false
  if (parsed.search || parsed.hash) return false
  return parseRepo(parsed.href) !== null
}
