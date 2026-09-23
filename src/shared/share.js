/**
 * The link players install a pack from, and the commands that use it.
 *
 * packwiz-installer reads pack.toml straight from GitHub's raw file host. The
 * refs/heads/ form is what GitHub's own Raw button produces, and it cannot be
 * mistaken for a tag or a commit even when a branch name contains slashes.
 */

export const BOOTSTRAP_RELEASES = 'https://github.com/packwiz/packwiz-installer-bootstrap/releases'

// Each path segment encoded on its own, so the slashes between them survive.
const encodePath = (value) => String(value).split('/').map(encodeURIComponent).join('/')

/**
 * The raw URL of pack.toml on a branch. `prefix` is where the pack sits in the
 * repository: "" at its root, or a folder such as "packs/mine/".
 */
export function packTomlUrl({ owner, repo, branch, prefix = '' }) {
  return (
    'https://raw.githubusercontent.com/' +
    `${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/refs/heads/${encodePath(branch)}/` +
    `${encodePath(prefix)}pack.toml`
  )
}

/** Prism Launcher's pre-launch command, as packwiz's own guide gives it. */
export const launcherCommand = (url) => `"$INST_JAVA" -jar packwiz-installer-bootstrap.jar ${url}`

/** Installs the server's side of the pack, without a window. */
export const serverCommand = (url) =>
  `java -jar packwiz-installer-bootstrap.jar -g -s server ${url}`

/**
 * The branch players should use. git records the repository's default branch
 * when it is cloned, but not when it is created locally and pushed, so this
 * falls back to main, then master, then whatever is checked out.
 */
export function defaultBranchOf({ remoteDefault, pushed = [], current }) {
  if (remoteDefault && pushed.includes(remoteDefault)) return remoteDefault
  for (const name of ['main', 'master']) {
    if (pushed.includes(name)) return name
  }
  return current || pushed[0] || null
}
