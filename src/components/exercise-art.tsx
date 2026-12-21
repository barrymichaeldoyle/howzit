import { useEffect } from 'react'
import { Image, Linking, Pressable, StyleSheet, View } from 'react-native'
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useTheme } from '@/hooks/use-theme'
import { EXERCISE_ART } from '@/lib/exercise-art'

const HOLD = 900
const FADE = 350
const LICENCE = 'https://creativecommons.org/licenses/by-sa/3.0/'

/**
 * How an exercise moves: its start and finish drawings, eased from one
 * to the other and back. With Reduce Motion on, the two sit side by side.
 * Nothing shows for an exercise without drawings.
 */
export function ExerciseArt({ id, name }: { id: string; name: string }) {
  const theme = useTheme()
  const page = { backgroundColor: theme.paper }
  const frames = EXERCISE_ART[id]
  const reduced = useReducedMotion()
  const finish = useSharedValue(0)

  useEffect(() => {
    if (frames === undefined || reduced) {
      return
    }
    finish.value = withRepeat(
      withSequence(
        withDelay(HOLD, withTiming(1, { duration: FADE })),
        withDelay(HOLD, withTiming(0, { duration: FADE })),
      ),
      -1,
    )
    return () => cancelAnimation(finish)
  }, [frames, reduced, finish])

  const startStyle = useAnimatedStyle(() => ({ opacity: 1 - finish.value }))
  const finishStyle = useAnimatedStyle(() => ({ opacity: finish.value }))

  if (frames === undefined) {
    return null
  }
  const [start, end] = frames
  return (
    <View style={styles.wrap}>
      {reduced ? (
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`${name}, drawn at the start and at the finish`}
          style={styles.pair}
        >
          {[start, end].map((source, index) => (
            <View key={index === 0 ? 'start' : 'finish'} style={styles.half}>
              <View style={[styles.paper, page, styles.small]}>
                <Image source={source} style={styles.fit} />
              </View>
              <ThemedText type="small" themeColor="textSecondary">
                {index === 0 ? 'Start' : 'Finish'}
              </ThemedText>
            </View>
          ))}
        </View>
      ) : (
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`${name}, moving from the start to the finish`}
          style={[styles.paper, page, styles.large]}
        >
          <Animated.Image source={start} style={[styles.fit, startStyle]} />
          <Animated.Image
            source={end}
            style={[styles.fit, styles.over, finishStyle]}
          />
        </View>
      )}
      <Pressable
        accessibilityRole="link"
        accessibilityHint="Opens the licence for these drawings"
        onPress={() => void Linking.openURL(LICENCE)}
      >
        <ThemedText type="small" themeColor="textSecondary">
          Drawing by Everkinetic via wger, CC BY-SA 3.0
        </ThemedText>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: Spacing.two },
  // White in both modes: see `paper` in the theme.
  paper: {
    borderRadius: 20,
    borderCurve: 'continuous',
    padding: Spacing.three,
    overflow: 'hidden',
  },
  large: { width: '100%', aspectRatio: 1.25 },
  small: { width: '100%', aspectRatio: 1 },
  pair: { flexDirection: 'row', gap: Spacing.three, alignSelf: 'stretch' },
  half: { flex: 1, alignItems: 'center', gap: Spacing.one },
  fit: { width: '100%', height: '100%', resizeMode: 'contain' },
  over: {
    position: 'absolute',
    top: Spacing.three,
    left: Spacing.three,
    right: Spacing.three,
    bottom: Spacing.three,
    width: undefined,
    height: undefined,
  },
})
