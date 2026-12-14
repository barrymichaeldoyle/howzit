import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Ring } from '@/components/ring'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import type { Id } from '@/convex/_generated/dataModel'
import { formatEnergy, type EnergyUnit } from '@/convex/lib/energy'
import { useDay } from '@/hooks/use-day'
import { useRemoveEntry } from '@/hooks/use-log'
import { useProfile } from '@/hooks/use-profile'
import { useTheme } from '@/hooks/use-theme'
import { useToday } from '@/hooks/use-today'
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
    return (
      <ThemedText type="small" themeColor="textSecondary" style={styles.gone}>
        Removed from your log.
      </ThemedText>
    )
  }
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.backgroundElement, borderColor: theme.track },
      ]}
    >
      <ThemedText type="small" themeColor="textSecondary">
        In your log
      </ThemedText>
      {entries.map((entry) => (
        <View key={entry._id} style={styles.entry}>
          <ThemedText type="label">{entry.description}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numeric>
            {entry.estimate ? 'About ' : ''}
            {formatEnergy(entry.energyKj, unit)}, {Math.round(entry.proteinG)} g
            protein
          </ThemedText>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Change ${entry.description}`}
              hitSlop={8}
              onPress={() => onChange(entry.description)}
            >
              <ThemedText type="label" themeColor="accent">
                Change
              </ThemedText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${entry.description} from your log`}
              hitSlop={8}
              onPress={() => void remove(entry._id)}
            >
              <ThemedText type="label" themeColor="textSecondary">
                Remove
              </ThemedText>
            </Pressable>
          </View>
        </View>
      ))}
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
    </View>
  )
}

/** Today's energy and protein against the day's targets, in small. */
function DaySoFar({ today, unit }: { today: string; unit: EnergyUnit }) {
  const theme = useTheme()
  const day = useDay(today)
  const profile = useProfile()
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
  return (
    <View
      style={[styles.day, { borderTopColor: theme.separator }]}
      accessible
      accessibilityLabel={`Today so far: ${energy}, ${protein} protein`}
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
            color={theme.energy}
          />
          <ThemedText type="small" numeric style={styles.figure}>
            {energy}
          </ThemedText>
        </View>
        <View style={styles.meter}>
          <Ring
            size={34}
            stroke={6}
            progress={day.proteinG / proteinTarget}
            color={theme.protein}
          />
          <ThemedText type="small" numeric style={styles.figure}>
            {protein}
          </ThemedText>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'flex-start',
    maxWidth: '88%',
    minWidth: '60%',
    marginLeft: 6,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three - 2,
    gap: Spacing.two,
  },
  entry: { gap: 2 },
  actions: {
    flexDirection: 'row',
    gap: Spacing.three,
    paddingTop: Spacing.one,
  },
  gone: { marginLeft: Spacing.three },
  day: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.two,
    gap: Spacing.two,
  },
  meters: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  meter: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  figure: { flexShrink: 1 },
})
