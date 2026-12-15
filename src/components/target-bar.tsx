import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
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
 * over without a second lap round a ring.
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
  const ate = Math.round(eaten)
  const ahead = Math.round(planned)
  // A little room past the target, so its mark never sits on the very end.
  const scale = Math.max(target ?? 0, eaten + planned) * 1.04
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
      <View style={styles.top}>
        <ThemedText type={compact ? 'small' : 'label'}>{label}</ThemedText>
        <View style={styles.figureRow}>
          {good && (
            <Icon name="check" color={theme[color]} size={compact ? 14 : 20} />
          )}
          <ThemedText style={styles.figure} maxFontSizeMultiplier={1.6}>
            <ThemedText
              type={compact ? 'label' : 'figure'}
              numeric
              style={{ color: theme[color] }}
            >
              {figure.value}
            </ThemedText>
            {figure.words !== '' && (
              <ThemedText type="small" themeColor="textSecondary">
                {` ${figure.words}`}
              </ThemedText>
            )}
          </ThemedText>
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
              { backgroundColor: theme[color] },
              eatenStyle,
            ]}
          />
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

const TRACK_OPACITY = 0.18

const styles = StyleSheet.create({
  row: { gap: Spacing.one },
  compact: { gap: 2 },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: Spacing.two,
  },
  figureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    flexShrink: 1,
  },
  figure: { flexShrink: 1, textAlign: 'right' },
  bar: { position: 'relative' },
  round: { borderRadius: 999 },
  segment: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  mark: { position: 'absolute', width: 2, marginLeft: -1, borderRadius: 1 },
})
