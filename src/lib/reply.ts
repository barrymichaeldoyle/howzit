export type ReplyLine = { lead: string | null; rest: string }

// A short label and a colon at the start of a line: "Sat 19: Long run",
// "Protein: about 128 g a day". No sentence punctuation, so an ordinary
// sentence with a colon in it is left alone.
const LEAD = /^([^:.!?]{1,24}):(?=\s|$)/

/**
 * Splits a coach reply into paragraphs of lines, picking out the label a
 * line opens with. The coach writes plain text, and a plan or a review
 * comes as one labelled line per day or topic. Setting the labels apart
 * lets the eye find a day without reading every line.
 */
export function replyParagraphs(text: string): ReplyLine[][] {
  return text
    .trim()
    .split(/\n\s*\n/)
    .map((paragraph) =>
      paragraph
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '')
        .map((line) => {
          const lead = LEAD.exec(line)?.[0] ?? null
          return lead === null
            ? { lead, rest: line }
            : { lead, rest: line.slice(lead.length) }
        }),
    )
    .filter((paragraph) => paragraph.length > 0)
}
