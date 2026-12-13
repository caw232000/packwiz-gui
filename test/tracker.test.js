import { describe, it, expect } from 'vitest'
import {
  TRACKER,
  TRACKER_DOCS,
  TRACKER_CHANGELOG,
  osName,
  reportUrl
} from '../src/shared/tracker.js'
import { safeExternalUrl } from '../src/shared/links.js'

describe('tracker links', () => {
  it('points at the project on the tracker, and passes the external link check', () => {
    expect(TRACKER).toBe('https://protracker.cwhit.net/p/packwiz-gui')
    for (const url of [TRACKER, TRACKER_DOCS, TRACKER_CHANGELOG, reportUrl({ version: '1.0.0' })]) {
      expect(safeExternalUrl(url), url).toBe(url)
    }
  })

  it('names the operating system from navigator.platform', () => {
    expect(osName('MacIntel')).toBe('macOS')
    expect(osName('Win32')).toBe('Windows')
    expect(osName('Linux x86_64')).toBe('Linux')
    expect(osName('')).toBe('unknown OS')
  })

  it('starts a bug report carrying the version and operating system', () => {
    const url = new URL(reportUrl({ version: '1.2.3', platform: 'Win32' }))
    expect(url.searchParams.get('type')).toBe('bug')
    expect(url.searchParams.get('details')).toBe('\n\nPackWiz GUI 1.2.3 on Windows')
    expect(url.search).not.toContain('+')
  })

  it('still opens the board without a version', () => {
    expect(reportUrl()).toBe(`${TRACKER}?type=bug`)
  })
})
