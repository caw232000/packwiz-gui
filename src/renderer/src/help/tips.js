/**
 * The short answers behind the (i) buttons, and the Help article each one's
 * "Learn more" opens. Kept together so the wording reads consistently, and so
 * a test can check every article they point at exists.
 */
export const TIPS = {
  // Content tabs
  'content.side': {
    article: 'file-settings',
    text: 'Where the file installs: players’ computers, servers, or both. Choose a badge to change it.'
  },
  'content.source': {
    article: 'updating',
    text: 'Where the file comes from. Modrinth files can be checked for updates, CurseForge files can be updated, and direct links are fetched again by hand.'
  },
  'content.checkUpdates': {
    article: 'updating',
    text: 'Asks Modrinth for newer versions of the files on this tab. CurseForge files and direct links are not checked.'
  },
  'content.updateAll': {
    article: 'updating',
    text: 'Updates every file on this tab that packwiz can update, including CurseForge. Pinned files and direct links are left alone.'
  },
  'content.pin': {
    article: 'updating',
    text: 'Holds this file at its current version. Updates skip it until you unpin it.'
  },
  'content.fetchAgain': {
    article: 'direct-downloads',
    text: 'Downloads the file from its link again, to pick up a new build. Its side and optional settings are kept.'
  },
  'content.optional': {
    article: 'file-settings',
    text: 'Players can choose to leave this file out. “Off” means it starts switched off.'
  },
  'content.importList': {
    article: 'adding-content',
    text: 'Installs every Modrinth and CurseForge link in a block of text or a file, such as a Prism Launcher modlist.'
  },

  // Add panel
  'add.filtered': {
    article: 'adding-content',
    text: 'Search only shows what fits your pack: its Minecraft version, and for mods its loader too.'
  },
  'add.directLink': {
    article: 'direct-downloads',
    text: 'For files not on Modrinth or CurseForge. The link must point at the file itself, and it will not update on its own.'
  },
  'add.latest': {
    article: 'adding-content',
    text: 'The newest version that fits your pack. Pick an older one if the newest causes trouble.'
  },

  // Dependency window
  'deps.title': {
    article: 'adding-content',
    text: 'packwiz installs what a project needs along with it. Mods it needs are always installed; resource packs it lists can be unticked.'
  },

  // GitHub & Branches
  'github.pending': {
    article: 'pushing-and-pulling',
    text: 'Everything changed since your last push. Pushing publishes all of it.'
  },
  'github.commitSummary': {
    article: 'pushing-and-pulling',
    text: 'A short note on what changed. It is saved in the pack’s history on GitHub.'
  },
  'github.versionBump': {
    article: 'pushing-and-pulling',
    text: 'Raises the pack version in pack.toml. It goes out with your next push.'
  },
  'github.pull': {
    article: 'pushing-and-pulling',
    text: 'Brings in changes pushed from elsewhere. Your unpushed changes are kept.'
  },
  'github.branches': {
    article: 'branches',
    text: 'Switch branches to test changes without affecting what players get.'
  },
  'github.promote': {
    article: 'branches',
    text: 'Moves a branch’s changes into another, either straight away or through a pull request.'
  },
  'github.token': {
    article: 'github-setup',
    text: 'Lets the app push and open pull requests for you. Stored encrypted on this computer.'
  },
  'github.share': {
    article: 'distributing',
    text: 'The link and commands players and servers use to install the pack. Copy it for the branch they should follow.'
  },

  // Settings and setup
  'settings.packwiz': {
    article: 'troubleshooting',
    text: 'Where the app found packwiz, and whether it runs.'
  },
  'settings.config': {
    article: 'creating-a-pack',
    text: 'The pack’s name, version and author, as players see them.'
  },
  'setup.loaderVersion': {
    article: 'creating-a-pack',
    text: 'Leave blank to use the newest loader for your Minecraft version.'
  },
  'setup.cloneBranch': {
    article: 'creating-a-pack',
    text: 'Leave blank for the repository’s default branch.'
  }
}
