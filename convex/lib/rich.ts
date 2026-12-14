// What a coach reply carries besides plain words: a last line of quick
// answers, and bold marked with double asterisks. Both are written by the
// model, so both are read strictly and anything odd is shown as text.

/** The most quick answers shown under a reply. */
export const MAX_REPLIES = 4
const MAX_REPLY_CHARACTERS = 40

// A whole line in double square brackets, the last thing in the reply.
const TAIL = /\n?[ \t]*\[\[([^[\]\n]*)\]\][ \t]*$/

/**
 * Takes the quick answers off the end of a reply. The coach writes them as
 * a last line, `[[Yes | No | Not sure]]`. The line is always removed. The
 * answers are only kept when there are at least two sensible ones.
 */
export function splitReplies(raw: string): { text: string; replies: string[] } {
  const trimmed = raw.trimEnd()
  const tail = TAIL.exec(trimmed)
  if (tail === null) {
    return { text: trimmed, replies: [] }
  }
  const text = trimmed.slice(0, tail.index).trimEnd()
  const options = (tail[1] ?? '')
    .split('|')
    .map((option) => option.trim())
    .filter((option) => option !== '')
  const usable =
    text !== '' &&
    options.length >= 2 &&
    options.length <= MAX_REPLIES &&
    options.every((option) => option.length <= MAX_REPLY_CHARACTERS) &&
    new Set(options.map((option) => option.toLowerCase())).size ===
      options.length
  return { text, replies: usable ? options : [] }
}

/**
 * A reply as far as it has been written, without a quick-answer line that
 * is finished or still on its way, so brackets never flash up in the chat.
 */
export function hideReplies(partial: string): string {
  const at = partial.lastIndexOf('[[')
  if (at === -1) {
    // One bracket at the very end may be the start of the line.
    return partial.replace(/\n?[ \t]*\[$/, '')
  }
  const before = partial.slice(0, at)
  // Only a line of its own counts. Brackets inside a sentence are words.
  return /(^|\n)[ \t]*$/.test(before) ? before.trimEnd() : partial
}

/** A reply with the bold markers taken out, for anything that shows text as is. */
export function plainText(text: string): string {
  return text.replace(/\*\*(?=\S)([^*\n]+?)\*\*/g, '$1')
}
