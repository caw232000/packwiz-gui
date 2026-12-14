---
name: help-docs
description: Bring PackWiz GUI's help articles up to date with the code, and mirror them to the tracker's help pages. Finds what changed since the last docs sync, updates the articles in the repo (the source), brings back any edits made on the tracker, then proposes the tracker page changes for the admin to review. Use when the user asks to update, check or sync the help docs, or as a step of preparing a release.
---

# Help docs sync

The articles in `src/renderer/src/help/` are the source. The app shows them in
its Help tab, and the tracker's help pages (project `packwiz-gui`) are built
from them by `scripts/help-pages.mjs`: same slugs, the Help tab's groups as
sections, `help:` links turned into tracker links. Edit the articles, never
the tracker text directly. Tracker changes go through its MCP tools
(`list_doc_pages`, `get_doc_page`, `propose_doc_change`, `draft_doc_page`), and
every change is a proposal the admin publishes; nothing goes live from here.

Read [STYLE.md](STYLE.md) first, and follow it in everything you write.

**The last sync** is the commit that last changed `last-sync` in this folder:

```bash
SYNC=$(git log -1 --format=%h -- .claude/skills/help-docs/last-sync)
```

The tracker's pages should match the pages built at that commit. If `SYNC` is
empty, no sync has been committed yet: every page is new.

## 1. Find what changed

```bash
git log --oneline "$SYNC"..HEAD
git diff --stat "$SYNC"..HEAD -- src
```

Read the commits and the relevant diffs, and sort what you find into:

- **New features or settings** a reader would look for.
- **Changed behaviour or wording** an article describes: button labels, steps,
  defaults, what is kept on the computer or sent to GitHub.
- **Removed features.**
- **Nothing a reader would notice** (refactors, tests, tooling): skip these.
- **Article edits** already made in `src/renderer/src/help/`.

## 2. Bring back the tracker's own edits

The admin may edit pages on the tracker by hand, or edit a proposal before
publishing it. Those edits must end up in the repo, or the next proposal
undoes them.

```bash
node scripts/help-pages.mjs --ref "$SYNC" --out out/help-pages-synced
```

Then `list_doc_pages`, and `get_doc_page` for each page. Compare each page's
text with `out/help-pages-synced/<slug>.md`, ignoring trailing whitespace:

- **Same:** nothing was edited there.
- **Different:** the tracker was edited. Copy the edits into the article,
  word for word unless they are now wrong: turn
  `/p/packwiz-gui/docs/<slug>` links back into `help:<slug>`, and keep
  `![alt](image:<id>)` lines as they are (the app leaves them out). If the
  edit is in the share card's text, change `SLOTS` in the script instead.
- **On the tracker but not built here:** a page the admin made. Leave it, and
  list it in the report.

Note any page with `adminHasUnpublishedEdits` or `proposalWaitingForReview`:
the admin is mid-edit, or an earlier proposal is still waiting, and a new
proposal replaces it. Say so in the report.

## 3. Update the articles

For each change from step 1:

- **New feature:** a `##` section on the right article, its heading tagged
  `{added=<package.json version>}`.
- **Changed behaviour:** update the text; tag the heading
  `{changed=<version>}` when what readers do or see is different, not for
  rewording.
- **Removed:** tag the section `{removed=<version>}` rather than deleting it.
- **New article:** only for a new area of the app, or a guide the user asks
  for. Add the `.md` file, import it in `help/index.js`, and add its id to
  `help/groups.js`. Its file name is a permanent slug.
- Check every button name and claim against the code. If an article already
  says something the code contradicts, fix that too.
- Check the (i) answers in `help/tips.js` that point at a changed article:
  they must still be true, and short.

Then:

```bash
npm test
```

`test/help.test.js` and `test/help-pages.test.js` check links, slots,
supported Markdown and that every page builds.

## 4. Propose the tracker changes

```bash
node scripts/help-pages.mjs
```

writes each page to `out/help-pages/<slug>.md`, with titles and sections in
`out/help-pages/pages.json`. For each page:

- **Text or title differs from the tracker:** `propose_doc_change` with the
  whole page from the built file, the `revisionId` from `get_doc_page` as
  `baseRevisionId`, and the title from `pages.json` if it changed.
- **Not on the tracker yet:** `draft_doc_page` with the slug, title, section
  and body from the built files.
- **Unchanged:** nothing.

Each rationale is plain text: what changed and why, and any tracker edits you
brought back in step 2. Link board items a change documents (`linkItemIds`,
from `list_items`). An article removed from the repo is not deleted from the
tracker by any tool: list it for the admin.

## 5. Record the sync

Write the version and date to `last-sync`:

```bash
echo "$(node -p "require('./package.json').version") $(date +%F)" > .claude/skills/help-docs/last-sync
```

Commit it **in the same commit** as the article changes the proposals were
built from, and only when the user asks for commits. The sync point is that
commit, so committing `last-sync` separately or before the articles would
make the next run see the tracker as edited.

## 6. Report

Short, for the user:

- pages proposed or drafted, one line each on what changed;
- tracker edits brought back into the repo, and pages only on the tracker;
- pages with an earlier proposal or unpublished admin edits;
- anything you weren't sure the code does, which the user should check.

When run as part of preparing a release, return this report to that skill.
