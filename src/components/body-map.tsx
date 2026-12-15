import { StyleSheet, View } from 'react-native'
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { MUSCLE_NAMES, MUSCLES, type MuscleLoad } from '@/convex/lib/exercises'
import { useTheme } from '@/hooks/use-theme'
import {
  BACK,
  FRONT,
  MIRROR,
  SILHOUETTE,
  type BodyPart,
} from '@/lib/body-paths'
import { rampHex } from '@/lib/colour'

type BodyMapProps = {
  // 0 to 1 a muscle. Left out is resting.
  load: MuscleLoad
  // The height of each figure. The width is half of it.
  height?: number
}

const LEGEND_WIDTH = 72

/**
 * The body from the front and the back, side by side, with each muscle
 * coloured by how hard it works: green for a muscle that only helps,
 * through yellow and orange, to red for the busiest. VoiceOver reads the
 * worked muscles, busiest first.
 */
export function BodyMap({ load, height = 240 }: BodyMapProps) {
  const theme = useTheme()
  const heat = [theme.heatLow, theme.heatMid, theme.heatHigh, theme.heatMax]
  // Sorted in place: the phone has no `toSorted`, and `filter` copies.
  const lit = MUSCLES.filter((muscle) => (load[muscle] ?? 0) > 0).sort(
    (a, b) => (load[b] ?? 0) - (load[a] ?? 0),
  )
  const fillOf = (part: BodyPart) => {
    if (part.muscle === null) {
      return { fill: theme.textSecondary, opacity: 0.12 }
    }
    const value = load[part.muscle] ?? 0
    return value > 0
      ? { fill: rampHex(heat, value), opacity: 1 }
      : { fill: theme.textSecondary, opacity: 0.24 }
  }
  const figure = (parts: BodyPart[], label: string) => (
    <View style={styles.figure}>
      <Svg width={height / 2} height={height} viewBox="0 0 200 400">
        <Path d={SILHOUETTE} fill={theme.textSecondary} fillOpacity={0.12} />
        {parts.map((part) => {
          const { fill, opacity } = fillOf(part)
          return (
            <Path
              // Every outline in a view is different, so it is the key.
              key={part.d}
              d={part.d}
              fill={fill}
              fillOpacity={opacity}
            />
          )
        })}
        {parts
          .filter((part) => part.mirror)
          .map((part) => {
            const { fill, opacity } = fillOf(part)
            return (
              <Path
                key={`mirror ${part.d}`}
                d={part.d}
                fill={fill}
                fillOpacity={opacity}
                transform={MIRROR}
              />
            )
          })}
      </Svg>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  )
  return (
    <View
      style={styles.map}
      accessible
      accessibilityRole="image"
      accessibilityLabel={
        lit.length === 0
          ? 'Body map, no muscles worked'
          : `Muscles worked, most first: ${lit.map((muscle) => MUSCLE_NAMES[muscle]).join(', ')}`
      }
    >
      <View style={styles.row}>
        {figure(FRONT, 'Front')}
        {figure(BACK, 'Back')}
      </View>
      {lit.length > 0 && (
        <View style={styles.legend}>
          <ThemedText type="small" themeColor="textSecondary">
            Less work
          </ThemedText>
          <Svg width={LEGEND_WIDTH} height={6}>
            <Defs>
              <LinearGradient id="heat" x1="0" y1="0" x2="1" y2="0">
                {heat.map((colour, index) => (
                  <Stop
                    key={colour}
                    offset={index / (heat.length - 1)}
                    stopColor={colour}
                  />
                ))}
              </LinearGradient>
            </Defs>
            <Rect width={LEGEND_WIDTH} height={6} rx={3} fill="url(#heat)" />
          </Svg>
          <ThemedText type="small" themeColor="textSecondary">
            Most work
          </ThemedText>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  map: { alignItems: 'center', gap: Spacing.two },
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.four,
  },
  figure: { alignItems: 'center', gap: Spacing.one },
  legend: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
})
