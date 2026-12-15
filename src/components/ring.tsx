import { useEffect, useId, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Circle, Defs, G, Mask, Rect } from 'react-native-svg'
import { mixHex } from '@/lib/colour'

const AnimatedCircle = Animated.createAnimatedComponent(Circle)
const AnimatedRect = Animated.createAnimatedComponent(Rect)

type RingProps = {
  // 0 to 1 for a ring part filled. Past 1, the excess goes round again
  // as a second lap on top, up to a full second lap at 2.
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
  const target = Math.min(Math.max(progress, 0), 2)
  const shown = useSharedValue(target)

  useEffect(() => {
    shown.value = withTiming(target, {
      duration: 700,
      easing: Easing.out(Easing.exp),
    })
  }, [shown, target])

  const fill = useAnimatedProps(() => ({
    // The gap is longer than the ring, so a round cap never shows at zero.
    strokeDasharray: [
      circumference * Math.min(shown.value, 1),
      circumference * 2,
    ],
    strokeOpacity: shown.value > 0.002 ? 1 : 0,
  }))

  // The part past the target, as a second lap over the first. It masks a
  // ring of shaded segments, so the lap starts in the ring's own colour
  // and deepens the further past the target it goes.
  const overArc = useAnimatedProps(() => ({
    strokeDasharray: [
      circumference * Math.max(shown.value - 1, 0),
      circumference * 2,
    ],
    strokeOpacity: shown.value > 1.002 ? 1 : 0,
  }))

  // A dark edge where the second lap ends, so it reads as lying on top.
  const tip = useAnimatedProps(() => {
    // Nudged ahead of the arc's end, so it shows only past the round cap.
    const angle =
      (Math.max(shown.value - 1, 0) * 2 - 0.5) * Math.PI + TIP_LEAD / radius
    return {
      cx: size / 2 + radius * Math.cos(angle),
      cy: size / 2 + radius * Math.sin(angle),
      fillOpacity: shown.value > 1.002 ? TIP_OPACITY : 0,
    }
  })

  // A notch at twelve o'clock marks the target once the fill goes past
  // it, so the second lap reads as over.
  const notch = useAnimatedProps(() => ({
    fillOpacity: shown.value > 1.002 ? NOTCH_OPACITY : 0,
  }))

  const id = useId().replaceAll(/[^a-zA-Z0-9]/g, '')
  const maskId = `over${id}`
  const segment = circumference / SEGMENTS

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
          animatedProps={fill}
          // Start at twelve o'clock instead of three.
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        <AnimatedCircle r={stroke / 2} fill="#000000" animatedProps={tip} />
        <Defs>
          <Mask
            id={maskId}
            maskUnits="userSpaceOnUse"
            x={0}
            y={0}
            width={size}
            height={size}
          >
            <AnimatedCircle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke="#FFFFFF"
              strokeWidth={stroke}
              strokeLinecap="round"
              fill="none"
              animatedProps={overArc}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          </Mask>
        </Defs>
        <G mask={`url(#${maskId})`}>
          {Array.from({ length: SEGMENTS }, (_, index) => (
            <Circle
              key={index}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={mixHex(
                color,
                '#000000',
                shadeAt((index + 0.5) / SEGMENTS, target - 1),
              )}
              strokeWidth={stroke}
              fill="none"
              // A hair longer than its share, so no seam shows between.
              strokeDasharray={[segment + 1, circumference]}
              strokeDashoffset={-segment * index}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          ))}
          {/* The lap's round start cap reaches back past twelve o'clock,
              where the brightest segment sits. Give that sliver the
              lap's starting shade, so the cap matches the lap. */}
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={mixHex(color, '#000000', DEEPEST)}
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={[stroke, circumference]}
            strokeDashoffset={stroke - circumference}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </G>
        <AnimatedRect
          x={size / 2 - NOTCH_WIDTH / 2}
          y={0}
          width={NOTCH_WIDTH}
          height={stroke}
          fill="#000000"
          animatedProps={notch}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.centre]}>{children}</View>
    </View>
  )
}

// The empty track: plainly apart from the fill in both themes.
const TRACK_OPACITY = 0.15
// The second lap is cut into this many steps of shade, few enough to
// draw cheaply and too many to see apart at ring sizes.
const SEGMENTS = 48
// How far towards black the second lap starts. It brightens as it goes
// round, so the further over, the more vivid its end.
const DEEPEST = 0.4
const TIP_OPACITY = 0.35
const NOTCH_WIDTH = 2.5
const NOTCH_OPACITY = 0.6
const TIP_LEAD = 2.5

/**
 * How deep the second lap is at a point round it, 0 to 1 of the circle,
 * when the lap is `lap` long. The shade spans the lap as it stands, so its
 * end is always the ring's own colour. Fixed per value rather than per
 * animation frame: the colours settle as the arc finishes sweeping.
 */
function shadeAt(at: number, lap: number): number {
  return lap <= 0 ? DEEPEST : DEEPEST * (1 - Math.min(at / lap, 1))
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
})
