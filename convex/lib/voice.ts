// What gives a reply away as machine-written. The prompt asks the coach
// to avoid all of it, the evals fail a reply that slips, and dashes are
// cleaned up after the fact since models reach for them by habit.

const TELLS: { pattern: RegExp; what: string }[] = [
  { pattern: /[—–]/, what: 'a dash' },
  {
    pattern:
      /^(great|nice|awesome|perfect|love (that|it|this)|absolutely|got it|ah|ooh|yay)\b/i,
    what: 'an opener that reacts to the message',
  },
  { pattern: /\bgreat (choice|job|question|work|pick)\b/i, what: 'praise' },
  {
    pattern: /\bsolid (choice|session|start|day|meal|pick)\b/i,
    what: 'praise',
  },
  { pattern: /\byou'?ve got this\b/i, what: 'a pep talk' },
  { pattern: /\bkeep (it|that|this) up\b/i, what: 'a pep talk' },
  { pattern: /\bkeep up the\b/i, what: 'a pep talk' },
  { pattern: /\b(crush|smash)(ed|ing)? (it|that)\b/i, what: 'a pep talk' },
  { pattern: /\bhappy (eating|training|logging)\b/i, what: 'a sign-off' },
  { pattern: /\blet me know if\b/i, what: 'a sign-off' },
  { pattern: /\bfeel free\b/i, what: 'a sign-off' },
  { pattern: /\bpacked with\b/i, what: 'marketing words' },
  { pattern: /\bfuel(s|led|ing|-up)?\b/i, what: 'marketing words' },
  { pattern: /\bboost(s|ed|ing)?\b/i, what: 'marketing words' },
  { pattern: /\bpowerhouse\b/i, what: 'marketing words' },
  { pattern: /\bnutrient[- ]dense\b/i, what: 'marketing words' },
  { pattern: /\bguilt[- ]free\b/i, what: 'marketing words' },
  { pattern: /\bjourney\b/i, what: 'marketing words' },
  { pattern: /\bnourish/i, what: 'marketing words' },
  { pattern: /\btreat yourself\b/i, what: 'marketing words' },
  { pattern: /\bbalance is key\b/i, what: 'a platitude' },
  { pattern: /\blisten to your body\b/i, what: 'a platitude' },
  { pattern: /\beverything in moderation\b/i, what: 'a platitude' },
  { pattern: /\bnot just\b[^.]*\bbut\b/i, what: 'not just X but Y' },
  { pattern: /\bit'?s not about\b/i, what: "it's not about X" },
  { pattern: /![^!]*!/, what: 'more than one exclamation mark' },
  {
    pattern:
      /\b(is|are|that'?s|it'?s) (completely |totally |perfectly |very )?normal\b/i,
    what: 'a reassurance',
  },
  {
    pattern: /\b(nothing to worry about|completely fine|totally fine)\b/i,
    what: 'a reassurance',
  },
  {
    pattern: /\b(you'?re|you are) (well recovered|on track|doing great)\b/i,
    what: 'a verdict',
  },
  {
    pattern: /\b(held up|came through|did its job)\b/i,
    what: 'a figure described as if it acted',
  },
]

/** The tells in a reply, one entry for each kind found. */
export function tellsIn(text: string): string[] {
  const found = TELLS.filter(({ pattern }) => pattern.test(text.trim())).map(
    ({ what }) => what,
  )
  return [...new Set(found)]
}

/**
 * Replaces the dashes models write by habit. A range between figures
 * becomes "to", and a dash between clauses becomes a comma.
 */
export function undash(text: string): string {
  return text
    .replaceAll(/(\d)\s*[–—]\s*(\d)/g, '$1 to $2')
    .replaceAll(/\s*[—–]\s*/g, ', ')
}
