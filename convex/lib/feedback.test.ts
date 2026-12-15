import { describe, expect, it } from 'vitest'
import {
  feedbackBody,
  feedbackProblem,
  feedbackSubject,
  isEmail,
} from './feedback'

describe('feedbackProblem', () => {
  it('needs some words, and not too many', () => {
    expect(feedbackProblem('  ')).toBe('Write a few words first')
    expect(feedbackProblem('x'.repeat(4001))).toMatch(/under 4,000/)
    expect(feedbackProblem('Love the rings')).toBe(null)
  })
})

describe('isEmail', () => {
  it('accepts an address and refuses header tricks', () => {
    expect(isEmail('sam@example.com')).toBe(true)
    expect(isEmail('sam@example')).toBe(false)
    expect(isEmail('a@b.com, c@d.com')).toBe(false)
    expect(isEmail('Sam <sam@example.com>')).toBe(false)
  })
})

describe('the email', () => {
  const mail = {
    kind: 'problem' as const,
    text: 'The scanner will not read barcodes on curved tins, which happens a lot\nSecond line',
    replyTo: 'sam@example.com',
    app: '1.2.0 (11), iOS 26.1',
    sentAt: Date.UTC(2026, 11, 15, 9, 30),
  }

  it('has the first line as the subject', () => {
    expect(feedbackSubject(mail)).toBe(
      'Howzit problem: The scanner will not read barcodes on curved tins, which…',
    )
  })

  it('carries the reply address and app details below the message', () => {
    expect(feedbackBody(mail)).toContain('Reply to: sam@example.com')
    expect(feedbackBody(mail)).toContain('App: 1.2.0 (11), iOS 26.1')
    expect(feedbackBody({ ...mail, replyTo: undefined })).toContain(
      'Reply to: not given',
    )
  })
})
