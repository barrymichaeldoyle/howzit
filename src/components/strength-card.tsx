import { router } from 'expo-router'
import { Pressable, StyleSheet, View } from 'react-native'
import { BodyMap } from '@/components/body-map'
import { Card } from '@/components/card'
import { Icon } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { MUSCLE_NAMES, type Muscle } from '@/convex/lib/exercises'
import { useLiftHistory } from '@/hooks/use-lifts'
import { useTheme } from '@/hooks/use-theme'
import { dayLabel } from '@/lib/format'
import { exerciseHistories, setsText, weekMuscles } from '@/convex/lib/strength'
import { useWeightUnit } from '@/hooks/use-profile'

// The most recent exercises. The rest are a tap away through the coach.
const SHOWN = 8

/** "26 sets this week, most for quads, glutes and chest". */
function weekNote(sets: number, muscles: Muscle[]): string {
  const names = muscles
    .slice(0, 3)
    .map((muscle) => MUSCLE_NAMES[muscle].toLowerCase())
  const last = names.pop()
  const most =
    last === undefined
      ? ''
      : `, most for ${names.length > 0 ? `${names.join(', ')} and ${last}` : last}`
  return `${sets} ${sets === 1 ? 'set' : 'sets'} this week${most}`
}

/**
 * The muscles this week's lifting worked, and each exercise logged with
 * its latest sets. Hidden until something has been lifted, so it never
 * shows an empty body.
 */
export function StrengthCard({ today }: { today: string }) {
  const theme = useTheme()
  const lifts = useLiftHistory()
  const unit = useWeightUnit()
  if (lifts === undefined || lifts.length === 0) {
    return null
  }
  const week = weekMuscles(lifts, today)
  const histories = exerciseHistories(lifts).slice(0, SHOWN)

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <ThemedText type="label" themeColor="textSecondary">
          Strength
        </ThemedText>
        {week.days > 0 && (
          <>
            <ThemedText type="figure" numeric style={{ color: theme.training }}>
              {week.days} {week.days === 1 ? 'session' : 'sessions'}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {weekNote(
                week.totalSets,
                week.sets.map((row) => row.muscle),
              )}
            </ThemedText>
          </>
        )}
      </View>
      {week.days > 0 && <BodyMap load={week.load} height={200} />}
      <View>
        {histories.map((history) => {
          const last = history.sessions[0]
          return (
            <Pressable
              key={history.key}
              accessibilityRole="button"
              accessibilityHint="Shows every session, the muscles it works and how to do it"
              onPress={() =>
                router.push({
                  pathname: '/exercise',
                  params: { name: history.name },
                })
              }
              style={[styles.row, { borderTopColor: theme.separator }]}
            >
              <View style={styles.rowText}>
                <ThemedText type="label">{history.name}</ThemedText>
                {last !== undefined && (
                  <ThemedText type="small" themeColor="textSecondary">
                    {setsText(last, unit)} · {dayLabel(last.day)}
                  </ThemedText>
                )}
              </View>
              <Icon name="forward" color={theme.textSecondary} size={16} />
            </Pressable>
          )
        })}
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.three },
  head: { gap: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rowText: { flex: 1, gap: 2 },
})
