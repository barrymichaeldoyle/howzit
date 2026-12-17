import { describe, expect, it } from 'vitest'
import { isLater, laterQuestion, lifestyleLines } from './person'

describe('lifestyleLines', () => {
  it('says nothing when nothing was answered', () => {
    expect(lifestyleLines({})).toEqual([])
  })

  it('gives sleep with the reason in their words', () => {
    expect(
      lifestyleLines({ sleep: 'broken', sleepNotes: 'Newborn, up every 3 h' }),
    ).toEqual([
      'Sleep: usually sleeps short or broken nights. In their words: Newborn, up every 3 h',
    ])
  })

  it('puts drinking and smoking on one line', () => {
    expect(
      lifestyleLines({
        alcohol: 'weekly',
        smoking: 'quit',
        habitNotes: 'Beers at the weekend',
      }),
    ).toEqual([
      'Drinking and smoking: drinks most weeks, quit smoking or vaping recently. In their words: Beers at the weekend',
    ])
    expect(lifestyleLines({ alcohol: 'none' })).toEqual([
      'Drinking and smoking: does not drink.',
    ])
  })
})

describe('laterQuestion', () => {
  const today = '2026-12-17'

  it('starts with what they usually eat', () => {
    expect(laterQuestion({}, today)).toBe('usual')
  })

  it('goes on in order past what was asked', () => {
    expect(laterQuestion({ laterAsked: ['usual'] }, today)).toBe('moves')
    expect(laterQuestion({ laterAsked: ['usual', 'moves'] }, today)).toBe(
      'sleep',
    )
  })

  it('skips what is already on the profile', () => {
    expect(
      laterQuestion({ laterAsked: ['usual'], moves: 'Padel' }, today),
    ).toBe('sleep')
    expect(
      laterQuestion(
        { laterAsked: ['usual', 'moves'], sleep: 'fine', smoking: 'no' },
        today,
      ),
    ).toBeNull()
  })

  it('counts the old onboarding questions as asked', () => {
    expect(
      laterQuestion(
        { laterAsked: ['usual', 'moves'], lifestyleAsked: true },
        today,
      ),
    ).toBeNull()
  })

  it('waits a day after "Not now"', () => {
    expect(laterQuestion({ laterSnoozed: today }, today)).toBeNull()
    expect(laterQuestion({ laterSnoozed: '2026-12-16' }, today)).toBe('usual')
  })
})

describe('isLater', () => {
  it('knows the questions', () => {
    expect(isLater('sleep')).toBe(true)
    expect(isLater('summary')).toBe(false)
    expect(isLater(undefined)).toBe(false)
  })
})
