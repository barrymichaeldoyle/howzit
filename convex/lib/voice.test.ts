import { describe, expect, it } from 'vitest'
import { tellsIn, undash } from './voice'

describe('tellsIn', () => {
  it('passes a plain reply', () => {
    expect(
      tellsIn("Yoghurt's in. **62 g protein** to go, so dinner can carry it."),
    ).toEqual([])
  })

  it('names what gives a reply away', () => {
    expect(
      tellsIn(
        'Great choice! Greek yoghurt is packed with protein — keep it up!',
      ),
    ).toEqual([
      'a dash',
      'an opener that reacts to the message',
      'praise',
      'a pep talk',
      'marketing words',
      'more than one exclamation mark',
    ])
  })

  it('allows one exclamation mark for a milestone', () => {
    expect(tellsIn('Fifty days logged!')).toEqual([])
  })
})

describe('undash', () => {
  it('turns a range into words', () => {
    expect(undash('Aim for 2150–2600 kcal')).toBe('Aim for 2150 to 2600 kcal')
  })

  it('turns a clause dash into a comma', () => {
    expect(undash('Lunch is in — dinner can carry the rest.')).toBe(
      'Lunch is in, dinner can carry the rest.',
    )
  })

  it('leaves ordinary hyphens alone', () => {
    expect(undash('A low-fat yoghurt, 10-12 reps')).toBe(
      'A low-fat yoghurt, 10-12 reps',
    )
  })
})
