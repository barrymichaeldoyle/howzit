// How long half-finished answers are kept, in days. After that the person
// has moved on, and their weight may have too.
const KEEP_DAYS = 7
const VERSION = 1

/** Answers and the question they stopped on, as text to store. */
export function packDraft(
  owner: string,
  step: string,
  answers: object,
  now: number,
): string {
  return JSON.stringify({ v: VERSION, owner, savedAt: now, step, answers })
}

function sameKind(value: unknown, blank: unknown): boolean {
  if (Array.isArray(blank) || Array.isArray(value)) {
    return Array.isArray(blank) && Array.isArray(value)
  }
  // An unanswered choice is null and becomes a string once picked.
  if (blank === null) {
    return value === null || typeof value === 'string'
  }
  return value !== null && typeof value === typeof blank
}

/**
 * Stored answers laid over `blank`, or null when there is nothing usable:
 * no draft, another account's, too old, or a shape this version does not
 * know. Only keys `blank` has are taken, each only when it is the same
 * kind of value, so a draft from an older app cannot break the form.
 */
export function unpackDraft<Answers extends object>(
  raw: string | null,
  owner: string,
  now: number,
  blank: Answers,
  steps: readonly string[],
): { step: string; answers: Answers } | null {
  if (raw === null) {
    return null
  }
  let stored: unknown
  try {
    stored = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof stored !== 'object' || stored === null) {
    return null
  }
  const {
    v,
    owner: savedFor,
    savedAt,
    step,
    answers,
  } = stored as Record<string, unknown>
  if (
    v !== VERSION ||
    savedFor !== owner ||
    typeof savedAt !== 'number' ||
    now - savedAt > KEEP_DAYS * 86_400_000 ||
    now < savedAt ||
    typeof step !== 'string' ||
    !steps.includes(step) ||
    typeof answers !== 'object' ||
    answers === null
  ) {
    return null
  }
  const saved = answers as Record<string, unknown>
  const merged = Object.fromEntries(
    Object.entries(blank).map(([key, value]) => [
      key,
      key in saved && sameKind(saved[key], value) ? saved[key] : value,
    ]),
  ) as Answers
  return { step, answers: merged }
}
