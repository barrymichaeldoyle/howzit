import { StyleSheet, useWindowDimensions, View } from 'react-native'
import { Card } from '@/components/card'
import { ThemedText } from '@/components/themed-text'
import { Spacing, type ThemeColor } from '@/constants/theme'
import { WIN_KEYS, type WeekRecap, type WinKey } from '@/convex/lib/game'
import { dayLabel } from '@/lib/format'

const LABELS: Record<WinKey, string> = {
  logged: 'Logged',
  protein: 'Protein',
  energy: 'On target',
  trained: 'Trained',
}

const HUES: Record<WinKey, ThemeColor> = {
  logged: 'accent',
  protein: 'protein',
  energy: 'energy',
  trained: 'training',
}

// A drop is left unsaid. The card is there to show what went well, and a
// quiet week should not open the new one with a telling-off.
function comparison(recap: WeekRecap): string {
  const wins = `${recap.total} win${recap.total === 1 ? '' : 's'}`
  const change = recap.total - recap.previousTotal
  return recap.previousTotal > 0 && change > 0
    ? `${wins}, ${change} more than the week before.`
    : `${wins} in the week.`
}

/**
 * Last week in up to four numbers: how many days earned each win. Only
 * the wins that happened show, and an empty week shows nothing at all.
 */
export function WeekRecapCard({ recap }: { recap: WeekRecap }) {
  // At large text sizes four labels no longer fit across, so the
  // numbers go two by two.
  const roomy = useWindowDimensions().fontScale > 1.3
  const earned = WIN_KEYS.filter((key) => recap.wins[key] > 0)
  if (earned.length === 0) {
    return null
  }
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <ThemedText type="heading">Last week</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {dayLabel(recap.from)} to {dayLabel(recap.to)}
        </ThemedText>
      </View>
      <View style={[styles.row, roomy && styles.grid]}>
        {earned.map((key) => (
          <View
            key={key}
            style={[styles.cell, roomy ? styles.half : styles.quarter]}
            accessible
            accessibilityLabel={`${LABELS[key]}: ${recap.wins[key]} of 7 days`}
          >
            <ThemedText type="heading" themeColor={HUES[key]} numeric>
              {recap.wins[key]}
              <ThemedText type="small" themeColor="textSecondary">
                {' '}
                / 7
              </ThemedText>
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {LABELS[key]}
            </ThemedText>
          </View>
        ))}
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {comparison(recap)}
      </ThemedText>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.three },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: Spacing.two,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  grid: { flexWrap: 'wrap', rowGap: Spacing.three },
  cell: { alignItems: 'center', gap: 2 },
  quarter: { flex: 1 },
  // A width, not a flex basis: with a basis the cells collapsed and
  // the numbers vanished at large text sizes.
  half: { width: '50%' },
})
