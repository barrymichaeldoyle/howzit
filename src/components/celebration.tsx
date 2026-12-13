import * as Haptics from 'expo-haptics'
import { useEffect, useRef, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Icon } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { ARRIVE_MS, EASE_OUT } from '@/constants/motion'
import { Spacing } from '@/constants/theme'
import { useGame } from '@/hooks/use-game'
import { useTheme } from '@/hooks/use-theme'
import { useToday } from '@/hooks/use-today'

type Cheer = { key: string; title: string; detail: string }

const SHOW_MS = 4500
const DAY_MILESTONES = new Set([10, 25, 50, 100, 200, 365])

/**
 * A banner over every tab for the moment something is earned: a badge, a
 * level, a round number of days logged. It compares each update with the one before,
 * so it only cheers for things that happen while the app is open, and
 * never replays old ones on launch.
 */
export function Celebration() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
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
          title: `New badge: ${badge.title}`,
          detail: badge.detail,
        })
      }
    }
    if (level > was.level) {
      cheers.push({
        key: `level-${level}`,
        title: `Level ${level}`,
        detail: levelTitle,
      })
    }
    if (days > was.days && DAY_MILESTONES.has(days)) {
      cheers.push({
        key: `days-${days}`,
        title: `${days} days logged`,
        detail: 'Every one of them counts.',
      })
    }
    if (cheers.length > 0) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      // An update from the server, not a render, is what adds to the queue.
      // oxlint-disable-next-line react/set-state-in-effect
      setQueue((current) => [...current, ...cheers])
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
    return () => clearTimeout(timer)
  }, [showingKey])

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
        entering={FadeInUp.duration(ARRIVE_MS).easing(EASE_OUT)}
        exiting={FadeOutUp}
      >
        <Pressable
          accessibilityRole="alert"
          accessibilityLabel={`${showing.title}. ${showing.detail}`}
          onPress={() => setQueue((current) => current.slice(1))}
          style={[styles.banner, { backgroundColor: theme.medal }]}
        >
          <View style={[styles.medal, { backgroundColor: theme.onMedal }]}>
            <Icon name="check" color={theme.medal} />
          </View>
          <View style={styles.text}>
            <ThemedText type="label" themeColor="onMedal">
              {showing.title}
            </ThemedText>
            <ThemedText type="small" themeColor="onMedal">
              {showing.detail}
            </ThemedText>
          </View>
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
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  medal: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1 },
})
