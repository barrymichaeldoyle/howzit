type Span = { start: number; end: number }

const MINUTE = 60_000
// A gap longer than this starts a new stretch of sleep, so an evening nap
// on the sofa is not taken for bed time.
const BLOCK_GAP = 90 * MINUTE
// Shorter than this is a roll-over, not a wake-up.
const WAKE_MIN = 5 * MINUTE

/** The spans joined where they overlap or touch, earliest first. */
function merged(spans: readonly Span[]): Span[] {
  // Sorted in place: the phone's JavaScript engine has no `toSorted`, and
  // `filter` has already made a copy. With `toSorted` this threw on the
  // phone, the read was skipped, and sleep never arrived.
  const sorted = spans
    .filter((span) => span.end > span.start)
    // oxlint-disable-next-line unicorn/no-array-sort
    .sort((a, b) => a.start - b.start)
  const joined: Span[] = []
  for (const span of sorted) {
    const last = joined[joined.length - 1]
    if (last !== undefined && span.start <= last.end) {
      last.end = Math.max(last.end, span.end)
    } else {
      joined.push({ start: span.start, end: span.end })
    }
  }
  return joined
}

function length(spans: readonly Span[]): number {
  return spans.reduce((sum, span) => sum + span.end - span.start, 0)
}

/**
 * Minutes asleep across spans that may overlap. A watch and a phone can
 * both record the same night, and adding their spans would count it twice.
 */
export function minutesCovered(spans: readonly Span[]): number {
  return Math.round(length(merged(spans)) / MINUTE)
}

/** One sleep sample from Apple Health, in epoch milliseconds. */
export type SleepSample = Span & {
  kind: 'asleep' | 'awake'
  // Whether the value names a stage (core, deep, REM or awake). Only a
  // watch writes stages. A phone writes plain "asleep".
  staged: boolean
  // The app or device that wrote it.
  source: string
}

/** The main stretch of a night, in epoch milliseconds. */
export type NightShape = {
  start: number
  end: number
  awakeMinutes: number
  wakeCount: number
}

/**
 * When the night started and ended, how long the person lay awake in it
 * and how often they woke. Null when there is no sleep at all.
 *
 * Where a watch wrote stages, only the sources that wrote them count. A
 * phone's guess merged over the watch's spans would fill the gaps and
 * hide the wake-ups. Time awake comes from awake samples where the source
 * writes them, and from the gaps between asleep spans where it does not.
 * The wake after the last sleep is getting up, so it is never counted.
 */
export function nightShape(samples: readonly SleepSample[]): NightShape | null {
  const stagers = new Set(
    samples.filter((sample) => sample.staged).map((sample) => sample.source),
  )
  const chosen =
    stagers.size === 0
      ? samples
      : samples.filter((sample) => stagers.has(sample.source))
  const asleep = merged(chosen.filter((sample) => sample.kind === 'asleep'))

  const blocks: Span[][] = []
  for (const span of asleep) {
    const block = blocks[blocks.length - 1]
    const last = block?.[block.length - 1]
    if (block !== undefined && last !== undefined) {
      if (span.start - last.end <= BLOCK_GAP) {
        block.push(span)
        continue
      }
    }
    blocks.push([span])
  }
  // The longest stretch. On a tie the later one, which ended this morning.
  let main: Span[] | undefined
  for (const block of blocks) {
    if (main === undefined || length(block) >= length(main)) {
      main = block
    }
  }
  const first = main?.[0]
  const last = main?.[main.length - 1]
  if (main === undefined || first === undefined || last === undefined) {
    return null
  }
  const spans = main
  const start = first.start
  const end = last.end

  const awakeSamples = chosen.filter((sample) => sample.kind === 'awake')
  const wakes =
    awakeSamples.length > 0
      ? merged(
          awakeSamples.map((sample) => ({
            start: Math.max(sample.start, start),
            end: Math.min(sample.end, end),
          })),
        )
      : spans.slice(1).map((span, index) => ({
          start: spans[index]?.end ?? span.start,
          end: span.start,
        }))

  return {
    start,
    end,
    awakeMinutes: Math.round(length(wakes) / MINUTE),
    wakeCount: wakes.filter((wake) => wake.end - wake.start >= WAKE_MIN).length,
  }
}
