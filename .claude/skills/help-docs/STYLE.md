# PackWiz GUI help: style

One set of articles, two places: the app's **Help** tab, and the public help
pages on the tracker (protracker.cwhit.net/p/packwiz-gui/docs), which are built
from the same files. Write for both. Readers make or run a Minecraft modpack;
many have never used a command line, git or packwiz before.

## Voice

- Say what the person sees and does, not how the app is built. No source file
  names, IPC channels, library names or internal terms. packwiz's own files
  (`pack.toml`, `.pw.toml`, `index.toml`) and commands are fine where the
  reader meets them.
- Name controls exactly as they appear on screen, in bold: **Check Updates**,
  **Pull & Sync**, **Share your pack**. Check the label in the code before
  writing it.
- Lead with the outcome. Short paragraphs, numbered steps for anything done in
  order, bullets for lists of things.
- Plain words. "Players", "your pack", "GitHub". Explain a packwiz or git term
  the first time an article uses it, or link the glossary.
- Say when something only happens after a press, and what stays on the
  reader's computer until they push.
- Every claim must be true in the code. If unsure, read the code or leave it
  out. Launchers: only Prism Launcher steps are tested; MultiMC may be
  mentioned as likely similar, never as tested.

## Structure

- One article per file in `src/renderer/src/help/`, starting with a
  `# Title` line. The file name is the tracker page's slug: permanent, since
  the app, the (i) buttons (`tips.js`) and other pages link to it.
- Sections are `##` headings, sub-topics `###`. A heading's text is its anchor
  on the tracker, so keep heading text unless the change is about it.
- Link other articles as `[text](help:article-id)`, or
  `[text](help:article-id#heading-anchor)`. Never write tracker URLs for
  articles: the page builder makes them.
- `<!-- share-card -->` places the live share card in the app. On the
  tracker it becomes the link's general form and the commands
  (`SLOTS` in `scripts/help-pages.mjs`). A new slot needs text there too.
- Article order and the tracker's sections come from `groups.js`:
  Basics, Building your pack, Sharing, Reference.
- Supported Markdown only: headings, paragraphs, bullet and numbered lists
  (not nested), bold, italics, inline code, fenced code, links. No tables or
  HTML. `npm test` checks this.

## Versions

- Tag a new section `{added=X.Y.Z}` with the release it ships in, and a
  section whose behaviour changed `{changed=X.Y.Z}`, at the end of its
  heading. Use the version in `package.json` that will ship it. The tracker
  hides a tagged section until that release is published there; the app hides
  the tag.
- A removed feature: tag its section `{removed=X.Y.Z}` instead of deleting it.
  The app then leaves the section out, and the tracker keeps it for readers
  on older versions.
- Nothing is tagged for 1.0.0 and earlier: the help pages started at 1.0.0.

## Images

- Screenshots go on the tracker only, never into the app. Only made-up packs
  and test accounts: no real names, emails, tokens or private repositories.
- Placed with the tracker's `![alt](image:<id>)` snippet, on a line of its
  own. Keep that line in the article: the app leaves it out.
- One image per section at most, after the steps or paragraph it shows. Alt
  text says what is on screen, with the key values, in one sentence.
