import { describe, expect, it } from 'vitest'
import {
  GATHER_MS,
  isApnsToken,
  isDeadToken,
  mightBeToday,
  pushDelay,
  SPACING_MS,
  STUCK_MS,
  topicFor,
} from './widgetPush'

const NOW = Date.parse('2026-12-11T10:00:00Z')

describe('isApnsToken', () => {
  it('takes 32 bytes of lower-case hex', () => {
    expect(isApnsToken('ab'.repeat(32))).toBe(true)
  })

  it('turns away short, upper-case and non-hex tokens', () => {
    expect(isApnsToken('ab'.repeat(10))).toBe(false)
    expect(isApnsToken('AB'.repeat(32))).toBe(false)
    expect(isApnsToken('zz'.repeat(32))).toBe(false)
  })
})

describe('topicFor', () => {
  it('uses the phone app or the watch app identifier', () => {
    expect(topicFor('phone')).toBe('health.howzit.app.push-type.widgets')
    expect(topicFor('watch')).toBe(
      'health.howzit.app.watchkitapp.push-type.widgets',
    )
  })
})

describe('mightBeToday', () => {
  it('takes the UTC day and the days either side', () => {
    expect(mightBeToday('2026-12-10', NOW)).toBe(true)
    expect(mightBeToday('2026-12-11', NOW)).toBe(true)
    expect(mightBeToday('2026-12-12', NOW)).toBe(true)
  })

  it('skips days further away and nonsense', () => {
    expect(mightBeToday('2026-12-09', NOW)).toBe(false)
    expect(mightBeToday('2026-12-13', NOW)).toBe(false)
    expect(mightBeToday('soon', NOW)).toBe(false)
  })
})

describe('pushDelay', () => {
  it('does nothing without tokens', () => {
    expect(pushDelay([], NOW)).toBeNull()
  })

  it('waits a moment to gather a burst of edits', () => {
    expect(pushDelay([{}], NOW)).toBe(GATHER_MS)
  })

  it('leaves it to a push already waiting', () => {
    expect(pushDelay([{ queuedAt: NOW - 1000 }], NOW)).toBeNull()
  })

  it('stops waiting on a push that never went out', () => {
    expect(pushDelay([{ queuedAt: NOW - STUCK_MS - 1 }], NOW)).toBe(GATHER_MS)
  })

  it('spaces pushes out after a recent one', () => {
    expect(pushDelay([{ sentAt: NOW - 10_000 }], NOW)).toBe(SPACING_MS - 10_000)
  })
})

describe('isDeadToken', () => {
  it('drops tokens APNs says are gone or wrong', () => {
    expect(isDeadToken(410, 'Unregistered')).toBe(true)
    expect(isDeadToken(400, 'BadDeviceToken')).toBe(true)
  })

  it('keeps tokens after other failures', () => {
    expect(isDeadToken(429, 'TooManyRequests')).toBe(false)
    expect(isDeadToken(403, 'ExpiredProviderToken')).toBe(false)
  })
})
