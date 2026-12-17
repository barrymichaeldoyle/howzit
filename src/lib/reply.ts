import { undash } from '@/convex/lib/voice'

// `tone` marks an energy, protein, fibre or saturated fat figure, drawn in
// its colour on the Today screen so "84 g protein" reads as the green ring
// and "6 g fibre" as the teal bar.
type Tone = 'energy' | 'protein' | 'fibre' | 'satFat'

export type ReplySpan = {
  text: string
  bold: boolean
  tone?: Tone
}

// "about 550 kcal", "2150 to 2600 kJ", "1,200kcal".
const ENERGY = /\d[\d,.]*(?:\s?(?:to|-)\s?\d[\d,.]*)?\s?(?:kcal|kJ)\b/g
// "84 g protein", "84 g of protein", "20 to 30 g protein". A weight of food
// ("200 g yoghurt") is not protein, so the word has to follow.
const PROTEIN =
  /\d[\d.]*(?:\s?(?:to|-)\s?\d[\d.]*)?\s?g(?:\s+of)?\s+protein\b/gi

// "8 g fibre", "8 g of fiber". As with protein, the word has to follow.
const FIBRE =
  /\d[\d.]*(?:\s?(?:to|-)\s?\d[\d.]*)?\s?g(?:\s+of)?\s+fib(?:re|er)\b/gi
// "14 g saturated fat", "3 g of sat fat".
const SAT_FAT =
  /\d[\d.]*(?:\s?(?:to|-)\s?\d[\d.]*)?\s?g(?:\s+of)?\s+sat(?:urated|\.)?\s+fat\b/gi

const FIGURES: [RegExp, Tone][] = [
  [ENERGY, 'energy'],
  [PROTEIN, 'protein'],
  [FIBRE, 'fibre'],
  [SAT_FAT, 'satFat'],
]

/** Splits one piece of text on the figures in it that have a colour. */
function toned(text: string, bold: boolean): ReplySpan[] {
  const found = FIGURES.flatMap(([pattern, tone]) =>
    [...text.matchAll(pattern)].map((match) => ({ match, tone })),
  )
  // Sorted in place: the phone's JavaScript engine has no `toSorted`, and
  // `flatMap` has already made a copy.
  found.sort((one, two) => one.match.index - two.match.index)
  const spans: ReplySpan[] = []
  let from = 0
  for (const { match, tone } of found) {
    if (match.index < from) {
      continue
    }
    if (match.index > from) {
      spans.push({ text: text.slice(from, match.index), bold })
    }
    spans.push({ text: match[0], bold, tone })
    from = match.index + match[0].length
  }
  if (from < text.length) {
    spans.push({ text: text.slice(from), bold })
  }
  return spans
}
export type ReplyLine = {
  lead: string | null
  // What follows the label, as written.
  rest: string
  // The same in pieces, with the bold markers taken out.
  spans: ReplySpan[]
  // Set for an item in a list, which the coach opens with "- ".
  bullet: boolean
  // The number of a step, which the coach opens with "1. ". Null otherwise.
  step: number | null
  // A line the coach opens with "> ": the one thing to do next, drawn as a
  // highlighted note.
  tip: boolean
}

const BOLD = /\*\*(?=\S)([^*\n]+?)\*\*/g
const BULLET = /^[-•]\s+/
const STEP = /^(\d{1,2})[.)]\s+/
const TIP = /^>\s*/

/**
 * Splits text on `**bold**`, the one piece of markdown the coach uses, and
 * on energy and protein figures.
 */
export function replySpans(text: string): ReplySpan[] {
  const spans: ReplySpan[] = []
  let from = 0
  for (const found of text.matchAll(BOLD)) {
    if (found.index > from) {
      spans.push(...toned(text.slice(from, found.index), false))
    }
    spans.push(...toned(found[1] ?? '', true))
    from = found.index + found[0].length
  }
  if (from < text.length) {
    spans.push(...toned(text.slice(from), false))
  }
  return spans
}

// A short label and a colon at the start of a line: "Sat 19: Long run",
// "Protein: about 128 g a day". No sentence punctuation, so an ordinary
// sentence with a colon in it is left alone.
const LEAD = /^([^:.!?]{1,24}):(?=\s|$)/
// In a list item or a step the label is an exercise or a dish, and those
// run longer: "Seated row or lat pulldown: 3 x 10".
const ITEM_LEAD = /^([^:.!?]{1,40}):(?=\s|$)/

/**
 * Splits a coach reply into paragraphs of lines, picking out the label a
 * line opens with. The coach writes plain text, and a plan or a review
 * comes as one labelled line per day or topic. Setting the labels apart
 * lets the eye find a day without reading every line. It may also mark a
 * key figure bold and open list items with a dash.
 */
/** Whether a line is drawn on its own row: a list item, a step or a tip. */
export function standsAlone(line: ReplyLine): boolean {
  return line.bullet || line.step !== null || line.tip
}

export function replyParagraphs(text: string): ReplyLine[][] {
  // Dashes are cleaned when a reply is saved. This catches them while it
  // is still being written.
  return undash(text)
    .trim()
    .split(/\n\s*\n/)
    .map((paragraph) =>
      paragraph
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '')
        .map((written) => {
          const bullet = BULLET.test(written)
          const stepped = STEP.exec(written)
          const tip = TIP.test(written)
          const line = bullet
            ? written.replace(BULLET, '')
            : stepped !== null
              ? written.slice(stepped[0].length)
              : tip
                ? written.replace(TIP, '')
                : written
          const lead =
            (bullet || stepped !== null ? ITEM_LEAD : LEAD).exec(line)?.[0] ??
            null
          const rest = lead === null ? line : line.slice(lead.length)
          return {
            lead,
            rest,
            spans: replySpans(rest),
            bullet,
            step: stepped === null ? null : Number(stepped[1]),
            tip,
          }
        }),
    )
    .filter((paragraph) => paragraph.length > 0)
}

/**
 * A reply flattened for a short preview, such as the coach's note on the
 * home screen: list, step and tip markers dropped, lines joined with
 * spaces, and the bold kept as spans.
 */
export function previewSpans(text: string): ReplySpan[] {
  const flat = replyParagraphs(text)
    .flat()
    .map((line) => `${line.lead ?? ''}${line.rest}`)
    .join(' ')
  return replySpans(flat)
}
