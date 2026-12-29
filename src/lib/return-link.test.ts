import { describe, expect, it } from 'vitest'
import { openingPath } from './return-link'

describe('openingPath', () => {
  it('stays put when Garmin returns to the open app', () => {
    expect(openingPath('howzit://garmin?result=connected', false)).toBeNull()
    expect(openingPath('howzit:///garmin?result=failed', false)).toBeNull()
    expect(openingPath('/garmin?result=connected', false)).toBeNull()
  })

  it('opens the Garmin screen when the app had been closed', () => {
    expect(openingPath('howzit://garmin?result=connected', true)).toBe(
      '/profile/garmin',
    )
  })

  it('leaves every other link alone', () => {
    for (const path of ['/', 'howzit://coach', '/profile/garmin', '']) {
      expect(openingPath(path, false)).toBe(path)
      expect(openingPath(path, true)).toBe(path)
    }
  })
})
