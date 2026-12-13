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
