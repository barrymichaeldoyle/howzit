import { v, type Infer } from 'convex/values'

// Permission to send what a person tells the coach to Anthropic. App Review
// guideline 5.1.2(i) wants it asked for before any of it is shared.

export const aiAnswer = v.union(v.literal('agreed'), v.literal('declined'))
export type AiAnswer = Infer<typeof aiAnswer>

export const aiConsent = v.object({
  // `asked` is an app that has the question and no answer yet.
  answer: v.union(aiAnswer, v.literal('asked')),
  at: v.number(),
})
type AiConsent = Infer<typeof aiConsent>

/** What someone reads when a message is held back for want of an answer. */
export const AI_CONSENT_NEEDED =
  'The coach needs your permission first. In the Howzit app, open Profile, then AI and your data.'

/**
 * Whether the coach's model may be sent this person's data. A profile with
 * nothing stored belongs to an app from before the question, which has no
 * way to answer it, so it carries on. The first launch of a newer app
 * marks it as asked, and from then on only a yes will do.
 */
export function aiAllowed(profile: { aiConsent?: AiConsent }): boolean {
  return (
    profile.aiConsent === undefined || profile.aiConsent.answer === 'agreed'
  )
}

/** Whether the app should put the question before anything else. */
export function needsAiAnswer(profile: { aiConsent?: AiConsent }): boolean {
  return profile.aiConsent === undefined || profile.aiConsent.answer === 'asked'
}
