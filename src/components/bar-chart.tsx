import { StyleSheet, View } from 'react-native'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useTheme } from '@/hooks/use-theme'

type BarChartProps = {
  // `soft` marks a day that is not over yet, drawn fainter so a morning
  // does not look like a day of eating too little.
  bars: { key: string; value: number; label: string; soft?: boolean }[]
  // Drawn as a line across the chart when given.
  target?: number | undefined
  // What the line is, said under the chart.
  targetNote?: string
  color: string
  summary: string
}

const HEIGHT = 120

/** Daily bars with an optional target line. `summary` is read out instead. */
export function BarChart({
  bars,
  target,
  targetNote = 'The line is your target.',
  color,
  summary,
}: BarChartProps) {
  const theme = useTheme()
  // Leave headroom so a bar on target does not touch the top.
  const top = Math.max(...bars.map((bar) => bar.value), target ?? 0, 1) * 1.1
  const labelled = bars.length <= 7
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={summary}>
      <View style={styles.plot}>
        {bars.map((bar) => (
          <View key={bar.key} style={styles.column}>
            <View
              style={[
                styles.bar,
                {
                  height: Math.max((bar.value / top) * HEIGHT, 3),
                  backgroundColor: bar.value > 0 ? color : theme.track,
                  opacity: bar.soft === true && bar.value > 0 ? 0.4 : 1,
                },
              ]}
            />
          </View>
        ))}
        {target !== undefined && (
          <View
            style={[
              styles.target,
              { bottom: (target / top) * HEIGHT, borderColor: theme.text },
            ]}
          />
        )}
      </View>
      <View style={styles.labels}>
        {labelled ? (
          bars.map((bar) => (
            <ThemedText
              key={bar.key}
              type="small"
              themeColor={bar.soft === true ? 'text' : 'textSecondary'}
              style={[styles.label, bar.soft === true && styles.today]}
            >
              {bar.label}
            </ThemedText>
          ))
        ) : (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              {bars[0]?.label}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {bars.at(-1)?.label}
            </ThemedText>
          </>
        )}
      </View>
      {target !== undefined && (
        <ThemedText type="small" themeColor="textSecondary">
          {targetNote}
        </ThemedText>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  plot: {
    height: HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
  },
  column: { flex: 1, justifyContent: 'flex-end' },
  // Round at the top, nearly square at the base, so a bar stands on the
  // axis instead of floating above it.
  bar: {
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    borderCurve: 'continuous',
  },
  target: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    opacity: 0.5,
  },
  labels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.one,
  },
  label: { flex: 1, textAlign: 'center' },
  today: { fontWeight: 700 },
})
