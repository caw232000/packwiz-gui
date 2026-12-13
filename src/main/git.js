import { simpleGit } from 'simple-git'
import fs from 'fs'
import path from 'path'
import { authArgs, redact, cleanUrl } from './redaction'
import { repoNameFromUrl } from '../shared/repo'

// Shared with the renderer, which previews the clone folder name with it.
export { repoNameFromUrl }

/**
 * Git operations that are more than a one-liner: cloning a pack onto a new
 * machine, and branch management so a loadout can be tested on a side branch
 * before it reaches everyone on main.
 *
 * These take a simple-git instance rather than owning one, so handlers.js stays
 * the single place that knows which directory is active.
 */

/**
 * Every simple-git instance the app uses. Strict mode rejects, rather than
 * only logging, any git config write or git environment variable that is not
 * on simple-git's safe list. The app writes one, http.extraHeader for the
 * token, and that is on the list. `options` passes on extras such as a timeout.
 */
export function createGit(dir, options = {}) {
  return simpleGit(dir, { ...options, strict: true })
}

/** git's own rules, reduced to the cases a user is likely to hit. */
export function isValidBranchName(name) {
  if (!name || typeof name !== 'string') return false
  const n = name.trim()
  if (!n || n.length > 255) return false
  if (/[\s~^:?*[\\]/.test(n)) return false
  if (n.startsWith('-') || n.startsWith('/') || n.endsWith('/') || n.endsWith('.')) return false
  if (n.includes('..') || n.includes('@{') || n.includes('//')) return false
  if (n === '@') return false
  return true
}

/** Shown when Git over SSH fails to authenticate. */
export const SSH_REMOTE_MESSAGE =
  'This repository uses an SSH remote (git@github.com:...), and SSH authentication failed. ' +
  'The app signs in to GitHub with an HTTPS token, so either change the remote to ' +
  'https://github.com/owner/repository or set up an SSH key on this computer.'

/** SSH failures never reach the HTTPS token flow, so they need their own message. */
export function isSshAuthFailure(message) {
  const m = String(message || '').toLowerCase()
  return m.includes('permission denied (publickey') || m.includes('host key verification failed')
}

function classifyGitError(err, token) {
  const safe = redact(err.message, token)
  if (isSshAuthFailure(safe)) {
    return { success: false, error: SSH_REMOTE_MESSAGE, isSshError: true }
  }
  const msg = safe.toLowerCase()
  if (
    msg.includes('auth') ||
    msg.includes('403') ||
    msg.includes('401') ||
    msg.includes('credential') ||
    msg.includes('could not read username') ||
    msg.includes('repository not found')
  ) {
    // GitHub returns "repository not found" for private repos you cannot see,
    // so treat it as an auth problem rather than a missing repo.
    return { success: false, error: safe, isAuthError: true }
  }
  return { success: false, error: safe }
}

/**
 * Clone a repository into a new folder under parentDir.
 * The folder is named after the repository and must not already exist.
 */
export async function cloneRepo({ url, parentDir, branch, token }) {
  if (!url || !url.trim()) return { success: false, error: 'Enter a repository URL.' }
  if (!parentDir) return { success: false, error: 'Choose a folder to clone into.' }
  if (!fs.existsSync(parentDir) || !fs.statSync(parentDir).isDirectory()) {
    return { success: false, error: 'That destination folder does not exist.' }
  }

  const name = repoNameFromUrl(url)
  if (!name) return { success: false, error: 'That does not look like a repository URL.' }

  const destination = path.join(parentDir, name)
  if (fs.existsSync(destination) && fs.readdirSync(destination).length > 0) {
    return { success: false, error: `"${destination}" already exists and is not empty.` }
  }

  if (branch && !isValidBranchName(branch)) {
    return { success: false, error: `"${branch}" is not a valid branch name.` }
  }

  // Credentials travel as a header so they are never written into the clone's
  // .git/config, and the stored remote URL stays clean.
  const args = [...authArgs(token), 'clone']
  if (branch) args.push('--branch', branch)
  args.push(cleanUrl(url.trim()), destination)

  try {
    await createGit(parentDir).raw(args)
  } catch (err) {
    // A failed clone can leave a partial directory behind.
    try {
      if (fs.existsSync(destination)) fs.rmSync(destination, { recursive: true, force: true })
    } catch {
      /* best effort */
    }
    return classifyGitError(err, token)
  }

  return {
    success: true,
    path: destination,
    // Cloning a repo that is not a packwiz pack is not an error, but the UI
    // should say so rather than silently opening an empty project.
    hasPack: fs.existsSync(path.join(destination, 'pack.toml'))
  }
}

/**
 * Where the open folder sits inside its repository: "" at the root, or a path
 * such as "packs/mine/". A pack's GitHub link has to include it.
 */
export async function repoPrefix(git) {
  return (await git.revparse(['--show-prefix'])).trim()
}

/**
 * The repository's default branch as origin reported it, or null. git records
 * it when a repository is cloned, but not when one is created locally and
 * then pushed.
 */
export async function remoteDefaultBranch(git) {
  try {
    const ref = await git.raw(['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD'])
    return ref.trim().replace(/^origin\//, '') || null
  } catch {
    return null
  }
}

/** Local branches, remote-only branches, and which one is checked out. */
export async function listBranches(git) {
  const summary = await git.branch(['-a'])

  const local = []
  const remote = []

  for (const name of summary.all) {
    if (name.startsWith('remotes/')) {
      // Skip the symbolic "remotes/origin/HEAD -> origin/main" entry.
      if (name.includes('->')) continue
      const short = name.replace(/^remotes\/[^/]+\//, '')
      if (short !== 'HEAD') remote.push(short)
    } else {
      local.push(name)
    }
  }

  const allRemote = [...new Set(remote)]

  return {
    current: summary.current || null,
    local,
    // Every branch on the remote. The UI needs this to know whether a local
    // branch also exists on origin - for offering remote deletion, and for
    // knowing whether a branch can be used in a pull request at all.
    remote: allRemote,
    // Branches that exist on the remote but have no local copy yet.
    remoteOnly: allRemote.filter((r) => !local.includes(r))
  }
}

/**
 * Check out a branch, creating it if asked. A remote-only branch is checked out
 * with tracking so ahead/behind and plain `push` keep working.
 */
export async function switchBranch(git, name, { create = false } = {}) {
  if (!isValidBranchName(name)) {
    return { success: false, error: `"${name}" is not a valid branch name.` }
  }
  const target = name.trim()

  try {
    const { current, local, remoteOnly } = await listBranches(git)
    if (current === target) return { success: true, alreadyOn: true }

    if (local.includes(target)) {
      await git.checkout(target)
      return { success: true, created: false }
    }

    if (remoteOnly.includes(target)) {
      await git.checkout(['-b', target, `origin/${target}`])
      return { success: true, created: false, fromRemote: true }
    }

    if (!create) {
      return { success: false, error: `Branch "${target}" does not exist.` }
    }

    await git.checkoutLocalBranch(target)
    return { success: true, created: true }
  } catch (err) {
    return classifyGitError(err, null)
  }
}

/** Uncommitted work, which follows you across a branch switch. */
export async function uncommittedCount(git) {
  try {
    const status = await git.status()
    return status.files.length
  } catch {
    return 0
  }
}

/**
 * Delete a local branch. Uses git's safe delete by default, which refuses to
 * drop work that was never merged; the caller can retry with force once the
 * user has been told what they are discarding.
 */
export async function deleteBranch(git, name, { force = false } = {}) {
  if (!isValidBranchName(name)) {
    return { success: false, error: `"${name}" is not a valid branch name.` }
  }
  const target = name.trim()

  try {
    const { current, local } = await listBranches(git)
    if (current === target) {
      return { success: false, error: 'Switch to another branch before deleting this one.' }
    }
    if (!local.includes(target)) {
      return { success: false, error: `"${target}" is not a local branch.` }
    }

    await git.raw(['branch', force ? '-D' : '-d', target])
    return { success: true }
  } catch (err) {
    if (/not fully merged/i.test(err.message)) {
      return {
        success: false,
        notMerged: true,
        error: `"${target}" has commits that are not merged anywhere else. Deleting it discards them.`
      }
    }
    return classifyGitError(err, null)
  }
}

/** Delete a branch on the remote. This affects everyone using the repository. */
export async function deleteRemoteBranch(git, name, token) {
  if (!isValidBranchName(name)) {
    return { success: false, error: `"${name}" is not a valid branch name.` }
  }
  try {
    await git.raw([...authArgs(token), 'push', 'origin', '--delete', name.trim()])
    return { success: true }
  } catch (err) {
    return classifyGitError(err, token)
  }
}

/**
 * Merge one branch into another, then optionally push the result.
 *
 * There is no conflict resolution UI here, so a conflicting merge is aborted
 * and reported rather than leaving the repository stuck mid-merge with no way
 * out from inside the app.
 */
export async function mergeBranch(git, { from, into, token, push = true } = {}) {
  if (!isValidBranchName(from))
    return { success: false, error: `"${from}" is not a valid branch name.` }
  if (!isValidBranchName(into))
    return { success: false, error: `"${into}" is not a valid branch name.` }

  const source = from.trim()
  const target = into.trim()
  if (source === target) {
    return { success: false, error: 'Pick two different branches.' }
  }

  let startedOn = null

  try {
    const { current, local, remoteOnly } = await listBranches(git)
    startedOn = current

    if (!local.includes(source) && !remoteOnly.includes(source)) {
      return { success: false, error: `Branch "${source}" does not exist.` }
    }
    if (!local.includes(target) && !remoteOnly.includes(target)) {
      return { success: false, error: `Branch "${target}" does not exist.` }
    }

    // Merging on top of uncommitted work makes the result hard to unpick.
    const dirty = await uncommittedCount(git)
    if (dirty > 0) {
      return {
        success: false,
        dirty,
        error: `You have ${dirty} uncommitted change${dirty === 1 ? '' : 's'}. Push or discard them before merging.`
      }
    }

    const switched = await switchBranch(git, target)
    if (!switched.success) return switched

    let output = ''
    let thrown = null
    try {
      output = await git.raw(['merge', '--no-edit', source])
    } catch (err) {
      thrown = err
    }

    // simple-git resolves this call even when the merge stopped on conflicts,
    // so the repository state is the only reliable signal. Checking only the
    // catch path would report success while leaving the repo mid-merge.
    let conflicts = []
    try {
      conflicts = (await git.status()).conflicted || []
    } catch {
      /* status can fail mid-merge */
    }

    if (thrown || conflicts.length > 0) {
      // Never leave the repo in a conflicted state: there is no way to resolve
      // one from inside this app.
      try {
        await git.raw(['merge', '--abort'])
      } catch {
        /* nothing to abort */
      }
      if (startedOn && startedOn !== target) {
        try {
          await git.checkout(startedOn)
        } catch {
          /* leave the user on the target branch */
        }
      }
      return {
        success: false,
        conflicts,
        error:
          conflicts.length > 0
            ? `The merge was cancelled because ${conflicts.length} file${conflicts.length === 1 ? '' : 's'} conflict. Resolve them with a Git client, then try again.`
            : redact(thrown.message, token)
      }
    }

    const alreadyUpToDate = /already up to date/i.test(output)

    let pushed = false
    let pushError = null
    if (push && !alreadyUpToDate) {
      try {
        await git.raw([...authArgs(token), 'push', '-u', 'origin', target])
        pushed = true
      } catch (err) {
        pushError = redact(err.message, token)
      }
    }

    return {
      success: true,
      merged: !alreadyUpToDate,
      alreadyUpToDate,
      pushed,
      pushError,
      into: target,
      from: source
    }
  } catch (err) {
    return classifyGitError(err, token)
  }
}

/** Which Git operation, if any, has been left in progress in this repository. */
async function operationInProgress(git) {
  try {
    const gitDir = (await git.raw(['rev-parse', '--absolute-git-dir'])).trim()
    if (
      fs.existsSync(path.join(gitDir, 'rebase-merge')) ||
      fs.existsSync(path.join(gitDir, 'rebase-apply'))
    ) {
      return 'rebase'
    }
    if (fs.existsSync(path.join(gitDir, 'MERGE_HEAD'))) return 'merge'
  } catch {
    /* not a repository */
  }
  return null
}

/**
 * Pull the current branch from origin, rebasing local commits on top.
 *
 * As with merging, there is no conflict resolution UI, so a pull that stops on
 * conflicts is rolled back. Otherwise the repository is left mid-rebase and
 * every Git feature in the app fails until someone runs `git rebase --abort` in
 * a terminal - the very thing this app exists to avoid.
 */
export async function pullBranch(git, { token } = {}) {
  let branch
  try {
    const status = await git.status()
    // Rebasing over uncommitted work either refuses or tangles that work into
    // the conflict, so ask the user to deal with it first.
    if (status.files.length > 0) {
      const n = status.files.length
      return {
        success: false,
        dirty: n,
        error: `You have ${n} uncommitted change${n === 1 ? '' : 's'}. Push or discard them before pulling.`
      }
    }
    branch = status.current
  } catch (err) {
    return classifyGitError(err, token)
  }
  if (!branch) return { success: false, error: 'Check out a branch before pulling.' }

  let thrown = null
  try {
    await git.raw([...authArgs(token), 'pull', '--rebase', 'origin', branch])
  } catch (err) {
    thrown = err
  }

  // As with merge, repository state is the reliable signal: a conflicting pull
  // does not always surface as a thrown error.
  const operation = await operationInProgress(git)
  if (operation) {
    let conflicts = []
    try {
      conflicts = (await git.status()).conflicted || []
    } catch {
      /* status can fail mid-rebase */
    }
    try {
      await git.raw([operation, '--abort'])
    } catch {
      /* nothing left to abort */
    }
    const n = conflicts.length
    return {
      success: false,
      conflicts,
      error:
        n > 0
          ? `The pull was cancelled because ${n} file${n === 1 ? '' : 's'} conflict with changes on GitHub. Nothing was changed. Resolve the conflict with a Git client, then try again.`
          : 'The pull could not finish and was cancelled. Nothing was changed.'
    }
  }

  if (thrown) return classifyGitError(thrown, token)
  return { success: true }
}
