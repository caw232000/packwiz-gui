import { getUserAgent } from './userAgent'

/**
 * Minimal GitHub REST client, used only for pull requests.
 *
 * Everything else the app does with GitHub goes through git itself. This exists
 * because opening a PR has no git equivalent.
 */

const API = 'https://api.github.com'
const TIMEOUT = 15_000

// Parsing lives in src/shared so the renderer uses exactly the same rules.
export { parseRepo } from '../shared/repo'

async function request(pathAndQuery, { token, method = 'GET', body } = {}) {
  if (!token) {
    return {
      ok: false,
      error: 'A GitHub token is required to use pull requests.',
      needsToken: true
    }
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT)

  try {
    const res = await fetch(`${API}${pathAndQuery}`, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': getUserAgent(),
        ...(body ? { 'Content-Type': 'application/json' } : {})
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal
    })

    const text = await res.text()
    let payload = null
    try {
      payload = text ? JSON.parse(text) : null
    } catch {
      /* non-JSON error body */
    }

    if (res.ok) return { ok: true, data: payload }

    // GitHub's own message is usually the most useful thing to show.
    const detail =
      payload?.errors
        ?.map((e) => e.message)
        .filter(Boolean)
        .join('; ') ||
      payload?.message ||
      `HTTP ${res.status}`

    if (res.status === 401) {
      return {
        ok: false,
        needsToken: true,
        error: 'Your GitHub token was rejected. It may have expired.'
      }
    }
    if (res.status === 403) {
      return {
        ok: false,
        needsToken: true,
        error: `GitHub refused the request. The token likely lacks "Pull requests: Read and write" access. (${detail})`
      }
    }
    if (res.status === 404) {
      return {
        ok: false,
        needsToken: true,
        error: 'Repository not found. A private repository needs a token with access to it.'
      }
    }
    return { ok: false, status: res.status, error: detail }
  } catch (err) {
    if (err.name === 'AbortError') return { ok: false, error: 'The request to GitHub timed out.' }
    return { ok: false, error: `Could not reach GitHub: ${err.message}` }
  } finally {
    clearTimeout(timer)
  }
}

/** An already-open PR for this exact head -> base pair, if there is one. */
export async function findPullRequest({ owner, repo, head, base, token }) {
  const params = new URLSearchParams({ head: `${owner}:${head}`, base, state: 'open' })
  const res = await request(`/repos/${owner}/${repo}/pulls?${params.toString()}`, { token })
  if (!res.ok) return res

  const existing = (res.data || [])[0]
  return {
    ok: true,
    data: existing
      ? { number: existing.number, url: existing.html_url, title: existing.title }
      : null
  }
}

export async function createPullRequest({ owner, repo, head, base, title, body, token }) {
  // Reopening the same PR twice is a 422; check first so the user gets the
  // existing link instead of an error.
  const existing = await findPullRequest({ owner, repo, head, base, token })
  if (existing.ok && existing.data) {
    return { ok: true, data: { ...existing.data, alreadyOpen: true } }
  }
  // A failed lookup (bad token, no access, repo not found) already says exactly
  // what is wrong. Pressing on to the POST would only replace it with a vaguer
  // second failure.
  if (!existing.ok) return existing

  const res = await request(`/repos/${owner}/${repo}/pulls`, {
    token,
    method: 'POST',
    body: { title, head, base, body: body || '' }
  })

  if (!res.ok) {
    // 422 covers both "nothing to compare" and validation problems.
    if (/no commits between/i.test(res.error || '')) {
      return { ok: false, error: `There is nothing to merge from "${head}" into "${base}".` }
    }
    return res
  }

  return {
    ok: true,
    data: { number: res.data.number, url: res.data.html_url, title: res.data.title }
  }
}
