import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { useTheme } from '@/hooks/use-theme'

const DOTS = [0, 1, 2] as const
const BEAT = 320

function Dot({ index }: { index: number }) {
  const theme = useTheme()
  const opacity = useSharedValue(0.3)

  useEffect(() => {
    opacity.value = withDelay(
      index * (BEAT / 2),
      withRepeat(
        withSequence(
          withTiming(1, { duration: BEAT }),
          withTiming(0.3, { duration: BEAT }),
        ),
        -1,
      ),
    )
  }, [index, opacity])

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }))
  return (
    <Animated.View
      style={[styles.dot, { backgroundColor: theme.textSecondary }, style]}
    />
  )
}

/** Three pulsing dots, shown while the coach is working on a reply. */
export function TypingDots() {
  return (
    <View
      style={styles.dots}
      accessible
      accessibilityLabel="The coach is replying"
    >
      {DOTS.map((index) => (
        <Dot key={index} index={index} />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  dots: { flexDirection: 'row', gap: 6, paddingVertical: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
})
