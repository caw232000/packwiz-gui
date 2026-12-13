import { describe, it, expect, afterAll } from 'vitest'
import { spawnSync } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import {
  createGit,
  repoNameFromUrl,
  isValidBranchName,
  cloneRepo,
  listBranches,
  switchBranch,
  uncommittedCount,
  deleteBranch,
  deleteRemoteBranch,
  mergeBranch,
  pullBranch,
  isSshAuthFailure,
  repoPrefix,
  remoteDefaultBranch
} from '../src/main/git.js'

// These suites drive real git against throwaway local repositories.
const hasGit = spawnSync('git', ['--version']).status === 0

const temps = []
afterAll(() => {
  for (const dir of temps) {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
})

function tempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pwgui-git-'))
  temps.push(dir)
  return dir
}

function write(dir, file, content) {
  fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
  fs.writeFileSync(path.join(dir, file), content)
}

async function identity(git) {
  await git.addConfig('user.name', 'Test')
  await git.addConfig('user.email', 'test@example.invalid')
  // A developer's global signing config must not break the suite. Set by git
  // directly, as the app's strict instances only write keys on the safe list.
  const dir = (await git.revparse(['--show-toplevel'])).trim()
  spawnSync('git', ['config', 'commit.gpgsign', 'false'], { cwd: dir })
}

async function commitAll(git, message) {
  await git.add('.')
  await git.commit(message)
}

/** A bare origin plus a working clone with one commit pushed to main. */
async function fixture() {
  const root = tempDir()
  const origin = path.join(root, 'my-pack.git')
  const work = path.join(root, 'work')
  fs.mkdirSync(origin)
  fs.mkdirSync(work)

  await createGit(origin).init(['--bare', '-b', 'main'])
  const git = createGit(work)
  await git.init(['-b', 'main'])
  await identity(git)
  write(work, 'pack.toml', 'name = "test"\n')
  await commitAll(git, 'init')
  await git.addRemote('origin', origin)
  await git.push(['-u', 'origin', 'main'])

  return { root, origin, work, git }
}

describe('repoNameFromUrl', () => {
  it('handles the URL shapes people paste', () => {
    expect(repoNameFromUrl('https://github.com/me/my-pack')).toBe('my-pack')
    expect(repoNameFromUrl('https://github.com/me/my-pack.git')).toBe('my-pack')
    expect(repoNameFromUrl('https://github.com/me/my-pack/')).toBe('my-pack')
    expect(repoNameFromUrl('git@github.com:me/my-pack.git')).toBe('my-pack')
    expect(repoNameFromUrl('C:\\packs\\my-pack.git')).toBe('my-pack')
  })

  it('rejects traversal and empty input', () => {
    expect(repoNameFromUrl('https://x/..')).toBe(null)
    expect(repoNameFromUrl('')).toBe(null)
  })
})

describe('isValidBranchName', () => {
  it('accepts ordinary names', () => {
    expect(isValidBranchName('test')).toBe(true)
    expect(isValidBranchName('feature/test-pack')).toBe(true)
  })

  it('rejects names git would refuse', () => {
    for (const bad of ['my branch', 'a..b', '-x', 'a~b', 'a^b', 'a:b', 'a/', '@', '']) {
      expect(isValidBranchName(bad), bad).toBe(false)
    }
  })
})

describe.skipIf(!hasGit)('cloneRepo', () => {
  it('clones into a folder named after the repository', async () => {
    const { origin } = await fixture()
    const parentDir = tempDir()
    const res = await cloneRepo({ url: origin, parentDir })

    expect(res).toMatchObject({
      success: true,
      path: path.join(parentDir, 'my-pack'),
      hasPack: true
    })
    expect(fs.existsSync(path.join(res.path, 'pack.toml'))).toBe(true)
  })

  it('refuses to clone into a folder that is not empty', async () => {
    const { origin } = await fixture()
    const parentDir = tempDir()
    await cloneRepo({ url: origin, parentDir })
    const again = await cloneRepo({ url: origin, parentDir })
    expect(again.success).toBe(false)
    expect(again.error).toMatch(/already exists/)
  })

  it('validates its inputs', async () => {
    const { origin, root } = await fixture()
    expect((await cloneRepo({ url: '', parentDir: root })).success).toBe(false)
    expect((await cloneRepo({ url: origin, parentDir: path.join(root, 'nope') })).success).toBe(
      false
    )
    expect(
      (await cloneRepo({ url: origin, parentDir: tempDir(), branch: 'bad name' })).success
    ).toBe(false)
  })

  it('checks out a requested branch', async () => {
    const { origin, git } = await fixture()
    await git.checkoutLocalBranch('test')
    await git.push(['-u', 'origin', 'test'])

    const res = await cloneRepo({ url: origin, parentDir: tempDir(), branch: 'test' })
    expect(res.success).toBe(true)
    expect((await listBranches(createGit(res.path))).current).toBe('test')
  })

  it('leaves no partial folder behind when a clone fails', async () => {
    const parentDir = tempDir()
    const res = await cloneRepo({ url: path.join(parentDir, 'missing.git'), parentDir })
    expect(res.success).toBe(false)
    expect(fs.existsSync(path.join(parentDir, 'missing'))).toBe(false)
  })
})

describe.skipIf(!hasGit)('branches', () => {
  it('separates local, remote and remote-only branches', async () => {
    const { origin, git } = await fixture()
    await git.checkoutLocalBranch('test')
    await git.push(['-u', 'origin', 'test'])

    const clone = createGit((await cloneRepo({ url: origin, parentDir: tempDir() })).path)
    const branches = await listBranches(clone)

    expect(branches.current).toBe('main')
    expect(branches.local).toEqual(['main'])
    expect(branches.remote.sort()).toEqual(['main', 'test'])
    expect(branches.remoteOnly).toEqual(['test'])
    expect(branches.remote).not.toContain('HEAD')
  })

  it('checks out a remote-only branch with tracking', async () => {
    const { origin, git } = await fixture()
    await git.checkoutLocalBranch('test')
    await git.push(['-u', 'origin', 'test'])
    const clone = createGit((await cloneRepo({ url: origin, parentDir: tempDir() })).path)

    expect(await switchBranch(clone, 'test')).toMatchObject({ success: true, fromRemote: true })
    expect((await clone.status()).tracking).toBe('origin/test')
  })

  it('creates branches and refuses bad requests', async () => {
    const { git } = await fixture()
    expect(await switchBranch(git, 'main')).toMatchObject({ success: true, alreadyOn: true })
    expect(await switchBranch(git, 'loadout', { create: true })).toMatchObject({
      success: true,
      created: true
    })
    expect((await listBranches(git)).current).toBe('loadout')
    expect((await switchBranch(git, 'ghost')).error).toMatch(/does not exist/)
    expect((await switchBranch(git, 'bad name')).error).toMatch(/not a valid/)
  })

  it('counts uncommitted changes', async () => {
    const { git, work } = await fixture()
    expect(await uncommittedCount(git)).toBe(0)
    write(work, 'new.txt', 'x')
    expect(await uncommittedCount(git)).toBe(1)
  })
})

describe.skipIf(!hasGit)('deleteBranch', () => {
  it('refuses to delete the checked-out branch', async () => {
    const { git } = await fixture()
    expect((await deleteBranch(git, 'main')).error).toMatch(/Switch to another branch/)
  })

  it('deletes a merged branch', async () => {
    const { git } = await fixture()
    await git.checkoutLocalBranch('done')
    await git.checkout('main')
    expect(await deleteBranch(git, 'done')).toEqual({ success: true })
    expect((await listBranches(git)).local).not.toContain('done')
  })

  it('refuses unmerged work until forced', async () => {
    const { git, work } = await fixture()
    await git.checkoutLocalBranch('wip')
    write(work, 'wip.txt', 'unsaved idea')
    await commitAll(git, 'wip')
    await git.checkout('main')

    const safe = await deleteBranch(git, 'wip')
    expect(safe).toMatchObject({ success: false, notMerged: true })
    expect((await listBranches(git)).local).toContain('wip')

    expect(await deleteBranch(git, 'wip', { force: true })).toEqual({ success: true })
    expect((await listBranches(git)).local).not.toContain('wip')
  })

  it('deletes a branch on the remote', async () => {
    const { git, origin } = await fixture()
    await git.checkoutLocalBranch('test')
    await git.push(['-u', 'origin', 'test'])
    expect((await createGit(origin).branchLocal()).all).toContain('test')

    expect(await deleteRemoteBranch(git, 'test', null)).toEqual({ success: true })
    expect((await createGit(origin).branchLocal()).all).not.toContain('test')
  })
})

describe.skipIf(!hasGit)('mergeBranch', () => {
  it('merges and pushes the result', async () => {
    const { git, work, origin } = await fixture()
    await git.checkoutLocalBranch('test')
    write(work, 'mods/sodium.pw.toml', 'name = "Sodium"\n')
    await commitAll(git, 'add sodium')

    const res = await mergeBranch(git, { from: 'test', into: 'main', push: true })
    expect(res).toMatchObject({ success: true, merged: true, pushed: true })
    expect((await listBranches(git)).current).toBe('main')

    const onOrigin = await createGit(origin).raw(['ls-tree', '-r', '--name-only', 'main'])
    expect(onOrigin).toContain('mods/sodium.pw.toml')
  })

  it('reports when there is nothing to merge', async () => {
    const { git } = await fixture()
    await git.checkoutLocalBranch('same')
    await git.checkout('main')
    expect(await mergeBranch(git, { from: 'same', into: 'main', push: true })).toMatchObject({
      success: true,
      alreadyUpToDate: true,
      pushed: false
    })
  })

  it('refuses to merge over uncommitted work', async () => {
    const { git, work } = await fixture()
    await git.checkoutLocalBranch('test')
    await git.checkout('main')
    write(work, 'dirty.txt', 'x')
    expect(await mergeBranch(git, { from: 'test', into: 'main' })).toMatchObject({
      success: false,
      dirty: 1
    })
  })

  it('aborts a conflicting merge and restores the starting branch', async () => {
    const { git, work } = await fixture()
    await git.checkoutLocalBranch('a')
    write(work, 'shared.txt', 'version from A\n')
    await commitAll(git, 'A')
    await git.checkout('main')
    write(work, 'shared.txt', 'version from MAIN\n')
    await commitAll(git, 'MAIN')
    await git.checkout('a')

    const res = await mergeBranch(git, { from: 'a', into: 'main', push: false })

    expect(res.success).toBe(false)
    expect(res.conflicts).toEqual(['shared.txt'])
    const status = await git.status()
    expect(status.conflicted).toEqual([])
    expect(status.files).toEqual([])
    expect((await listBranches(git)).current).toBe('a')
  })

  it('validates branch names', async () => {
    const { git } = await fixture()
    expect((await mergeBranch(git, { from: 'main', into: 'main' })).success).toBe(false)
    expect((await mergeBranch(git, { from: 'ghost', into: 'main' })).success).toBe(false)
    expect((await mergeBranch(git, { from: 'bad name', into: 'main' })).success).toBe(false)
  })
})

describe.skipIf(!hasGit)('pullBranch', () => {
  /** The fixture repo plus a second clone of the same origin. */
  async function twoClones() {
    const { origin, git, work } = await fixture()
    const cloned = await cloneRepo({ url: origin, parentDir: tempDir() })
    const other = createGit(cloned.path)
    await identity(other)
    return { git, work, other, otherDir: cloned.path }
  }

  it('brings in new commits from GitHub', async () => {
    const { git, work, other, otherDir } = await twoClones()
    write(work, 'mods/new.pw.toml', 'name = "New"\n')
    await commitAll(git, 'add new')
    await git.push()

    expect(await pullBranch(other, {})).toEqual({ success: true })
    expect(fs.existsSync(path.join(otherDir, 'mods', 'new.pw.toml'))).toBe(true)
  })

  it('refuses to pull over uncommitted work', async () => {
    const { other, otherDir } = await twoClones()
    write(otherDir, 'dirty.txt', 'x')
    expect(await pullBranch(other, {})).toMatchObject({ success: false, dirty: 1 })
  })

  it('cancels a conflicting pull instead of leaving the repository mid-rebase', async () => {
    const { git, work, other, otherDir } = await twoClones()
    write(work, 'shared.txt', 'from GitHub\n')
    await commitAll(git, 'remote change')
    await git.push()
    write(otherDir, 'shared.txt', 'from this computer\n')
    await commitAll(other, 'local change')

    const res = await pullBranch(other, {})

    expect(res.success).toBe(false)
    expect(res.conflicts).toEqual(['shared.txt'])
    const gitDir = (await other.raw(['rev-parse', '--absolute-git-dir'])).trim()
    expect(fs.existsSync(path.join(gitDir, 'rebase-merge'))).toBe(false)
    expect(fs.existsSync(path.join(gitDir, 'rebase-apply'))).toBe(false)
    expect((await other.status()).files).toEqual([])
    // The local commit survives untouched. Compare without line endings: git may
    // rewrite them on checkout when core.autocrlf is set, as it is on Windows.
    expect(fs.readFileSync(path.join(otherDir, 'shared.txt'), 'utf8').trim()).toBe(
      'from this computer'
    )
  })
})

describe.skipIf(!hasGit)('share link details', () => {
  it('finds no folder prefix for a pack at the repository root', async () => {
    const { git } = await fixture()
    expect(await repoPrefix(git)).toBe('')
  })

  it('finds the folder a pack sits in', async () => {
    const { work } = await fixture()
    const packDir = path.join(work, 'packs', 'mine')
    fs.mkdirSync(packDir, { recursive: true })
    expect(await repoPrefix(createGit(packDir))).toBe('packs/mine/')
  })

  it('knows no default branch for a repository created locally and pushed', async () => {
    const { git } = await fixture()
    expect(await remoteDefaultBranch(git)).toBeNull()
  })

  it('learns the default branch from origin when cloned', async () => {
    const { root, origin } = await fixture()
    const clone = path.join(root, 'clone')
    await createGit().clone(origin, clone)
    expect(await remoteDefaultBranch(createGit(clone))).toBe('main')
  })
})

describe('isSshAuthFailure', () => {
  it('recognises SSH key failures but not HTTPS ones', () => {
    expect(isSshAuthFailure('git@github.com: Permission denied (publickey).')).toBe(true)
    expect(isSshAuthFailure('Host key verification failed.')).toBe(true)
    expect(isSshAuthFailure('fatal: Authentication failed for https://github.com/a/b')).toBe(false)
  })
})
