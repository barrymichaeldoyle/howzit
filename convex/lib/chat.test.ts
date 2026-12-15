import { describe, expect, it } from 'vitest'
import { pleasantryReaction, reactionOf, waitingBehind } from './chat'

const user = { role: 'user', status: 'done' } as const
const reply = { role: 'assistant', status: 'done' } as const
const writing = { role: 'assistant', status: 'pending' } as const
const failed = { role: 'assistant', status: 'error' } as const

describe('waitingBehind', () => {
  it('is null when no reply is awaited', () => {
    expect(waitingBehind([])).toBeNull()
    expect(waitingBehind([user, reply])).toBeNull()
    expect(waitingBehind([user, failed, user])).toBeNull()
  })

  it('counts what was sent since the reply being written', () => {
    expect(waitingBehind([user, writing])).toBe(0)
    expect(waitingBehind([user, reply, user, writing, user, user])).toBe(2)
  })
})

describe('reactionOf', () => {
  it('finds a reply that is one emoji', () => {
    expect(reactionOf('\u{1F44D}')).toBe('\u{1F44D}')
    expect(reactionOf(' \u{1F4AA}\n')).toBe('\u{1F4AA}')
    // A heart with a variation selector, and a skin tone.
    expect(reactionOf('\u2764\uFE0F')).toBe('\u2764\uFE0F')
    expect(reactionOf('\u{1F44D}\u{1F3FD}')).toBe('\u{1F44D}\u{1F3FD}')
  })

  it('leaves words alone, with or without an emoji', () => {
    expect(reactionOf('')).toBeNull()
    expect(reactionOf('Ok')).toBeNull()
    expect(reactionOf('Saved.')).toBeNull()
    expect(reactionOf('Nice \u{1F44D}')).toBeNull()
    expect(reactionOf('\u{1F44D}'.repeat(6))).toBeNull()
  })
})

describe('pleasantryReaction', () => {
  it('turns a bare pleasantry into a reaction', () => {
    expect(pleasantryReaction("You're welcome, Barry.")).toBe('👍')
    expect(pleasantryReaction('You’re welcome! Enjoy the gym 💪')).toBe('👍')
    expect(pleasantryReaction('No worries. Have a great session!')).toBe('👍')
    expect(pleasantryReaction('Good night, Sam. Sleep well.')).toBe('🌙')
  })

  it('leaves a reply with content alone', () => {
    expect(pleasantryReaction("You're welcome. Protein is still low.")).toBe(
      null,
    )
    expect(pleasantryReaction('Enjoy the rest of your 1200 kcal')).toBe(null)
    expect(pleasantryReaction('Lunch is in.')).toBe(null)
    expect(pleasantryReaction("You're welcome? Did you eat?")).toBe(null)
    expect(pleasantryReaction('')).toBe(null)
  })
})
