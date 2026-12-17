// The thinking summary is written by a separate model that talks about the
// person in the third person, whatever the coach is told. The person reads
// it, so it is turned round to "you".
//
// While it streams, only "the user" and "the person" are swapped, since
// they can mean nobody else. "They", "she" and "his" can just as well be
// the eggs or the person's wife, and a word swap turned "eggs keep well,
// so they suit a busy week" into "you suit a busy week". Once the reply is
// done, a model that can tell who each word means rewrites the whole of it,
// see `VOICE_REWRITE`.

const VERBS: Record<string, string> = {
  is: 'are',
  "isn't": "aren't",
  was: 'were',
  "wasn't": "weren't",
  has: 'have',
  "hasn't": "haven't",
  does: 'do',
  "doesn't": "don't",
}

// Words after a singular subject that end in s but are not verbs.
const NOT_VERBS = new Set(['always', 'sometimes', 'perhaps', 'thus', 'us'])

/** "asks" to "ask", "tries" to "try", "watches" to "watch". */
function plainVerb(word: string): string {
  const known = VERBS[word.toLowerCase()]
  if (known !== undefined) {
    return known
  }
  if (
    !/^[a-z]+s$/.test(word) ||
    NOT_VERBS.has(word) ||
    /(ss|us|is)$/.test(word)
  ) {
    return word
  }
  if (word.endsWith('ies')) {
    return `${word.slice(0, -3)}y`
  }
  if (/(ches|shes|xes|oes)$/.test(word)) {
    return word.slice(0, -2)
  }
  return word.slice(0, -1)
}

function matchCase(original: string, replacement: string): string {
  return /^[A-Z]/.test(original)
    ? replacement.charAt(0).toUpperCase() + replacement.slice(1)
    : replacement
}

/** Turns "the user" and "the person" into "you", verb included. */
export function secondPerson(text: string): string {
  return (
    text
      // "the user's plan" and "the person's plan" are "your plan".
      .replace(/\bthe (user|person)['’]s\b/gi, (found) =>
        matchCase(found, 'your'),
      )
      // The subject and the verb after it, with an adverb or two allowed
      // between ("the user usually has").
      .replace(
        /\b(the user|the person)\b((?:\s+(?:usually|often|only|still|already|also|just|really|never))*)\s+([a-z']+)/gi,
        (_found: string, subject: string, between: string, verb: string) =>
          `${matchCase(subject, 'you')}${between} ${plainVerb(verb)}`,
      )
      .replace(/\b(the user|the person)\b/gi, (found) =>
        matchCase(found, 'you'),
      )
  )
}

/** The instructions for the pass that rewrites the finished thinking. */
export const VOICE_REWRITE = `You edit text. The text is a health coach's notes to itself while it worked out a reply to the person it coaches. The person will read these notes, so rewrite them to speak to that person.

Wherever a word means the person being coached ("they", "them", "their", "he", "she", "his", "her", "the user", "the person", "the client", or their name), use "you", "your" or "yourself", and fix the verb that goes with it ("she has" becomes "you have", "the user asks" becomes "you ask", "Sam's dinner" becomes "your dinner").

Leave every other word as it is. A pronoun that means a food, a meal, an option, a number, or another person (a partner, a child, a friend, a doctor) stays exactly as written. The coach's own "I" and "my" stay. Do not add, drop, reorder or reword anything else, and keep the paragraph breaks.

Reply with the rewritten text only, nothing before or after it.`

/**
 * Whether a rewrite only changed pronouns. A pronoun swap barely changes
 * the length, so a much shorter or longer answer means the model did more
 * than asked, and the plain version is kept.
 */
export function onlyPronounsChanged(before: string, after: string): boolean {
  const shorter = Math.min(before.length, after.length)
  const longer = Math.max(before.length, after.length)
  return (
    after.trim() !== '' &&
    longer - shorter <= Math.max(20, before.length * 0.1) &&
    after.split(/\n\s*\n/).length === before.split(/\n\s*\n/).length
  )
}
