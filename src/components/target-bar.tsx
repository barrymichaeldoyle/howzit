import { useEffect, useId } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { ThemedText } from '@/components/themed-text'
import { Spacing, type ThemeColor } from '@/constants/theme'
import { useTheme } from '@/hooks/use-theme'
import { Icon } from '@/components/icon'
import {
  isGood,
  planEffect,
  standing,
  standingWords,
  type Goal,
  type Range,
} from '@/lib/standing'

type TargetBarProps = {
  label: string
  eaten: number
  target: number | undefined
  unit: string
  color: ThemeColor
  // Which way the target points. Energy by default.
  goal?: Goal
  // What the meals still planned for the day add, and what to call them.
  planned?: number
  plannedAs?: string
  range?: Range | undefined
  // Smaller, for under a card in the chat.
  compact?: boolean
  // What follows "3 of 8 glasses". Food is eaten.
  tallyWord?: string
}

/**
 * How a day stands against one target. The big figure is what is left, or
 * how far past it, since that is what the person acts on. A tick marks the
 * good states, on target or a floor reached, and nothing is drawn in a
 * warning colour: logging honestly should never feel like being told off. The bar shows food
 * eaten in the kind's colour, and meals still planned after it in violet,
 * as on plan cards. A line marks the target, so anything past it reads as
 * over without a second lap round a ring. For energy the range that counts
 * as on target is shaded, so a fill just past the line still reads as fine.
 */
export function TargetBar({
  label,
  eaten,
  target,
  unit,
  color,
  goal = 'band',
  planned = 0,
  plannedAs = 'Planned',
  range,
  compact = false,
  tallyWord = 'eaten',
}: TargetBarProps) {
  const theme = useTheme()
  // At large text sizes the label and the figure no longer share a line.
  const { fontScale } = useWindowDimensions()
  const roomy = fontScale > 1.3
  const ate = Math.round(eaten)
  const ahead = Math.round(planned)
  // A little room past the target, so its mark never sits on the very end.
  // The on-target range is shaded, so it needs room on the bar too.
  const band = goal === 'band' && target !== undefined ? range : undefined
  const scale = Math.max(target ?? 0, band?.max ?? 0, eaten + planned) * 1.04
  const eatenShare = scale > 0 ? eaten / scale : 0
  const reachShare = scale > 0 ? (eaten + planned) / scale : 0
  const now =
    target === undefined ? undefined : standing(eaten, target, goal, range)

  const shownEaten = useSharedValue(eatenShare)
  const shownReach = useSharedValue(reachShare)
  useEffect(() => {
    const timing = { duration: 700, easing: Easing.out(Easing.exp) }
    shownEaten.value = withTiming(eatenShare, timing)
    shownReach.value = withTiming(reachShare, timing)
  }, [shownEaten, eatenShare, shownReach, reachShare])
  const eatenStyle = useAnimatedStyle(() => ({
    width: `${shownEaten.value * 100}%`,
    opacity: shownEaten.value > 0.002 ? 1 : 0,
  }))
  // The plan is drawn from the start, under the eaten part, so the eaten
  // part's round end sits on it and the two read as one bar.
  const reachStyle = useAnimatedStyle(() => ({
    width: `${shownReach.value * 100}%`,
    opacity: shownReach.value > shownEaten.value + 0.002 ? 1 : 0,
  }))

  const figure =
    now === undefined
      ? { value: `${ate}`, words: unit }
      : standingWords(now, unit, goal)
  const good = now !== undefined && isGood(now)
  const effect =
    target === undefined
      ? undefined
      : planEffect(eaten, planned, target, goal, range)
  const tally =
    target === undefined
      ? undefined
      : goal === 'ceiling'
        ? `${ate} ${unit} eaten, keep under ${Math.round(target)}`
        : `${ate} of ${Math.round(target)} ${unit} ${tallyWord}`
  const height = compact ? 6 : 12

  return (
    <View
      style={compact ? styles.compact : styles.row}
      accessible
      accessibilityLabel={[
        `${label}: ${figure.value} ${figure.words}`.trim(),
        tally,
        effect === undefined
          ? undefined
          : `${plannedAs}, ${ahead} ${unit}, ${effect}`,
      ]
        .filter((part) => part !== undefined)
        .join('. ')}
    >
      <View style={[styles.top, roomy && styles.stacked]}>
        <ThemedText type={compact ? 'small' : 'label'}>{label}</ThemedText>
        <View style={[styles.figureRow, roomy && styles.figureRowStacked]}>
          {good && (
            <Icon
              name="check"
              color={theme[color]}
              // Grows with the figure beside it, which stops at 1.6 times.
              size={(compact ? 14 : 20) * Math.min(fontScale, 1.6)}
            />
          )}
          {/* Separate from the words, so the big number can stop growing
              while the words that say which way it is keep up with the
              rest of the text. */}
          <ThemedText
            type={compact ? 'label' : 'figure'}
            numeric
            // Only the big figure stops early. A small one grows as text.
            maxFontSizeMultiplier={compact ? 0 : 1.6}
            style={{ color: theme[color] }}
          >
            {figure.value}
          </ThemedText>
          {figure.words !== '' && (
            <ThemedText type="small" themeColor="textSecondary">
              {figure.words}
            </ThemedText>
          )}
        </View>
      </View>
      {target !== undefined && (
        <View style={[styles.bar, { height, marginVertical: height / 2 }]}>
          <View
            style={[
              StyleSheet.absoluteFill,
              styles.round,
              { backgroundColor: theme[color], opacity: TRACK_OPACITY },
            ]}
          />
          {band !== undefined && (
            <View
              style={[
                styles.band,
                {
                  left: `${(band.min / scale) * 100}%`,
                  width: `${((band.max - band.min) / scale) * 100}%`,
                  backgroundColor: theme[color],
                  opacity: BAND_OPACITY,
                },
              ]}
            />
          )}
          <Animated.View
            style={[
              styles.segment,
              styles.round,
              { backgroundColor: theme.planned },
              reachStyle,
            ]}
          />
          <Animated.View
            style={[
              styles.segment,
              styles.round,
              styles.clip,
              { backgroundColor: theme[color] },
              eatenStyle,
            ]}
          >
            {(color === 'energy' || color === 'protein') && (
              <Sweep from={theme[`${color}From`]} to={theme[`${color}To`]} />
            )}
          </Animated.View>
          <View
            style={[
              styles.mark,
              {
                left: `${((target ?? 0) / scale) * 100}%`,
                top: -height / 2,
                bottom: -height / 2,
                backgroundColor: theme.text,
              },
            ]}
          />
        </View>
      )}
      {target !== undefined && (
        <ThemedText type="small" themeColor="textSecondary" numeric>
          {effect === undefined ? (
            tally
          ) : (
            <>
              <ThemedText type="small" numeric style={{ color: theme.planned }}>
                {`${plannedAs} ${ahead}`}
              </ThemedText>
              {` ${effect}`}
            </>
          )}
        </ThemedText>
      )}
    </View>
  )
}

/** A gradient from the start of the eaten part to its tip. */
function Sweep({ from, to }: { from: string; to: string }) {
  const id = useId()
  return (
    <Svg width="100%" height="100%">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={from} />
          <Stop offset="1" stopColor={to} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  )
}

const TRACK_OPACITY = 0.18
// Between the track and the fill, so the range reads without competing.
const BAND_OPACITY = 0.4

const styles = StyleSheet.create({
  row: { gap: Spacing.one },
  compact: { gap: 2 },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: Spacing.two,
  },
  stacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 0 },
  figureRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    alignItems: 'baseline',
    columnGap: Spacing.one,
    flexShrink: 1,
  },
  figureRowStacked: { justifyContent: 'flex-start' },
  bar: { position: 'relative' },
  round: { borderRadius: 999 },
  clip: { overflow: 'hidden' },
  segment: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  band: { position: 'absolute', top: 0, bottom: 0, borderRadius: 2 },
  mark: { position: 'absolute', width: 2, marginLeft: -1, borderRadius: 1 },
})
