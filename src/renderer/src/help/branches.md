# Branches: testing before release

A branch is a separate line of changes. Players use your main branch; a second branch, such as `test`, lets you try a new loadout without touching what they get.

## Creating and switching

The branch name under **Pending Changes** opens the branch menu. From there you can:

- **Switch** to another branch. Changes you have not pushed yet move with you.
- **Create** a new branch from the one you are on.
- **Delete** a branch you no longer need, optionally on GitHub too. If it has work that was never merged anywhere, the app warns you before throwing it away.

Pushing always pushes the branch you are on.

## Testing with a few players

Point your testers at the test branch instead of main. See [Getting the pack to players](help:distributing): the pack link can be copied for any branch. Everyone else stays on main and sees nothing until you promote the changes.

## Promoting a branch

When the test branch is ready, **Promote a branch** moves its changes into main. There are two ways:

- **Merge and push**: combines the branches on your computer and pushes the result straight away. Push your pending changes first.
- **Open pull request**: asks GitHub to combine them, so the changes can be reviewed there before they reach main. Both branches must already be pushed to GitHub, and your token needs **Pull requests** access.

If the two branches changed the same thing in different ways, merging stops and nothing is changed. See [Pushing and pulling](help:pushing-and-pulling).
