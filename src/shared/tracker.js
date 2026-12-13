/**
 * Links to the project's page on the tracker: the help pages, what's new, and
 * the board where people report problems and suggest features.
 *
 * The board accepts prefilled fields as URL parameters. Nothing is submitted
 * from here: the reporter sees and edits every value before sending it.
 */

export const TRACKER = 'https://protracker.cwhit.net/p/packwiz-gui'
export const TRACKER_DOCS = `${TRACKER}/docs`
export const TRACKER_CHANGELOG = `${TRACKER}/changelog`

/** A readable name for the operating system, from navigator.platform. */
export function osName(platform = '') {
  if (/^mac/i.test(platform)) return 'macOS'
  if (/^win/i.test(platform)) return 'Windows'
  if (/linux/i.test(platform)) return 'Linux'
  return platform || 'unknown OS'
}

/**
 * The board with a bug report started, carrying the app version and operating
 * system, which are the first two questions about any bug.
 */
export function reportUrl({ version, platform } = {}) {
  // encodeURIComponent rather than URLSearchParams, whose "+" for a space not
  // every reader turns back into one.
  let url = `${TRACKER}?type=bug`
  if (version) {
    url += `&details=${encodeURIComponent(`\n\nPackWiz GUI ${version} on ${osName(platform)}`)}`
  }
  return url
}
