import { StyleSheet, useWindowDimensions, View } from 'react-native'
import { Card } from '@/components/card'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { WIN_KEYS, type WeekRecap, type WinKey } from '@/convex/lib/game'
import { dayLabel } from '@/lib/format'

const LABELS: Record<WinKey, string> = {
  logged: 'Logged',
  protein: 'Protein',
  energy: 'On target',
  trained: 'Trained',
}

function comparison(recap: WeekRecap): string {
  const wins = `${recap.total} win${recap.total === 1 ? '' : 's'}`
  const change = recap.total - recap.previousTotal
  if (recap.previousTotal === 0) {
    return `${wins} in the week.`
  }
  if (change === 0) {
    return `${wins}, the same as the week before.`
  }
  return `${wins}, ${Math.abs(change)} ${change > 0 ? 'more' : 'fewer'} than the week before.`
}

/** Last week in four numbers: how many days earned each win. */
export function WeekRecapCard({ recap }: { recap: WeekRecap }) {
  // At large text sizes four labels no longer fit across, so the
  // numbers go two by two.
  const roomy = useWindowDimensions().fontScale > 1.3
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <ThemedText type="heading">Last week</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {dayLabel(recap.from)} to {dayLabel(recap.to)}
        </ThemedText>
      </View>
      <View style={[styles.row, roomy && styles.grid]}>
        {WIN_KEYS.map((key) => (
          <View
            key={key}
            style={[styles.cell, roomy ? styles.half : styles.quarter]}
            accessible
            accessibilityLabel={`${LABELS[key]}: ${recap.wins[key]} of 7 days`}
          >
            <ThemedText type="heading" themeColor="gold" numeric>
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
