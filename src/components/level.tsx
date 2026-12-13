import { StyleSheet, View } from 'react-native'
import { Icon } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useTheme } from '@/hooks/use-theme'

type Level = {
  level: number
  title: string
  xp: number
  into: number
  span: number
}

/** How many days the person has logged. A count, so it never breaks. */
export function DaysLogged({
  total,
  thisWeek,
}: {
  total: number
  thisWeek: number
}) {
  const theme = useTheme()
  return (
    <View
      style={[styles.chip, { backgroundColor: theme.goldSoft }]}
      accessible
      accessibilityLabel={`${total} days logged, ${thisWeek} this week`}
    >
      <Icon name="check" color={theme.gold} size={20} />
      <ThemedText type="label" themeColor="gold" numeric>
        {total} day{total === 1 ? '' : 's'} logged
      </ThemedText>
    </View>
  )
}

/** The level, its name and how far along it the person is. */
export function LevelBar({ level }: { level: Level }) {
  const theme = useTheme()
  const share = level.span === 0 ? 0 : level.into / level.span
  return (
    <View
      style={styles.level}
      accessible
      accessibilityLabel={`Level ${level.level}, ${level.title}. ${level.into} of ${level.span} points to the next level.`}
    >
      <View style={styles.levelRow}>
        <ThemedText type="label" style={styles.levelName}>
          Level {level.level} · {level.title}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numeric>
          {level.into} / {level.span}
        </ThemedText>
      </View>
      <View style={[styles.bar, { backgroundColor: theme.track }]}>
        <View
          style={[
            styles.fill,
            {
              backgroundColor: theme.medal,
              width: `${Math.max(share * 100, share > 0 ? 4 : 0)}%`,
            },
          ]}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    minHeight: 36,
    borderRadius: 18,
    alignSelf: 'flex-start',
  },
  level: { gap: Spacing.two, flex: 1 },
  levelName: { flexShrink: 1 },
  levelRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
})
