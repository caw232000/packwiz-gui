/**
 * The short answers behind the (i) buttons, and the Help article each one's
 * "Learn more" opens. Kept together so the wording reads consistently; tests
 * check every tip is placed somewhere and points at an article that exists.
 *
 * Tips go on headings, labels and toolbars, never on something repeated on
 * every row: a pack with 150 mods would otherwise show 150 identical buttons.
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
  'content.updates': {
    article: 'updating',
    text: 'Check Updates asks Modrinth what is newer. Update All updates every file on this tab it can, CurseForge included; pinned files and direct links are left alone.'
  },
  'content.actions': {
    article: 'file-settings',
    text: 'Sliders: side and optional settings. Pin: hold at this version. Arrows: update, or fetch a direct link again. Bin: remove it.'
  },
  'file.settings': {
    article: 'file-settings',
    text: 'Side decides where this file installs; optional lets players leave it out. Both are saved in the file itself, and survive updates.'
  },

  // Add panel
  'add.filtered': {
    article: 'adding-content',
    text: 'Search only shows what fits your pack: its Minecraft version, and for mods its loader too.'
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
