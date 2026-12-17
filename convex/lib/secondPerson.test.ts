import { describe, expect, it } from 'vitest'
import { secondPerson } from './secondPerson'

describe('secondPerson', () => {
  it('turns they, them and their round', () => {
    expect(
      secondPerson(
        "They only said they're thinking about it, so I'll offer to add it to their schedule and ask them.",
      ),
    ).toBe(
      "You only said you're thinking about it, so I'll offer to add it to your schedule and ask you.",
    )
  })

  it('fixes the verb after the user, he or she', () => {
    expect(secondPerson('since the user has asked repeatedly')).toBe(
      'since you have asked repeatedly',
    )
    expect(
      secondPerson("I'm noting the user hasn't answered my earlier offer"),
    ).toBe("I'm noting you haven't answered my earlier offer")
    expect(secondPerson('He usually eats late and she tries to train')).toBe(
      'You usually eat late and you try to train',
    )
    expect(secondPerson('he watches it and he is tired')).toBe(
      'you watch it and you are tired',
    )
  })

  it('turns possessives round', () => {
    expect(
      secondPerson("a rusk with coffee, his usual, and the user's plan"),
    ).toBe('a rusk with coffee, your usual, and your plan')
    expect(secondPerson('her sleep was short, so I told her')).toBe(
      'your sleep was short, so I told you',
    )
  })

  it('leaves words that only look like pronouns alone', () => {
    const text =
      'The theory is that the themed meal helps. Shepherd pie, other options and hers?'
    expect(secondPerson(text)).toBe(text)
  })

  it('keeps a verb that does not end in s', () => {
    expect(secondPerson('the person ate early')).toBe('you ate early')
  })
})
