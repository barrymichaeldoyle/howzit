import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Svg, { Circle, Polyline } from 'react-native-svg'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'

type LineChartProps = {
  points: { key: string; value: number }[]
  color: string
  // Formats the highest and lowest values for the axis.
  format: (value: number) => string
  summary: string
}

const HEIGHT = 120
const INSET = 6

/** A line through evenly spaced points, with the range labelled. */
export function LineChart({ points, color, format, summary }: LineChartProps) {
  const [width, setWidth] = useState(0)
  const values = points.map((point) => point.value)
  const low = Math.min(...values)
  const high = Math.max(...values)
  // A flat line sits in the middle instead of dividing by zero.
  const span = high - low || 1
  const placed = points.map((point, index) => ({
    key: point.key,
    x:
      points.length === 1
        ? width / 2
        : INSET + (index / (points.length - 1)) * (width - INSET * 2),
    y:
      high === low
        ? HEIGHT / 2
        : INSET + ((high - point.value) / span) * (HEIGHT - INSET * 2),
  }))
  return (
    <View
      style={styles.chart}
      accessible
      accessibilityRole="image"
      accessibilityLabel={summary}
    >
      <View style={styles.axis}>
        <ThemedText type="small" themeColor="textSecondary">
          {format(high)}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {format(low)}
        </ThemedText>
      </View>
      <View
        style={styles.plot}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        {width > 0 && (
          <Svg width={width} height={HEIGHT}>
            <Polyline
              points={placed.map(({ x, y }) => `${x},${y}`).join(' ')}
              stroke={color}
              strokeWidth={3}
              strokeLinejoin="round"
              strokeLinecap="round"
              fill="none"
            />
            {placed.map(({ key, x, y }) => (
              <Circle key={key} cx={x} cy={y} r={4} fill={color} />
            ))}
          </Svg>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  chart: { flexDirection: 'row', gap: Spacing.two },
  axis: { justifyContent: 'space-between', height: HEIGHT },
  plot: { flex: 1, height: HEIGHT },
})
