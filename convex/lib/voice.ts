import { kcalToKj, kjToKcal } from './energy'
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
  // Grading the options instead of saying what to do, and the fence-sitting
  // that often follows it ("both are fine, so it comes down to...").
  {
    pattern:
      /\b(?:better|best|good|smart|safer|solid) (?:pick|choice|option|bet)\b/i,
    what: 'a grade instead of advice',
  },
  {
    pattern:
      /\b(?:it|that|this) (?:all |really )?comes down to\b|\bboth (?:are|work|would be|options are) (?:fine|good|great|ok|okay)\b|\beither (?:one )?(?:works|is fine|would work)\b/i,
    what: 'sitting on the fence',
  },
  // Clipped or slangy confirmations of a log ("Shake's in", "Done and
  // dusted"). A save is confirmed in a plain sentence, such as "Logged
  // your shake." A condition before it makes it advice, as in "If the
  // chicken is in too, cook it for longer."
  {
    pattern:
      /(?<!\b(?:if|when|once|until|while)\b[^.!?\n]*)(?:'s|’s|\bis|\bare) in(?=\s*(?:[.,!]|$)|\s+(?:with|as|now|too|also|alongside)\b)/im,
    what: 'a clipped confirmation',
  },
  {
    pattern:
      /\b(?:done and dusted|locked in|nailed it)\b|(?:^|[.!?]\s+)(?:(?:all )?sorted(?!\s+by\b)|in the bag)(?=[.,!]|\s*$)/im,
    what: 'a clipped confirmation',
  },
  // The working belongs in the thinking. The reply gives what it came to.
  {
    pattern: /\d\s*[+×*/]\s*\d[^.\n=]{0,60}=\s*\d/,
    what: 'the working shown',
  },
  {
    pattern: /^let me (work|think|check|see|start|look|figure|calculate)\b/i,
    what: 'thinking out loud',
  },
]

/**
 * The tells in a reply with the words that matched, for the rewrite the
 * coach asks for. Dashes are left out, since `undash` fixes those.
 */
export function tellsFound(text: string): string[] {
  const found: string[] = []
  for (const { pattern, what } of TELLS) {
    const match = pattern.exec(text.trim())
    if (match !== null && what !== 'a dash') {
      found.push(`${what} ("${match[0].trim()}")`)
    }
  }
  return found
}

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

const UNIT_WORDS = {
  kJ: String.raw`(?:kJ|kilojoules?)`,
  kcal: String.raw`(?:kcal|calories|Cal)`,
}
const FIGURE = String.raw`(?:about |around |roughly |~|≈)?\d[\d,. ]*(?:to \d[\d,.]*\s?)?`

/**
 * Leaves energy in the person's unit only. Models add the other one in
 * brackets ("2055 kcal (8600 kJ)") against the prompt, which reads as
 * clutter to someone who chose one. When the other comes first, the
 * figure in brackets takes its place.
 */
export function oneUnit(text: string, unit: 'kJ' | 'kcal'): string {
  const mine = UNIT_WORDS[unit]
  const other = UNIT_WORDS[unit === 'kJ' ? 'kcal' : 'kJ']
  return inUnit(withoutSecondUnit(text, mine, other), unit, other)
}

/** A figure in the other unit, turned into theirs and rounded as an estimate. */
function inUnit(text: string, unit: 'kJ' | 'kcal', other: string): string {
  const convert = (figure: string) => {
    const value = Number(figure.replaceAll(',', ''))
    return unit === 'kJ'
      ? String(Math.round(kcalToKj(value) / 10) * 10)
      : String(Math.round(kjToKcal(value) / 5) * 5)
  }
  return text.replaceAll(
    new RegExp(
      String.raw`(\d[\d,]*(?:\.\d+)?)(\s?to\s?(\d[\d,]*(?:\.\d+)?))?\s?${other}\b`,
      'g',
    ),
    (_found, low: string, _range, high: string | undefined) =>
      high === undefined
        ? `${convert(low)} ${unit}`
        : `${convert(low)} to ${convert(high)} ${unit}`,
  )
}

function withoutSecondUnit(text: string, mine: string, other: string): string {
  return text
    .replaceAll(
      new RegExp(
        String.raw`(\d[\d,.]*\s?${mine}\b(?:\*\*)?)\s*\(${FIGURE}\s?${other}\)`,
        'g',
      ),
      '$1',
    )
    .replaceAll(
      new RegExp(
        String.raw`(?:about |around |roughly )?\d[\d,.]*\s?${other}\b\s*\((${FIGURE}\s?${mine})\)`,
        'g',
      ),
      '$1',
    )
}
