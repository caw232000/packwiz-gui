/**
 * Paths that look like secrets.
 *
 * Every push stages everything in the pack folder, and a modpack repository is
 * often public, so files like these are called out before anything is
 * published. Matching is on the file name only, to keep false positives (a mod
 * called "tokens", say) out of the way.
 */

const NAME_PATTERNS = [
  /^\.env(\..+)?$/i,
  /^\.(npmrc|netrc|git-credentials|pgpass)$/i,
  /^id_(rsa|dsa|ecdsa|ed25519)$/i,
  /^(secrets?|credentials?|tokens?)(\.[a-z0-9]+)?$/i
]

const EXTENSION_PATTERN = /\.(pem|key|p12|pfx|jks|keystore|ppk|kdbx)$/i

export function isSensitivePath(filePath) {
  const base = String(filePath ?? '')
    .split(/[\\/]/)
    .pop()
  if (!base) return false
  return EXTENSION_PATTERN.test(base) || NAME_PATTERNS.some((pattern) => pattern.test(base))
}

/** Files in a simple-git status that a push would publish and that look like secrets. */
export function findSensitiveFiles(status) {
  if (!status) return []
  const paths = [
    ...(status.not_added || []),
    ...(status.created || []),
    ...(status.modified || []),
    ...(status.renamed || []).map((r) => (typeof r === 'string' ? r : r.to))
  ]
  return [...new Set(paths)].filter(isSensitivePath)
}
