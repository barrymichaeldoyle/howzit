import { useEffect, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Circle } from 'react-native-svg'

const AnimatedCircle = Animated.createAnimatedComponent(Circle)

type RingProps = {
  // 0 to 1. Values above 1 draw a full ring.
  progress: number
  size: number
  stroke: number
  color: string
  // 0 to 1, how far the ring will reach once what is planned is eaten.
  // Drawn faded under the fill, so it shows past the end of it.
  planned?: number | undefined
  children?: ReactNode
}

/**
 * A circular progress ring with its children centred inside. The track is
 * the ring's own colour, dimmed, and the fill sweeps to a new value when
 * the number changes, which is the moment the coach has logged something.
 */
export function Ring({
  progress,
  size,
  stroke,
  color,
  planned,
  children,
}: RingProps) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const target = clamp(progress)
  const ahead = Math.max(clamp(planned ?? 0), target)
  const shown = useSharedValue(target)
  const reach = useSharedValue(ahead)

  useEffect(() => {
    shown.value = withTiming(target, {
      duration: 700,
      easing: Easing.out(Easing.exp),
    })
    reach.value = withTiming(ahead, {
      duration: 700,
      easing: Easing.out(Easing.exp),
    })
  }, [shown, target, reach, ahead])

  const plannedArc = useAnimatedProps(() => ({
    strokeDasharray: [circumference * reach.value, circumference * 2],
    strokeOpacity: reach.value > shown.value + 0.002 ? PLANNED_OPACITY : 0,
  }))

  const fill = useAnimatedProps(() => ({
    // The gap is longer than the ring, so a round cap never shows at zero.
    strokeDasharray: [circumference * shown.value, circumference * 2],
    strokeOpacity: shown.value > 0.002 ? 1 : 0,
  }))

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeOpacity={TRACK_OPACITY}
          strokeWidth={stroke}
          fill="none"
        />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          animatedProps={plannedArc}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          animatedProps={fill}
          // Start at twelve o'clock instead of three.
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.centre]}>{children}</View>
    </View>
  )
}

// The empty track, and what is planned: plainly apart from each other and
// from the fill, in both themes.
const TRACK_OPACITY = 0.15
const PLANNED_OPACITY = 0.5

function clamp(value: number): number {
  return Math.min(Math.max(value, 0), 1)
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
})
