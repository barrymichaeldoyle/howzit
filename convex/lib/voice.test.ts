import { describe, expect, it } from 'vitest'
import { oneUnit, tellsIn, undash } from './voice'

describe('tellsIn', () => {
  it('catches stock reassurance and verdicts', () => {
    expect(
      tellsIn(
        "You slept 7 h 23 min, so you're well recovered. Broken nights with a baby are normal, and this one held up.",
      ),
    ).toEqual(['a verdict', 'a figure described as if it acted'])
    expect(tellsIn("It's nothing to worry about.")).toEqual(['a reassurance'])
    expect(
      tellsIn('About 7 h 20 min. HRV 133 ms, up on your last nights.'),
    ).toEqual([])
  })

  it('passes a plain reply', () => {
    expect(
      tellsIn('Logged your yoghurt. You have **62 g protein** to go.'),
    ).toEqual([])
    expect(tellsIn('Your shake has been logged.')).toEqual([])
    expect(tellsIn('It is in range for today.')).toEqual([])
    expect(tellsIn("You're in a good spot for the day.")).toEqual([])
    expect(tellsIn('Your HRV is in line with the night before.')).toEqual([])
    expect(
      tellsIn('Put an ice pack in the bag to keep your lunch cold.'),
    ).toEqual([])
    expect(tellsIn('Sorted by day, here is your week:')).toEqual([])
    expect(tellsIn('Sorted\nby day, here is your week:')).toEqual([])
    expect(
      tellsIn('If the chicken is in too, cook it for another 15 minutes.'),
    ).toEqual([])
    expect(tellsIn('Once the pasta is in, set a timer.')).toEqual([])
  })

  it('catches clipped confirmations of a log', () => {
    for (const text of [
      "Shake's in.",
      "Shake's in with the 1.5 scoops and full cream milk.",
      'Lunch is in. You have 84 g protein to go.',
      'Eggs and toast are in.',
      "Done, it's in.",
      'Done and dusted.',
      'Locked in.',
      'Sorted.',
      'Sorted',
      'All sorted',
      'Sorted\nYou have 40 g protein to go.',
      'In the bag.',
      'If you want more, say so. Lunch is in too.',
      "Shake's in too.",
      'Lunch is in now.',
      'Nailed it, that is your lunch.',
    ]) {
      expect(tellsIn(text)).toEqual(['a clipped confirmation'])
    }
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

describe('oneUnit', () => {
  it('drops the other unit in brackets after theirs', () => {
    expect(
      oneUnit('you averaged about 2055 kcal (8600 kJ), roughly', 'kcal'),
    ).toBe('you averaged about 2055 kcal, roughly')
    expect(oneUnit('**574 kcal** (2400 kJ) so far', 'kcal')).toBe(
      '**574 kcal** so far',
    )
    expect(oneUnit('That is 1500 kJ (about 360 kcal).', 'kJ')).toBe(
      'That is 1500 kJ.',
    )
  })

  it('keeps theirs when the other comes first', () => {
    expect(oneUnit('The label says 1500 kJ (360 kcal).', 'kcal')).toBe(
      'The label says 360 kcal.',
    )
  })

  it('leaves text in their unit alone', () => {
    const text = 'About 450 kcal (a big bowl) and 22 g protein (a lot).'
    expect(oneUnit(text, 'kcal')).toBe(text)
  })

  it('turns a figure in the other unit into theirs', () => {
    expect(oneUnit('8 g fibre for about 60 kcal', 'kJ')).toBe(
      '8 g fibre for about 250 kJ',
    )
    expect(
      oneUnit("it's about 350 kcal and 44 g protein, not 450 kcal.", 'kJ'),
    ).toBe("it's about 1460 kJ and 44 g protein, not 1880 kJ.")
    expect(oneUnit('a bag is 1,400 kJ, a handful 300 to 400 kJ', 'kcal')).toBe(
      'a bag is 335 kcal, a handful 70 to 95 kcal',
    )
  })
})

describe('working in a reply', () => {
  it('catches sums and thinking out loud', () => {
    expect(
      tellsIn('Average: (8600+8300+8900)/3 = 8600 kJ, slightly under.'),
    ).toEqual(['the working shown'])
    expect(tellsIn('Let me work from the days in your log.')).toEqual([
      'thinking out loud',
    ])
  })

  it('leaves plain figures and ranges alone', () => {
    expect(tellsIn('3 x 10 at 60 kg, then 2 to 4 servings.')).toEqual([])
    expect(tellsIn('You averaged about 8600 kJ, 1/2 a cup of oats.')).toEqual(
      [],
    )
  })
})

describe('grading and fence-sitting', () => {
  it('catches the phrases from a real reply', () => {
    expect(tellsIn('Yes, low fat milk is the better pick here.')).toEqual([
      'a grade instead of advice',
    ])
    expect(
      tellsIn(
        'Both are fine for a day when protein is the priority, so it comes down to which you would rather have.',
      ),
    ).toEqual(['sitting on the fence'])
  })

  it('leaves plain advice alone', () => {
    expect(
      tellsIn(
        "Go for it. With low fat milk it's about 240 kcal and 32 g protein.",
      ),
    ).toEqual([])
    expect(tellsIn('Pick up some eggs on the way home.')).toEqual([])
  })
})
