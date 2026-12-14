import { describe, expect, it } from 'vitest'
import { hideReplies, plainText, splitReplies } from './rich'

describe('splitReplies', () => {
  it('takes the answers off the last line', () => {
    expect(
      splitReplies('Was that the large one?\n[[Yes, large | No, regular]]'),
    ).toEqual({
      text: 'Was that the large one?',
      replies: ['Yes, large', 'No, regular'],
    })
  })

  it('leaves a reply without the line alone', () => {
    expect(splitReplies('Logged. ')).toEqual({ text: 'Logged.', replies: [] })
  })

  it('removes the line but offers nothing when the answers are no use', () => {
    const none = { text: 'Which one?', replies: [] }
    expect(splitReplies('Which one?\n[[Only one]]')).toEqual(none)
    expect(splitReplies('Which one?\n[[A | B | C | D | E]]')).toEqual(none)
    expect(splitReplies('Which one?\n[[Yes | yes]]')).toEqual(none)
    expect(splitReplies(`Which one?\n[[Yes | ${'x'.repeat(41)}]]`)).toEqual(
      none,
    )
  })

  it('does not read brackets in the middle of a reply', () => {
    const text = 'Type [[like this]] to link.\nThen save.'
    expect(splitReplies(text)).toEqual({ text, replies: [] })
  })

  it('offers nothing when the line is all there is', () => {
    expect(splitReplies('[[Yes | No]]')).toEqual({ text: '', replies: [] })
  })
})

describe('hideReplies', () => {
  it('hides the line while it is being written', () => {
    expect(hideReplies('Large or regular?\n[[Lar')).toBe('Large or regular?')
    expect(hideReplies('Large or regular?\n[')).toBe('Large or regular?')
    expect(hideReplies('Large or regular?\n[[Large | Regular]]')).toBe(
      'Large or regular?',
    )
  })

  it('leaves ordinary text alone', () => {
    expect(hideReplies('Logged: two eggs')).toBe('Logged: two eggs')
    expect(hideReplies('Type [[like this')).toBe('Type [[like this')
  })
})

describe('plainText', () => {
  it('takes out bold markers and keeps the words', () => {
    expect(plainText('That is **68 of 135 g** protein.')).toBe(
      'That is 68 of 135 g protein.',
    )
    expect(plainText('2 ** 3 is 8')).toBe('2 ** 3 is 8')
  })
})
