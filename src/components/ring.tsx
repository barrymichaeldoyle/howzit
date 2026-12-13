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
  children?: ReactNode
}

/**
 * A circular progress ring with its children centred inside. The track is
 * the ring's own colour, dimmed, and the fill sweeps to a new value when
 * the number changes, which is the moment the coach has logged something.
 */
export function Ring({ progress, size, stroke, color, children }: RingProps) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const target = Math.min(Math.max(progress, 0), 1)
  const shown = useSharedValue(target)

  useEffect(() => {
    shown.value = withTiming(target, {
      duration: 700,
      easing: Easing.out(Easing.exp),
    })
  }, [shown, target])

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
          strokeOpacity={0.2}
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
          animatedProps={fill}
          // Start at twelve o'clock instead of three.
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.centre]}>{children}</View>
    </View>
  )
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
})
