import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Icon } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useActiveWorkout } from '@/hooks/use-lifts'
import { useTheme } from '@/hooks/use-theme'

/**
 * The way back to a workout left open, so stepping out to ask the coach
 * or check something never strands it. Nothing shows when none is open.
 */
export function ActiveWorkout() {
  const theme = useTheme()
  const active = useActiveWorkout()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  if (active === null) {
    return null
  }
  const minutes = Math.max(0, Math.floor((now - active.startedAt) / 60_000))
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${active.title}, ${minutes} minutes in. Back to your sets`}
      onPress={() =>
        router.push({
          pathname: '/gym',
          params: active.planId === null ? {} : { planId: active.planId },
        })
      }
      style={({ pressed }) => [
        styles.bar,
        { backgroundColor: theme.training, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <Icon name="dumbbell" color={theme.background} size={18} />
      <View style={styles.words}>
        <ThemedText type="label" style={{ color: theme.background }}>
          {active.title}
        </ThemedText>
        <ThemedText type="small" style={{ color: theme.background }}>
          {`${minutes} min in · back to your sets`}
        </ThemedText>
      </View>
      <Icon name="forward" color={theme.background} size={16} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderRadius: 20,
    borderCurve: 'continuous',
  },
  words: { flex: 1 },
})
