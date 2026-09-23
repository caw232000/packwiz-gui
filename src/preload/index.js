import { contextBridge, ipcRenderer } from 'electron'

/**
 * The renderer's entire view of the main process.
 *
 * Only these named calls are exposed: there is deliberately no generic
 * invoke/send and no process.env. The electron-toolkit preload that used to be
 * exposed here forwarded any IPC channel and copied every environment variable
 * into the page, which would turn any renderer bug into a far worse one.
 *
 * The window is sandboxed, so this file may import nothing but 'electron'.
 */
const api = {
  packwizInit: (options) => ipcRenderer.invoke('packwiz-init', options),
  packwizRemove: (slug) => ipcRenderer.invoke('packwiz-remove', slug),
  packwizAddUrl: (url) => ipcRenderer.invoke('packwiz-add-url', url),
  packwizSetPinned: (opts) => ipcRenderer.invoke('packwiz-set-pinned', opts),
  packwizSetFileSettings: (opts) => ipcRenderer.invoke('packwiz-set-file-settings', opts),
  packwizAddExternal: (opts) => ipcRenderer.invoke('packwiz-add-external', opts),
  packwizRefetchExternal: (slug, folder) =>
    ipcRenderer.invoke('packwiz-refetch-external', slug, folder),
  packwizUpdateOne: (slug, folder) => ipcRenderer.invoke('packwiz-update-one', slug, folder),
  checkUpdates: (opts) => ipcRenderer.invoke('check-updates', opts),
  packContext: () => ipcRenderer.invoke('pack-context'),
  modrinthSearch: (opts) => ipcRenderer.invoke('modrinth-search', opts),
  modrinthVersions: (projectId, opts) => ipcRenderer.invoke('modrinth-versions', projectId, opts),
  modrinthProject: (idOrSlug) => ipcRenderer.invoke('modrinth-project', idOrSlug),
  packwizAddModrinth: (opts) => ipcRenderer.invoke('packwiz-add-modrinth', opts),
  modrinthDependencies: (opts) => ipcRenderer.invoke('modrinth-dependencies', opts),
  checkPackwiz: () => ipcRenderer.invoke('check-packwiz'),
  getPackwizPath: () => ipcRenderer.invoke('get-packwiz-path'),
  setPackwizPath: (path) => ipcRenderer.invoke('set-packwiz-path', path),
  gitStatus: (opts) => ipcRenderer.invoke('git-status', opts),
  gitInit: () => ipcRenderer.invoke('git-init'),
  gitRemoteAdd: (url) => ipcRenderer.invoke('git-remote-add', url),
  gitSaveToken: (token) => ipcRenderer.invoke('git-save-token', token),
  gitClearToken: () => ipcRenderer.invoke('git-clear-token'),
  gitPush: (message) => ipcRenderer.invoke('git-push', message),
  gitPull: () => ipcRenderer.invoke('git-pull'),
  gitClone: (opts) => ipcRenderer.invoke('git-clone', opts),
  gitBranches: () => ipcRenderer.invoke('git-branches'),
  gitSwitchBranch: (opts) => ipcRenderer.invoke('git-switch-branch', opts),
  gitDeleteBranch: (opts) => ipcRenderer.invoke('git-delete-branch', opts),
  gitMergeBranch: (opts) => ipcRenderer.invoke('git-merge-branch', opts),
  githubRepoInfo: () => ipcRenderer.invoke('github-repo-info'),
  shareInfo: () => ipcRenderer.invoke('share-info'),
  shareCheckLink: (branch) => ipcRenderer.invoke('share-check-link', branch),
  githubCreatePr: (opts) => ipcRenderer.invoke('github-create-pr', opts),
  gitSetConfig: (config) => ipcRenderer.invoke('git-set-config', config),
  listMods: () => ipcRenderer.invoke('list-mods'),
  selectPath: (props) => ipcRenderer.invoke('select-path', props),
  readConfig: () => ipcRenderer.invoke('read-config'),
  updateConfig: (newValues) => ipcRenderer.invoke('update-config', newValues),
  readFile: (path) => ipcRenderer.invoke('read-file', path),
  setProjectPath: (path) => ipcRenderer.invoke('set-project-path', path),
  getProjectPath: () => ipcRenderer.invoke('get-project-path'),
  openProjectFolder: () => ipcRenderer.invoke('open-project-folder')
}

contextBridge.exposeInMainWorld('api', api)
