import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import {
  CardAction,
  CardChip,
  CardList,
  CardGone,
  CardRow,
  ChatCard,
} from '@/components/chat-card'
import { dayFigure, FinerBars } from '@/components/finer-bars'
import { TargetBar } from '@/components/target-bar'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import type { Id } from '@/convex/_generated/dataModel'
import { formatEnergy, inUnit, type EnergyUnit } from '@/convex/lib/energy'
import { foodGrams } from '@/convex/lib/grams'
import { useDay } from '@/hooks/use-day'
import { useRemoveEntry } from '@/hooks/use-log'
import { usePlans } from '@/hooks/use-plans'
import { useProfile, useTracking } from '@/hooks/use-profile'
import { useTheme } from '@/hooks/use-theme'
import { useToday } from '@/hooks/use-today'
import type { Tracking } from '@/convex/lib/tracking'
import { openMeals } from '@/lib/meals'
import { planName } from '@/lib/standing'
import { problemText } from '@/lib/problem'
import { isGrams, togetherLine } from '@/lib/together'

const sourceOf = (entry: { estimate: boolean }) =>
  entry.estimate ? 'estimate' : 'label'

type LoggedEntry = {
  _id: Id<'entries'>
  day: string
  description: string
  energyKj: number
  proteinG: number
  // Null for food logged before these were estimated. Absent while the
  // server is older than this app.
  fibreG?: number | null
  satFatG?: number | null
  estimate: boolean
}

type LoggedCardProps = {
  entries: LoggedEntry[]
  // How many of the reply's entries have been removed since.
  removed: number
  // The newest card also says where the day stands.
  latest: boolean
  // Asks to change an entry, by starting a message about it.
  onChange: (description: string) => void
}

/**
 * What a reply put in the log, read from the log itself and not from the
 * coach's words, so the two cannot disagree. Each entry can be changed or
 * removed from here.
 */
export function LoggedCard({
  entries,
  removed,
  latest,
  onChange,
}: LoggedCardProps) {
  const theme = useTheme()
  const today = useToday()
  const unit = useProfile()?.energyUnit ?? 'kJ'
  // Fibre and saturated fat show here only for those who track them on
  // Today, so the chat and Today agree.
  const tracking = useTracking()
  const removeEntry = useRemoveEntry()
  const [error, setError] = useState<string | null>(null)

  const remove = async (entryId: Id<'entries'>) => {
    setError(null)
    try {
      await removeEntry({ entryId })
    } catch (caught) {
      setError(problemText(caught, 'That did not work. Try again.'))
    }
  }

  if (entries.length === 0) {
    return <CardGone>Removed from your log.</CardGone>
  }
  return (
    <ChatCard
      heading={
        entries.length === 1
          ? 'In your log'
          : `${entries.length} foods in your log`
      }
      hue={theme.accent}
      icon="meal"
    >
      <CardList>
        {entries.map((entry) => (
          <CardRow
            key={entry._id}
            title={entry.description}
            chips={
              <>
                <CardChip icon="flame" hue={theme.energy}>
                  {`${entry.estimate ? 'About ' : ''}${formatEnergy(entry.energyKj, unit)}`}
                </CardChip>
                <CardChip icon="protein" hue={theme.protein}>
                  {`${foodGrams(entry.proteinG, sourceOf(entry))} protein`}
                </CardChip>
                {tracking?.fibre === true && isGrams(entry.fibreG) && (
                  <CardChip icon="leaf" hue={theme.weighed}>
                    {`${foodGrams(entry.fibreG, sourceOf(entry))} fibre`}
                  </CardChip>
                )}
                {tracking?.satFat === true && isGrams(entry.satFatG) && (
                  <CardChip icon="heart" hue={theme.gold}>
                    {`${foodGrams(entry.satFatG, sourceOf(entry))} saturated fat`}
                  </CardChip>
                )}
              </>
            }
          >
            <CardAction
              label="Change"
              hint={`Change ${entry.description}`}
              onPress={() => onChange(entry.description)}
            />
            <CardAction
              quiet
              label="Remove"
              hint={`Remove ${entry.description} from your log`}
              onPress={() => void remove(entry._id)}
            />
          </CardRow>
        ))}
      </CardList>
      {entries.length > 1 && (
        <ThemedText type="small" themeColor="textSecondary" numeric>
          {togetherLine(entries, unit, tracking)}
        </ThemedText>
      )}
      {removed > 0 && (
        <ThemedText type="small" themeColor="textSecondary">
          {removed === 1 ? 'One other was' : `${removed} others were`} removed
          since.
        </ThemedText>
      )}
      {error !== null && (
        <ThemedText type="small" themeColor="accent" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}
      {latest && entries.some((entry) => entry.day === today) && (
        <DaySoFar today={today} unit={unit} tracking={tracking} />
      )}
    </ChatCard>
  )
}

/**
 * Today's energy and protein against the day's targets, in small, and
 * fibre and saturated fat for those who track them, as on Today.
 */
function DaySoFar({
  today,
  unit,
  tracking,
}: {
  today: string
  unit: EnergyUnit
  tracking: Tracking | undefined
}) {
  const theme = useTheme()
  const day = useDay(today)
  const profile = useProfile()
  // Meals planned for later today, in violet after what is eaten, as on
  // Today, so the two screens agree.
  const still = openMeals(usePlans(today, 1)?.[0]?.plans ?? [])
  const energyTarget = day?.target?.energyKj ?? profile?.targetEnergyKj
  const proteinTarget = profile?.targetProteinG
  if (
    day === undefined ||
    day === null ||
    energyTarget === undefined ||
    proteinTarget === undefined
  ) {
    return null
  }
  const range = day.target
  return (
    <View style={[styles.day, { borderTopColor: theme.separator }]}>
      <ThemedText type="small" themeColor="textSecondary">
        Today so far
      </ThemedText>
      <TargetBar
        compact
        label="Energy"
        eaten={inUnit(day.energyKj, unit)}
        target={inUnit(energyTarget, unit)}
        range={
          range === undefined || range === null
            ? undefined
            : { min: inUnit(range.minKj, unit), max: inUnit(range.maxKj, unit) }
        }
        planned={inUnit(still.energyKj, unit)}
        plannedAs={planName(still.titles)}
        unit={unit}
        color="energy"
      />
      <TargetBar
        compact
        label="Protein"
        goal="floor"
        eaten={day.proteinG}
        target={proteinTarget}
        planned={still.proteinG}
        plannedAs={planName(still.titles)}
        unit="g"
        color="protein"
      />
      {tracking !== undefined && (
        <FinerBars
          tracking={tracking}
          fibreG={dayFigure(day.fibreG, day.entries.length)}
          satFatG={dayFigure(day.satFatG, day.entries.length)}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  day: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.two,
    gap: Spacing.two,
  },
})
