import { describe, expect, it } from 'vitest'
import { TOOLS } from './coach'
import {
  ASSISTANT_TOOLS,
  assistantNote,
  countedNotes,
  forAssistant,
  localClock,
} from './assistant'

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

describe('assistantNote', () => {
  it('says what a tool did, in words for the person', () => {
    expect(
      assistantNote('log_lift', 'Saved: Leg press, 3 x 10 at 60 kg.'),
    ).toBe('Recorded Leg press')
    expect(assistantNote('delete_workout', 'Workout deleted.')).toBe(
      'Removed a workout',
    )
  })

  it('says nothing when nothing changed or a card shows it', () => {
    expect(assistantNote('delete_workout', 'No workout with id x.')).toBeNull()
    expect(assistantNote('log_food', 'Logged as [x].')).toBeNull()
    expect(
      assistantNote('complete_plan', 'Ticked off and logged. 1 left.'),
    ).toBeNull()
  })
})

describe('countedNotes', () => {
  it('counts repeats', () => {
    expect(
      countedNotes(['Removed a workout', 'Saved a food', 'Removed a workout']),
    ).toEqual(['Removed a workout (2)', 'Saved a food'])
  })
})
