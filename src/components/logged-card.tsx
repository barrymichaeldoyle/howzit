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
import { PlannedSwatch, Ring } from '@/components/ring'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import type { Id } from '@/convex/_generated/dataModel'
import { formatEnergy, type EnergyUnit } from '@/convex/lib/energy'
import { useDay } from '@/hooks/use-day'
import { useRemoveEntry } from '@/hooks/use-log'
import { usePlans } from '@/hooks/use-plans'
import { useProfile } from '@/hooks/use-profile'
import { useTheme } from '@/hooks/use-theme'
import { useToday } from '@/hooks/use-today'
import { openMeals } from '@/lib/meals'
import { problemText } from '@/lib/problem'

type LoggedEntry = {
  _id: Id<'entries'>
  day: string
  description: string
  energyKj: number
  proteinG: number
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
                  {`${Math.round(entry.proteinG)} g protein`}
                </CardChip>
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
          {`Together: ${entries.some((entry) => entry.estimate) ? 'about ' : ''}${formatEnergy(
            entries.reduce((sum, entry) => sum + entry.energyKj, 0),
            unit,
          )} and ${Math.round(
            entries.reduce((sum, entry) => sum + entry.proteinG, 0),
          )} g protein`}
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
        <DaySoFar today={today} unit={unit} />
      )}
    </ChatCard>
  )
}

/** Today's energy and protein against the day's targets, in small. */
function DaySoFar({ today, unit }: { today: string; unit: EnergyUnit }) {
  const theme = useTheme()
  const day = useDay(today)
  const profile = useProfile()
  // Meals planned for later today, drawn dashed as on Today, so the two
  // screens agree about what is eaten and what is only planned.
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
  const energy = `${formatEnergy(day.energyKj, unit).split(' ')[0] ?? ''} of ${formatEnergy(energyTarget, unit)}`
  const protein = `${Math.round(day.proteinG)} of ${Math.round(proteinTarget)} g`
  const energyAhead =
    still.energyKj > 0
      ? `${formatEnergy(still.energyKj, unit).split(' ')[0] ?? ''} planned`
      : null
  const proteinAhead =
    still.proteinG > 0 ? `${Math.round(still.proteinG)} planned` : null
  return (
    <View
      style={[styles.day, { borderTopColor: theme.separator }]}
      accessible
      accessibilityLabel={[
        `Today so far: ${energy}`,
        ...(energyAhead === null ? [] : [`${energyAhead} more`]),
        `${protein} protein`,
        ...(proteinAhead === null ? [] : [`${proteinAhead} more`]),
      ].join(', ')}
    >
      <ThemedText type="small" themeColor="textSecondary">
        Today so far
      </ThemedText>
      <View style={styles.meters}>
        <View style={styles.meter}>
          <Ring
            size={34}
            stroke={6}
            progress={day.energyKj / energyTarget}
            planned={(day.energyKj + still.energyKj) / energyTarget}
            color={theme.energy}
          />
          <Figures text={energy} ahead={energyAhead} color={theme.energy} />
        </View>
        <View style={styles.meter}>
          <Ring
            size={34}
            stroke={6}
            progress={day.proteinG / proteinTarget}
            planned={(day.proteinG + still.proteinG) / proteinTarget}
            color={theme.protein}
          />
          <Figures text={protein} ahead={proteinAhead} color={theme.protein} />
        </View>
      </View>
    </View>
  )
}

/** A small ring's figure, with what is planned under it when anything is. */
function Figures({
  text,
  ahead,
  color,
}: {
  text: string
  ahead: string | null
  color: string
}) {
  return (
    <View style={styles.figure}>
      <ThemedText type="small" numeric>
        {text}
      </ThemedText>
      {ahead !== null && (
        <View style={styles.ahead}>
          <PlannedSwatch color={color} />
          <ThemedText type="small" themeColor="textSecondary" numeric>
            {ahead}
          </ThemedText>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  ahead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  day: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.two,
    gap: Spacing.two,
  },
  meters: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  meter: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  figure: { flexShrink: 1 },
})
