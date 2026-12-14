export type ReplySpan = { text: string; bold: boolean }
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

/** Splits text on `**bold**`, the one piece of markdown the coach uses. */
export function replySpans(text: string): ReplySpan[] {
  const spans: ReplySpan[] = []
  let from = 0
  for (const found of text.matchAll(BOLD)) {
    if (found.index > from) {
      spans.push({ text: text.slice(from, found.index), bold: false })
    }
    spans.push({ text: found[1] ?? '', bold: true })
    from = found.index + found[0].length
  }
  if (from < text.length) {
    spans.push({ text: text.slice(from), bold: false })
  }
  return spans
}

// A short label and a colon at the start of a line: "Sat 19: Long run",
// "Protein: about 128 g a day". No sentence punctuation, so an ordinary
// sentence with a colon in it is left alone.
const LEAD = /^([^:.!?]{1,24}):(?=\s|$)/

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
  return text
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
          const lead = LEAD.exec(line)?.[0] ?? null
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
