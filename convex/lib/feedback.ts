import { v, type Infer } from 'convex/values'

// Feedback sent from Profile. It goes to the team's inbox straight away,
// with the person's email as the reply address when they chose to add it.

export const feedbackKind = v.union(
  v.literal('idea'),
  v.literal('problem'),
  v.literal('other'),
)
export type FeedbackKind = Infer<typeof feedbackKind>

export const MAX_FEEDBACK_CHARS = 4000
// Enough for anyone with a lot to say. More looks like a stuck button.
export const MAX_FEEDBACK_PER_DAY = 10

const KIND_LABELS: Record<FeedbackKind, string> = {
  idea: 'Idea',
  problem: 'Problem',
  other: 'Feedback',
}

// A loose check: Clerk already verified the address. This only stops a
// stray value from becoming a reply-to header.
const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/

/** The message, trimmed, or a reason it cannot be sent. */
export function feedbackProblem(text: string): string | null {
  const trimmed = text.trim()
  if (trimmed === '') {
    return 'Write a few words first'
  }
  if (trimmed.length > MAX_FEEDBACK_CHARS) {
    return `Keep it under ${MAX_FEEDBACK_CHARS.toLocaleString('en-GB')} characters`
  }
  return null
}

export function isEmail(text: string): boolean {
  return text.length <= 254 && EMAIL.test(text)
}

export type FeedbackMail = {
  kind: FeedbackKind
  text: string
  replyTo?: string | undefined
  app?: string | undefined
  sentAt: number
}

export function feedbackSubject(mail: FeedbackMail): string {
  const first = mail.text.trim().split('\n')[0] ?? ''
  const short = first.length > 60 ? `${first.slice(0, 57).trimEnd()}…` : first
  return `Howzit ${KIND_LABELS[mail.kind].toLowerCase()}: ${short}`
}

export function feedbackBody(mail: FeedbackMail): string {
  return [
    mail.text.trim(),
    '',
    '---',
    `Kind: ${KIND_LABELS[mail.kind]}`,
    `Reply to: ${mail.replyTo ?? 'not given, so no reply is possible'}`,
    `App: ${mail.app ?? 'unknown'}`,
    `Sent: ${new Date(mail.sentAt).toISOString()}`,
  ].join('\n')
}
