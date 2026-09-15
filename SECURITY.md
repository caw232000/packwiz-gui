# Security policy

PackWiz GUI stores a GitHub personal access token on your computer and runs
Git and packwiz on your behalf, so security problems matter.

## Reporting a vulnerability

Please **do not open a public issue** for a security problem. Report it
privately through GitHub instead:

1. Open the repository's **Security** tab.
2. Click **Report a vulnerability**.

Include what you found, how to reproduce it, and the version you tested. The
conversation stays private until a fix is released, after which the report is
published as a security advisory - crediting you, if you would like.

## Supported versions

Only the latest release receives security fixes.

## Scope

In scope, for example:

- Reading or leaking the stored GitHub token
- Getting the app to run programs, open non-web links, or read or write files
  the user did not choose
- Running script in the app window, including through Modrinth project data

Out of scope:

- Vulnerabilities in packwiz, Git, Electron or GitHub themselves - please report
  those to the project concerned
- The Windows SmartScreen warning shown for the unsigned release

## How the token is protected

The token is encrypted with the operating system's credential protection
(Electron `safeStorage`, which uses DPAPI on Windows) and stored in the app's
user data folder. It is sent to GitHub as a per-command HTTP header, and is never
written into `.git/config` or shown in error messages.
