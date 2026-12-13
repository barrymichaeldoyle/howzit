import { useEffect, useRef, type ReactNode } from 'react'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'

/**
 * Gives its children a short bounce each time `on` turns true after the
 * first render, for the moment something is earned.
 */
export function Pop({ on, children }: { on: boolean; children: ReactNode }) {
  const scale = useSharedValue(1)
  const was = useRef(on)

  useEffect(() => {
    if (on && !was.current) {
      scale.value = withSequence(
        withTiming(1.25, { duration: 140 }),
        withSpring(1, { damping: 9, stiffness: 180 }),
      )
    }
    was.current = on
  }, [on, scale])

  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }))
  return <Animated.View style={style}>{children}</Animated.View>
}
