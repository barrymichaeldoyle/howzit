import type { Doc } from '../_generated/dataModel'
import type { DayTarget } from './dayTarget'
import { plainText } from './rich'

// A watch face has room for a sentence or two, not a whole reply.
const MAX_REPLY = 600

export type Glance = {
  day: string
  unit: 'kJ' | 'kcal'
  // Null until onboarding sets targets.
  target: { energyKj: number; minKj: number; maxKj: number } | null
  eatenKj: number
  proteinG: number
  targetProteinG: number | null
  // The food logged most recently today.
  lastFood: { description: string; energyKj: number } | null
  // The newest message in the chat, so the watch can show the reply to
  // what it sent.
  latest: {
    role: 'user' | 'assistant'
    status: 'pending' | 'done' | 'error'
    text: string
    at: number
  } | null
}

/**
 * A reply as plain lines for the watch, which shows text as it is: list
 * markers become bullets and quote and heading markers go.
 */
export function watchText(text: string): string {
  return plainText(text)
    .replace(/^#+\s*/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^[-*]\s+/gm, '• ')
}

/** Today's figures for the home screen widgets and the watch. */
export function glanceOf(input: {
  day: string
  unit: 'kJ' | 'kcal'
  target: DayTarget | null
  targetProteinG: number | null
  entries: Doc<'entries'>[]
  latest: Doc<'messages'> | null
}): Glance {
  let eatenKj = 0
  let proteinG = 0
  for (const entry of input.entries) {
    eatenKj += entry.energyKj
    proteinG += entry.proteinG
  }
  const last = input.entries.reduce<Doc<'entries'> | null>(
    (newest, entry) =>
      newest === null || entry._creationTime > newest._creationTime
        ? entry
        : newest,
    null,
  )
  const text = input.latest === null ? '' : watchText(input.latest.text)
  return {
    day: input.day,
    unit: input.unit,
    target:
      input.target === null
        ? null
        : {
            energyKj: Math.round(input.target.energyKj),
            minKj: Math.round(input.target.minKj),
            maxKj: Math.round(input.target.maxKj),
          },
    eatenKj: Math.round(eatenKj),
    proteinG: Math.round(proteinG),
    targetProteinG:
      input.targetProteinG === null ? null : Math.round(input.targetProteinG),
    lastFood:
      last === null
        ? null
        : {
            description: last.description,
            energyKj: Math.round(last.energyKj),
          },
    latest:
      input.latest === null
        ? null
        : {
            role: input.latest.role,
            status: input.latest.status,
            text:
              text.length > MAX_REPLY
                ? `${text.slice(0, MAX_REPLY - 1).trimEnd()}…`
                : text,
            at: input.latest._creationTime,
          },
  }
}
