import { app, safeStorage } from 'electron'
import fs from 'fs'
import path from 'path'

/**
 * GitHub PAT storage.
 *
 * The token used to live in the origin URL inside .git/config, in plaintext.
 * That leaks it to anyone who reads the repo folder, to `git remote -v`, and
 * into git's own error output. Instead the token is encrypted at rest with the
 * OS keychain (DPAPI on Windows, Keychain on macOS, libsecret on Linux) and the
 * remote URL is kept clean.
 */

const tokenFile = () => path.join(app.getPath('userData'), 'github-token.bin')

export function isEncryptionAvailable() {
  try {
    return safeStorage.isEncryptionAvailable()
  } catch {
    return false
  }
}

export function saveToken(token) {
  if (!token) return { success: false, error: 'No token supplied.' }
  if (!isEncryptionAvailable()) {
    return {
      success: false,
      error:
        'This system has no OS-level encryption available, so the token cannot be stored safely.'
    }
  }
  try {
    fs.writeFileSync(tokenFile(), safeStorage.encryptString(token), { mode: 0o600 })
    return { success: true }
  } catch (err) {
    return { success: false, error: err.message }
  }
}

export function loadToken() {
  try {
    const file = tokenFile()
    if (!fs.existsSync(file)) return null
    if (!isEncryptionAvailable()) return null
    const value = safeStorage.decryptString(fs.readFileSync(file))
    return value || null
  } catch {
    // A token encrypted under a different OS user or machine will not decrypt.
    return null
  }
}

export function clearToken() {
  try {
    fs.rmSync(tokenFile(), { force: true })
    return { success: true }
  } catch (err) {
    return { success: false, error: err.message }
  }
}

export function hasToken() {
  // A file that no longer decrypts - another OS user, a restored backup, a new
  // machine - is not a usable token, so do not claim one is saved.
  return loadToken() !== null
}

// Pure helpers live in redaction.js so they can be tested without Electron.
export { redact, cleanUrl, authArgs } from './redaction'
