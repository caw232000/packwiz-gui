/**
 * The User-Agent sent to Modrinth and GitHub.
 *
 * Modrinth's API terms ask every client to identify itself uniquely, with a way
 * to reach the developer, and generic agents can be blocked. The real value is
 * set once at startup from the app version and the repository URL in
 * package.json; the default here only applies outside Electron, such as in the
 * test suite.
 */

let current = 'packwiz-gui (development build)'

export function setUserAgent(value) {
  if (value) current = value
}

export function getUserAgent() {
  return current
}

/** "https://github.com/owner/repo" + "1.2.0" -> "owner/repo/1.2.0 (+https://...)" */
export function buildUserAgent({ version, homepage }) {
  const match = /github\.com\/([^/]+)\/([^/#?]+)/i.exec(homepage || '')
  const id = match ? `${match[1]}/${match[2].replace(/\.git$/i, '')}` : 'packwiz-gui'
  return `${id}/${version}${homepage ? ` (+${homepage})` : ''}`
}
