# Setting up GitHub

GitHub is where your pack lives online, and where packwiz-installer downloads it from. Setup happens once per pack, on the **GitHub & Branches** tab, which walks you through each step.

You need **Git** installed on your computer, and a free GitHub account.

## 1. Start tracking the pack

If the pack folder is not a Git repository yet, choose **Initialize Git Repository** to make it one.

## 2. Say who you are

Every change you push is labelled with a name and email. The app saves these for this pack only; it does not change your Git settings elsewhere.

If the repository is public, this email is public too. GitHub gives you a private "noreply" address in its email settings you can use instead.

## 3. Link a GitHub repository

Create an empty repository on GitHub, then paste its address, such as `https://github.com/you/my-modpack`.

Only `https://` addresses work. SSH addresses (`git@github.com:...`) are not supported by the app's sign-in.

**Public or private?** To let players install with packwiz-installer, the repository must be **public**. A private repository's files cannot be downloaded without signing in.

## 4. Add a token

The first time you push, GitHub asks for a **personal access token**, which the app uses instead of your password.

1. Open GitHub's token page from the prompt.
2. Create a **fine-grained personal access token**.
3. Give it access to your modpack repository.
4. Under **Repository permissions**, set **Contents** and **Pull requests** to **Read and write**.
5. Paste it into the app and choose **Save & Retry**.

The token is encrypted with your operating system's keychain, and never written into the repository. **Forget** on the GitHub tab removes it from this computer.

Tokens expire. When yours does, the app asks for a new one the next time it needs it.
