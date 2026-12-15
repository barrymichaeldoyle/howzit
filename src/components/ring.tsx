import { useEffect, useId, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Circle, Defs, G, Mask } from 'react-native-svg'
import { mixHex } from '@/lib/colour'

const AnimatedCircle = Animated.createAnimatedComponent(Circle)

type RingProps = {
  // 0 to 1 for a ring part filled. Past 1, the excess goes round again
  // as a second lap on top, up to a full second lap at 2.
  progress: number
  size: number
  stroke: number
  color: string
  // 0 to 1, how far the ring will reach once what is planned is eaten.
  // Drawn greyed and faded under the fill, so it shows past the end of it.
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
  const target = Math.min(Math.max(progress, 0), 2)
  const ahead = Math.max(clamp(planned ?? 0), Math.min(target, 1))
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

  const maskId = `over${useId().replaceAll(/[^a-zA-Z0-9]/g, '')}`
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
          stroke={mixHex(color, '#808080', PLANNED_GREY)}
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
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.centre]}>{children}</View>
    </View>
  )
}

// The empty track, and what is planned: plainly apart from each other and
// from the fill, in both themes. Dimming alone left orange a darker orange
// that read as part of the fill, while lime dimmed to a clear olive. Greying
// the planned arc first makes both read as a ghost of their ring.
const TRACK_OPACITY = 0.15
const PLANNED_OPACITY = 0.5
const PLANNED_GREY = 0.4
// The second lap is cut into this many steps of shade, few enough to
// draw cheaply and too many to see apart at ring sizes.
const SEGMENTS = 48
// How far towards black the second lap starts. It brightens as it goes
// round, so the further over, the more vivid its end.
const DEEPEST = 0.4
const TIP_OPACITY = 0.35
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

function clamp(value: number): number {
  return Math.min(Math.max(value, 0), 1)
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
})
