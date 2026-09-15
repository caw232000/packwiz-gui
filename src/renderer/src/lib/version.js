/**
 * Bump a major.minor.patch version string.
 * Returns null when the version is not three numeric parts, so the caller can
 * refuse rather than invent a number.
 */
export function bump(version, level) {
  const parts = String(version ?? '')
    .trim()
    .split('.')
  if (parts.length < 3) return null

  const nums = parts.slice(0, 3).map((p) => (/^\d+$/.test(p) ? Number(p) : NaN))
  if (nums.some(Number.isNaN)) return null

  let [major, minor, patch] = nums
  if (level === 'major') [major, minor, patch] = [major + 1, 0, 0]
  else if (level === 'minor') [minor, patch] = [minor + 1, 0]
  else patch += 1

  return `${major}.${minor}.${patch}`
}
