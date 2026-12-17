// The thinking summary is written by a separate model that talks about the
// person in the third person, whatever the coach is told. The person reads
// it, so it is turned round to "you" before it is saved.

const PLURAL: Record<string, string> = {
  "they're": "you're",
  "they've": "you've",
  "they'd": "you'd",
  "they'll": "you'll",
  they: 'you',
  them: 'you',
  their: 'your',
  theirs: 'yours',
  themselves: 'yourself',
  themself: 'yourself',
}

// After a singular subject the verb has to change too: "he has" is "you
// have", and "the user asks" is "you ask".
const SINGULAR: Record<string, string> = {
  "he's": "you're",
  "she's": "you're",
  "he'd": "you'd",
  "she'd": "you'd",
  "he'll": "you'll",
  "she'll": "you'll",
  he: 'you',
  she: 'you',
  him: 'you',
  his: 'your',
  himself: 'yourself',
  herself: 'yourself',
}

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

/** Turns talk about the person into talk to them. */
export function secondPerson(text: string): string {
  return (
    text
      // "the user's plan" and "the person's plan" are "your plan".
      .replace(/\bthe (user|person)['’]s\b/gi, (found) =>
        matchCase(found, 'your'),
      )
      // A singular subject and the verb after it, with an adverb or two
      // allowed between ("the user usually has").
      .replace(
        /\b(the user|the person|he|she)\b((?:\s+(?:usually|often|only|still|already|also|just|really|never))*)\s+([a-z']+)/gi,
        (_found: string, subject: string, between: string, verb: string) =>
          `${matchCase(subject, 'you')}${between} ${plainVerb(verb)}`,
      )
      .replace(/\b(the user|the person)\b/gi, (found) =>
        matchCase(found, 'you'),
      )
      // "her" is "your" before a word ("her plan") and "you" otherwise.
      .replace(
        /\bher\b(\s+[a-z])?/gi,
        (found, next: string | undefined) =>
          `${matchCase(found, next === undefined ? 'you' : 'your')}${next ?? ''}`,
      )
      .replace(/\b[a-z]+(?:['’][a-z]+)?\b/gi, (word) => {
        const lower = word.toLowerCase().replace('’', "'")
        const swap = PLURAL[lower] ?? SINGULAR[lower]
        return swap === undefined ? word : matchCase(word, swap)
      })
  )
}
