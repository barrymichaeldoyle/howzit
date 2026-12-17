import { isClockTime } from '@/convex/lib/person'
import { inUnit, kcalToKj, type EnergyUnit } from '@/convex/lib/energy'

/** The edit sheet's fields, as typed. */
export type EntryDraft = {
  description: string
  energy: string
  protein: string
  satFat: string
  fibre: string
  time: string
}

export type EntryEdit = {
  description: string
  energyKj: number
  proteinG: number
  satFatG?: number
  fibreG?: number
  time?: string
}

/** One decimal at most, with no trailing ".0". */
function figure(value: number): string {
  return String(Math.round(value * 10) / 10)
}

export function draftOf(
  entry: {
    description: string
    energyKj: number
    proteinG: number
    satFatG?: number
    fibreG?: number
    time?: string
  },
  unit: EnergyUnit,
): EntryDraft {
  return {
    description: entry.description,
    energy: String(Math.round(inUnit(entry.energyKj, unit))),
    protein: figure(entry.proteinG),
    satFat: entry.satFatG === undefined ? '' : figure(entry.satFatG),
    fibre: entry.fibreG === undefined ? '' : figure(entry.fibreG),
    time: entry.time ?? '',
  }
}

/**
 * A typed number, accepting a comma as the decimal mark. `null` for an empty
 * field and `NaN` for one that is not a number.
 */
export function parseFigure(text: string): number | null {
  const trimmed = text.trim().replace(',', '.')
  if (trimmed === '') {
    return null
  }
  return /^\d+(\.\d+)?$|^\.\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN
}

const whole = (n: number) => String(Math.round(n))

/**
 * Every figure times `factor`, for "I had half of that". The words stay as
 * they are, and a field that is not a number is left alone.
 */
export function scaleDraft(draft: EntryDraft, factor: number): EntryDraft {
  const scale = (text: string, round: (n: number) => string) => {
    const value = parseFigure(text)
    return value === null || Number.isNaN(value) ? text : round(value * factor)
  }
  return {
    ...draft,
    energy: scale(draft.energy, whole),
    protein: scale(draft.protein, figure),
    satFat: scale(draft.satFat, figure),
    fibre: scale(draft.fibre, figure),
  }
}

/** The draft as a save, or what to fix first. */
export function editOf(
  draft: EntryDraft,
  unit: EnergyUnit,
): { edit: EntryEdit } | { problem: string } {
  const description = draft.description.trim()
  if (description === '') {
    return { problem: 'Say what the food was.' }
  }
  const energy = parseFigure(draft.energy)
  if (energy === null || Number.isNaN(energy)) {
    return { problem: `Give the energy in ${unit}.` }
  }
  const protein = parseFigure(draft.protein)
  if (protein === null || Number.isNaN(protein)) {
    return { problem: 'Give the protein in grams.' }
  }
  const satFat = parseFigure(draft.satFat)
  const fibre = parseFigure(draft.fibre)
  if (Number.isNaN(satFat) || Number.isNaN(fibre)) {
    return { problem: 'Saturated fat and fibre are grams, or left empty.' }
  }
  const time = draft.time.trim()
  const clock = /^\d:\d\d$/.test(time) ? `0${time}` : time
  if (clock !== '' && !isClockTime(clock)) {
    return { problem: 'Give the time as 24-hour HH:MM, or leave it empty.' }
  }
  return {
    edit: {
      description,
      energyKj: Math.round(unit === 'kcal' ? kcalToKj(energy) : energy),
      proteinG: protein,
      ...(satFat === null ? {} : { satFatG: satFat }),
      ...(fibre === null ? {} : { fibreG: fibre }),
      ...(clock === '' ? {} : { time: clock }),
    },
  }
}
