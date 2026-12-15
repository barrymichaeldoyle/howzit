import { describe, expect, it } from 'vitest'
import { TOOLS } from './coach'
import { ASSISTANT_TOOLS, forAssistant, localClock } from './assistant'

describe('localClock', () => {
  const at = Date.parse('2026-12-11T23:30:00Z')

  it('reads UTC without an offset', () => {
    expect(localClock(at, null)).toEqual({
      day: '2026-12-11',
      localTime: '23:30',
    })
  })

  it('moves to the next day east of UTC', () => {
    expect(localClock(at, 120)).toEqual({
      day: '2026-12-12',
      localTime: '01:30',
    })
  })

  it('stays behind west of UTC', () => {
    expect(localClock(at, -300)).toEqual({
      day: '2026-12-11',
      localTime: '18:30',
    })
  })
})

describe('ASSISTANT_TOOLS', () => {
  it('names only tools the coach has', () => {
    const names = new Set(TOOLS.map((tool) => tool.name))
    for (const name of Object.keys(ASSISTANT_TOOLS)) {
      expect(names).toContain(name)
    }
  })
})

describe('forAssistant', () => {
  it('points at get_context instead of the coach’s context block', () => {
    expect(forAssistant('The id from <context>.')).toBe(
      'The id from get_context.',
    )
  })
})
