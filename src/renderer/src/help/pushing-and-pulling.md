# Pushing and pulling

Your changes stay on your computer until you push them. Players, and anyone else working on the pack, only see what is on GitHub.

## Pending changes

The GitHub tab lists every file that has changed since your last push, and which branch you are on.

## Bumping the version

The version buttons raise the pack's version as a **patch** (`1.2.3` to `1.2.4`), **minor** (`1.3.0`) or **major** (`2.0.0`) change. The version is saved into `pack.toml` and goes out with your next push.

They need a version made of three numbers, such as `1.2.3`. Anything else can be changed in Settings.

## Pushing

Write a short **commit summary** saying what changed, such as "Add Sodium, update JEI", then push.

A push publishes **every changed file in the pack folder**. If any look like secrets, such as `.env`, keys or credential files, the app stops and asks first. If they should stay private, cancel and list them in a `.gitignore` file.

## Pulling

**Pull** brings in changes pushed from somewhere else, such as another computer or someone else working on the pack. If you have your own changes that are not pushed yet, they are kept and placed after the ones you pulled.

If GitHub has changes you do not have, pushing is refused and the app offers **Pull & Sync** first.

## When changes collide

If a pull or merge would change the same part of a file in two different ways, the app cannot combine them. It stops and puts everything back exactly as it was, rather than leaving the pack half-merged. Sorting that out needs Git itself or a tool such as GitHub Desktop.
