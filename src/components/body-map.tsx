import { StyleSheet, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { MUSCLE_NAMES, MUSCLES, type MuscleLoad } from '@/convex/lib/exercises'
import { useTheme } from '@/hooks/use-theme'
import { BACK, FRONT, MIRROR, type BodyPart } from '@/lib/body-paths'

type BodyMapProps = {
  // 0 to 1 a muscle. Left out is resting.
  load: MuscleLoad
  // The height of each figure. The width is half of it.
  height?: number
}

// A muscle that only helps shows faintly, and one doing the most is the
// full training colour. The curve keeps a busy session from lighting
// everything the same blue.
const LIGHTEST = 0.2
const CURVE = 1.6

/**
 * The body from the front and the back, side by side, with each muscle
 * lit by how hard it works. VoiceOver reads the lit muscles, busiest
 * first.
 */
export function BodyMap({ load, height = 240 }: BodyMapProps) {
  const theme = useTheme()
  // Sorted in place: the phone has no `toSorted`, and `filter` copies.
  const lit = MUSCLES.filter((muscle) => (load[muscle] ?? 0) > 0).sort(
    (a, b) => (load[b] ?? 0) - (load[a] ?? 0),
  )
  const fillOf = (part: BodyPart) => {
    if (part.muscle === null) {
      return { fill: theme.textSecondary, opacity: 0.14 }
    }
    const value = load[part.muscle] ?? 0
    return value > 0
      ? {
          fill: theme.training,
          opacity: LIGHTEST + (1 - LIGHTEST) * value ** CURVE,
        }
      : { fill: theme.textSecondary, opacity: 0.26 }
  }
  const figure = (parts: BodyPart[], label: string) => (
    <View style={styles.figure}>
      <Svg width={height / 2} height={height} viewBox="0 0 200 400">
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
      style={styles.row}
      accessible
      accessibilityRole="image"
      accessibilityLabel={
        lit.length === 0
          ? 'Body map, no muscles worked'
          : `Muscles worked: ${lit.map((muscle) => MUSCLE_NAMES[muscle]).join(', ')}`
      }
    >
      {figure(FRONT, 'Front')}
      {figure(BACK, 'Back')}
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.four,
  },
  figure: { alignItems: 'center', gap: Spacing.one },
})
