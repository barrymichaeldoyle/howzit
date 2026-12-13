import * as Haptics from 'expo-haptics'
import { useEffect, useRef, useState } from 'react'
import { PanResponder, Pressable, StyleSheet, View } from 'react-native'
import Animated, {
  FadeIn,
  FadeInUp,
  FadeOutUp,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { BadgeArt } from '@/components/badge-art'
import { Icon, type IconName } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { ARRIVE_MS, EASE_OUT } from '@/constants/motion'
import { Spacing } from '@/constants/theme'
import type { Badge } from '@/convex/lib/game'
import { useGame } from '@/hooks/use-game'
import { useTheme } from '@/hooks/use-theme'
import { useToday } from '@/hooks/use-today'

type Cheer = {
  key: string
  // Said above the title: what kind of thing was earned.
  kind: string
  title: string
  detail: string
  // A badge shows its own medal. Anything else shows an icon.
  art: { badge: Badge } | { icon: IconName }
}

const SHOW_MS = 5500
// The medal lands this long after the banner starts to arrive.
const MEDAL_DELAY_MS = 140
const MEDAL_SIZE = 52
const SWIPE_AWAY = 16
const DAY_MILESTONES = new Set([10, 25, 50, 100, 200, 365])

/** The medal on the banner. It grows into place, and a glint crosses it. */
function Medal({ cheer, still }: { cheer: Cheer; still: boolean }) {
  const theme = useTheme()
  const scale = useSharedValue(still ? 1 : 0.5)
  const glint = useSharedValue(0)
  useEffect(() => {
    if (still) {
      return
    }
    scale.value = withDelay(
      MEDAL_DELAY_MS,
      withTiming(1, { duration: ARRIVE_MS, easing: EASE_OUT }),
    )
    glint.value = withDelay(
      MEDAL_DELAY_MS + ARRIVE_MS,
      withSequence(
        withTiming(1, { duration: 260, easing: EASE_OUT }),
        withTiming(0, { duration: 420, easing: EASE_OUT }),
      ),
    )
  }, [still, scale, glint])
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }))
  const shine = useAnimatedStyle(() => ({
    opacity: glint.value,
    transform: [{ scale: 0.6 + glint.value * 0.4 }],
  }))
  return (
    <Animated.View style={grow}>
      {'badge' in cheer.art ? (
        <BadgeArt
          group={cheer.art.badge.group}
          goal={cheer.art.badge.goal}
          earned
          inverted
          size={MEDAL_SIZE}
        />
      ) : (
        <View style={[styles.medal, { backgroundColor: theme.onMedal }]}>
          <Icon name={cheer.art.icon} color={theme.medal} size={26} />
        </View>
      )}
      <Animated.View style={[styles.glint, shine]}>
        <Icon name="sparkles" color={theme.onMedal} size={18} />
      </Animated.View>
    </Animated.View>
  )
}

// A first import from Apple Health can earn several things at once. A few
// banners are a treat and a dozen are a queue to sit through. The rest are
// on Progress.
const MAX_QUEUE = 3

/**
 * A banner over every tab for the moment something is earned: a badge, a
 * level, a round number of days logged. It compares each update with the one before,
 * so it only cheers for things that happen while the app is open, and
 * never replays old ones on launch.
 */
export function Celebration() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const still = useReducedMotion()
  const game = useGame(useToday())
  const [queue, setQueue] = useState<Cheer[]>([])
  const before = useRef<{
    level: number
    days: number
    badges: Set<string>
  } | null>(null)

  const level = game?.level.level
  const levelTitle = game?.level.title
  const days = game?.days.total
  const earned = game?.badges.filter((badge) => badge.earned)
  const earnedKey = earned?.map((badge) => badge.id).join(',')

  useEffect(() => {
    if (
      level === undefined ||
      days === undefined ||
      earned === undefined ||
      levelTitle === undefined
    ) {
      return
    }
    const was = before.current
    before.current = {
      level,
      days,
      badges: new Set(earned.map((badge) => badge.id)),
    }
    if (was === null) {
      return
    }
    const cheers: Cheer[] = []
    for (const badge of earned) {
      if (!was.badges.has(badge.id)) {
        cheers.push({
          key: `badge-${badge.id}`,
          kind: 'Badge earned',
          title: badge.title,
          detail: badge.cheer,
          art: { badge },
        })
      }
    }
    if (level > was.level) {
      cheers.push({
        key: `level-${level}`,
        kind: 'Level up',
        title: `Level ${level}: ${levelTitle}`,
        detail:
          'Points from logging, protein, training and weigh-ins got you here.',
        art: { icon: 'star' },
      })
    }
    if (days > was.days && DAY_MILESTONES.has(days)) {
      cheers.push({
        key: `days-${days}`,
        kind: 'Milestone',
        title: `${days} days logged`,
        detail: 'Every one of them counts, whenever they happened.',
        art: { icon: 'calendar' },
      })
    }
    if (cheers.length > 0) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      // An update from the server, not a render, is what adds to the queue.
      // oxlint-disable-next-line react/set-state-in-effect
      setQueue((current) => [...current, ...cheers].slice(0, MAX_QUEUE))
    }
    // `earnedKey` stands in for `earned`, which is a new array every render.
    // oxlint-disable-next-line react-hooks/exhaustive-deps, react/exhaustive-effect-dependencies
  }, [level, levelTitle, days, earnedKey])

  const showing = queue[0]
  const showingKey = showing?.key
  useEffect(() => {
    if (showingKey === undefined) {
      return
    }
    const timer = setTimeout(
      () => setQueue((current) => current.slice(1)),
      SHOW_MS,
    )
    // A lighter tap as the medal lands, after the one for the banner.
    const landed = setTimeout(
      () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
      MEDAL_DELAY_MS + ARRIVE_MS,
    )
    return () => {
      clearTimeout(timer)
      clearTimeout(landed)
    }
  }, [showingKey])

  const dismiss = () => setQueue((current) => current.slice(1))
  // A flick upwards sends it away, the way a notification goes.
  const swipe = PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) =>
      gesture.dy < -6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dy < -SWIPE_AWAY) {
        dismiss()
      }
    },
  })

  if (showing === undefined) {
    return null
  }
  return (
    <View
      pointerEvents="box-none"
      style={[styles.layer, { top: insets.top + Spacing.two }]}
    >
      <Animated.View
        key={showing.key}
        entering={
          still ? FadeIn : FadeInUp.duration(ARRIVE_MS).easing(EASE_OUT)
        }
        exiting={FadeOutUp}
        style={styles.lift}
        {...swipe.panHandlers}
      >
        <Pressable
          accessibilityRole="alert"
          accessibilityLabel={`${showing.kind}: ${showing.title}. ${showing.detail}`}
          accessibilityHint="Dismisses this"
          onPress={dismiss}
          style={[styles.banner, { backgroundColor: theme.medal }]}
        >
          {/* A sheen across the yellow, lighter at the top left. */}
          <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs>
              <LinearGradient id="banner" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.5} />
                <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0} />
                <Stop offset="1" stopColor="#B36B00" stopOpacity={0.28} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#banner)" />
          </Svg>
          <Medal cheer={showing} still={still} />
          <Animated.View
            style={styles.text}
            entering={
              still
                ? FadeIn
                : FadeIn.delay(MEDAL_DELAY_MS + 80).duration(ARRIVE_MS)
            }
          >
            <ThemedText
              type="small"
              themeColor="onMedal"
              style={styles.kind}
              maxFontSizeMultiplier={1.6}
            >
              {showing.kind}
            </ThemedText>
            <ThemedText type="heading" themeColor="onMedal">
              {showing.title}
            </ThemedText>
            <ThemedText type="small" themeColor="onMedal">
              {showing.detail}
            </ThemedText>
          </Animated.View>
        </Pressable>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
  },
  // The shadow sits outside the banner, which clips its sheen.
  lift: {
    borderRadius: 24,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 24,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  medal: {
    width: MEDAL_SIZE,
    height: MEDAL_SIZE,
    borderRadius: MEDAL_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glint: { position: 'absolute', top: -6, right: -8 },
  text: { flex: 1, gap: 1 },
  kind: {
    fontWeight: 700,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    opacity: 0.75,
  },
})
