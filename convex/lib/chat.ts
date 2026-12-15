// People send in bursts: three set reports in a minute at the gym, or a
// correction straight after a log. A message sent while a reply is being
// written waits its turn instead of being refused.

/** How many messages may wait behind a reply that is still being written. */
export const MAX_WAITING = 5

type Row = { role: 'user' | 'assistant'; status: 'pending' | 'done' | 'error' }

/**
 * How many messages the person has sent since the reply now being written,
 * or null when no reply is awaited. `messages` is oldest first.
 */
export function waitingBehind(messages: readonly Row[]): number | null {
  const last = messages.findLastIndex((message) => message.role === 'assistant')
  if (last === -1 || messages[last]?.status !== 'pending') {
    return null
  }
  return messages.length - 1 - last
}

const REACTION_UNITS = 8

/**
 * The emoji when a reply is one emoji and nothing else, or null. The coach
 * answers that way when a message needs no reply, and the chat draws it as
 * a reaction on the person's message instead of a bubble. Checked by code
 * point so it does not depend on the engine's Unicode property tables.
 */
export function reactionOf(text: string): string | null {
  const trimmed = text.trim()
  if (trimmed === '' || trimmed.length > REACTION_UNITS) {
    return null
  }
  const pictures = [...trimmed].every((character) => {
    const point = character.codePointAt(0) ?? 0
    // Arrows and upwards, plus the joiner and the variation selector that
    // build one emoji out of several code points.
    return point >= 0x2190 || point === 0x200d
  })
  return pictures ? trimmed : null
}

// Sentences that answer a message which needed no answer. The quick model
// is told to react with an emoji instead, and now and then writes one of
// these anyway, so code catches it. A sentence may end with a first name.
const PLEASANTRY =
  /^(?:you'?re (?:very |most )?welcome|no (?:problem|worries)|any ?time|my pleasure|happy to help|glad (?:i could|to|that|it) help(?:s|ed)?|enjoy (?:it|the|your)\b[^.!?\d]{0,30}|have (?:a|an) (?:good|great|nice|lovely)\b[^.!?\d]{0,30}|good ?night|sleep well|nice one|sounds good|cheers)(?:,? [A-Z][a-z]+)?$/i

/**
 * The emoji to show instead of a reply that is only pleasantries, such as
 * "You're welcome, Barry.", or null when the reply says anything else.
 */
export function pleasantryReaction(text: string): string | null {
  const sentences = text
    .replaceAll('’', "'")
    // An emoji at the end is part of the pleasantry, not more content.
    .replaceAll(/\p{Extended_Pictographic}|\u{FE0F}|\u{200D}/gu, '')
    .split(/[.!]+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence !== '')
  if (sentences.length === 0 || sentences.length > 3) {
    return null
  }
  if (!sentences.every((sentence) => PLEASANTRY.test(sentence))) {
    return null
  }
  return sentences.some((sentence) => /night|sleep/i.test(sentence))
    ? '🌙'
    : '👍'
}
