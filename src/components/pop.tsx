import { useEffect, useRef, type ReactNode } from 'react'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { EASE_OUT } from '@/constants/motion'

/**
 * Swells its children once and settles them each time `on` turns true after the
 * first render, for the moment something is earned.
 */
export function Pop({ on, children }: { on: boolean; children: ReactNode }) {
  const scale = useSharedValue(1)
  const was = useRef(on)

  useEffect(() => {
    if (on && !was.current) {
      scale.value = withSequence(
        withTiming(1.12, { duration: 120, easing: EASE_OUT }),
        withTiming(1, { duration: 260, easing: EASE_OUT }),
      )
    }
    was.current = on
  }, [on, scale])

  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }))
  return <Animated.View style={style}>{children}</Animated.View>
}
