import { describe, expect, it } from 'vitest'
import { onlyPronounsChanged, secondPerson } from './secondPerson'

describe('secondPerson', () => {
  it('fixes the verb after the user or the person', () => {
    expect(secondPerson('since the user has asked repeatedly')).toBe(
      'since you have asked repeatedly',
    )
    expect(
      secondPerson("I'm noting the user hasn't answered my earlier offer"),
    ).toBe("I'm noting you haven't answered my earlier offer")
    expect(secondPerson('The person usually watches it')).toBe(
      'You usually watch it',
    )
    expect(secondPerson('the person ate early')).toBe('you ate early')
  })

  it('turns the possessive round', () => {
    expect(secondPerson("a rusk with coffee and the user's plan")).toBe(
      'a rusk with coffee and your plan',
    )
  })

  // These were all wrong when every "they" and "she" became "you".
  it('leaves pronouns that may mean something else alone', () => {
    for (const text of [
      'Eggs are cheap and they keep well, so they suit a busy week.',
      'Their wife cooks most nights, and she tends to make pasta.',
      'Lentils are a good pick because they have plenty of fibre.',
      'His usual is a rusk with coffee.',
    ]) {
      expect(secondPerson(text)).toBe(text)
    }
  })
})

describe('onlyPronounsChanged', () => {
  const before =
    'They had eggs, and they keep well.\n\nTheir protein is at 40 g.'

  it('accepts a pronoun swap', () => {
    expect(
      onlyPronounsChanged(
        before,
        'You had eggs, and they keep well.\n\nYour protein is at 40 g.',
      ),
    ).toBe(true)
  })

  it('turns down a rewrite that says more or less', () => {
    expect(onlyPronounsChanged(before, 'You had eggs.')).toBe(false)
    expect(onlyPronounsChanged(before, '')).toBe(false)
    expect(
      onlyPronounsChanged(
        before,
        `${before} Here is the rewritten text with your pronouns fixed for you.`,
      ),
    ).toBe(false)
  })

  it('turns down a rewrite that merges paragraphs', () => {
    expect(
      onlyPronounsChanged(
        before,
        'You had eggs, and they keep well. Your protein is at 40 g.',
      ),
    ).toBe(false)
  })
})
