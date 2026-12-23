import { describe, expect, it } from 'vitest'
import {
  isPushToken,
  isUtcOffset,
  localHour,
  nudgeDue,
  replyPreview,
} from './push'

const SAST = 120
const at = (iso: string) => new Date(iso).getTime()

describe('isPushToken', () => {
  it('accepts Expo tokens only', () => {
    expect(isPushToken('ExponentPushToken[abc-DEF_123]')).toBe(true)
    expect(isPushToken('ExpoPushToken[abc]')).toBe(true)
    expect(isPushToken('abc')).toBe(false)
    expect(isPushToken(`ExpoPushToken[${'a'.repeat(300)}]`)).toBe(false)
  })
})

describe('isUtcOffset', () => {
  it('covers real timezones', () => {
    expect(isUtcOffset(120)).toBe(true)
    expect(isUtcOffset(-720)).toBe(true)
    expect(isUtcOffset(900)).toBe(false)
    expect(isUtcOffset(1.5)).toBe(false)
  })
})

describe('localHour', () => {
  it('shifts by the offset, across midnight both ways', () => {
    expect(localHour(at('2026-12-11T16:20:00Z'), SAST)).toBe(18)
    expect(localHour(at('2026-12-11T23:00:00Z'), SAST)).toBe(1)
    expect(localHour(at('2026-12-11T02:00:00Z'), -300)).toBe(21)
    expect(localHour(at('2026-12-11T12:45:00Z'), 330)).toBe(18)
  })
})

describe('nudgeDue', () => {
  const seenAt = at('2026-12-04T07:00:00Z')
  const due = (now: string, nudgedAt?: string) =>
    nudgeDue({
      now: at(now),
      seenAt,
      utcOffsetMinutes: SAST,
      ...(nudgedAt === undefined ? {} : { nudgedAt: at(nudgedAt) }),
    })

  it('fires at 18:00 local a week after the app was last open', () => {
    expect(due('2026-12-11T16:00:00Z')).toBe(true)
    expect(due('2026-12-11T15:00:00Z')).toBe(false)
    expect(due('2026-12-11T17:00:00Z')).toBe(false)
  })

  it('stays quiet on the days in between and after the last one', () => {
    expect(due('2026-12-10T16:00:00Z')).toBe(false)
    expect(due('2026-12-12T16:00:00Z')).toBe(false)
    expect(due('2026-12-14T16:00:00Z')).toBe(true)
    expect(due('2027-01-03T16:00:00Z')).toBe(true)
    expect(due('2027-01-04T16:00:00Z')).toBe(false)
    expect(due('2027-02-04T16:00:00Z')).toBe(false)
  })

  it('does not fire twice on one day', () => {
    expect(due('2026-12-11T16:30:00Z', '2026-12-11T16:00:00Z')).toBe(false)
  })
})

describe('replyPreview', () => {
  it('takes out what only the chat can draw', () => {
    expect(
      replyPreview(
        "Logged your yoghurt.\n\nYou've got **62 g protein** to go.\n> Have eggs",
      ),
    ).toBe("Logged your yoghurt.\nYou've got 62 g protein to go.\nHave eggs")
    expect(replyPreview('👍')).toBe('👍')
  })

  it('cuts a long reply at a word', () => {
    const said = replyPreview('protein '.repeat(100))
    expect(said.length).toBeLessThanOrEqual(241)
    expect(said.endsWith('protein…')).toBe(true)
  })
})
