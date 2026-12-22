import { TargetBar } from '@/components/target-bar'
import type { Tracking } from '@/convex/lib/tracking'
import { FIBRE_AIM_G, SAT_FAT_LIMIT_G } from '@/lib/nutrients'

/**
 * Fibre and saturated fat against their guides, for whichever of the two
 * the person tracks. Today and the chat's "Today so far" both draw these,
 * so the two screens agree. A figure is null when the day's food was
 * logged before it was estimated, and then its bar is left out.
 */
export function FinerBars({
  tracking,
  fibreG,
  satFatG,
}: {
  tracking: Tracking
  fibreG: number | null
  satFatG: number | null
}) {
  return (
    <>
      {tracking.fibre && fibreG !== null && (
        <TargetBar
          compact
          label="Fibre"
          goal="floor"
          eaten={fibreG}
          target={FIBRE_AIM_G}
          unit="g"
          color="weighed"
        />
      )}
      {tracking.satFat && satFatG !== null && (
        <TargetBar
          compact
          label="Saturated fat"
          goal="ceiling"
          eaten={satFatG}
          target={SAT_FAT_LIMIT_G}
          unit="g"
          color="gold"
        />
      )}
    </>
  )
}

/**
 * A day's fibre or saturated fat for the bars: nothing eaten is 0, and a
 * day whose food all predates the figure is null.
 */
export function dayFigure(grams: number | null, entries: number) {
  return grams ?? (entries === 0 ? 0 : null)
}
