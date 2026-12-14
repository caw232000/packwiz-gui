/**
 * The Help tab's article list, in reading order, grouped as it is shown.
 *
 * Its own module, free of the ?raw imports, so scripts/help-pages.mjs can read
 * it in Node to build the tracker's help pages, whose sections are these
 * groups.
 */

export const HELP_GROUPS = [
  { title: 'Basics', ids: ['getting-started', 'creating-a-pack'] },
  {
    title: 'Building your pack',
    ids: [
      'adding-content',
      'direct-downloads',
      'resource-packs-and-shaders',
      'updating',
      'file-settings'
    ]
  },
  {
    title: 'Sharing',
    ids: ['github-setup', 'pushing-and-pulling', 'branches', 'distributing']
  },
  { title: 'Reference', ids: ['troubleshooting', 'glossary'] }
]
