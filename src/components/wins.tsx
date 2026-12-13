import * as Haptics from 'expo-haptics'
import { useEffect, useRef } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import { Card } from '@/components/card'
import { Icon, type IconName } from '@/components/icon'
import { Pop } from '@/components/pop'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { WIN_KEYS, type WinKey, type Wins } from '@/convex/lib/game'
import { useTheme } from '@/hooks/use-theme'

const WIN_COPY: Record<WinKey, { label: string; icon: IconName }> = {
  logged: { label: 'Logged', icon: 'meal' },
  protein: { label: 'Protein', icon: 'protein' },
  energy: { label: 'On target', icon: 'target' },
  trained: { label: 'Trained', icon: 'dumbbell' },
}

function countWins(wins: Wins): number {
  return WIN_KEYS.filter((key) => wins[key]).length
}

/**
 * The four things a day can earn, as medallions that fill in. With `live`,
 * a newly earned one swells and the phone gives a tap.
 */
type WinsCardProps = {
  wins: Wins
  live: boolean
}

export function WinsCard({ wins, live }: WinsCardProps) {
  const theme = useTheme()
  // At large text sizes four labels no longer fit across, so the
  // medallions go two by two.
  const roomy = useWindowDimensions().fontScale > 1.3
  const earned = countWins(wins)
  const before = useRef(earned)

  useEffect(() => {
    if (live && earned > before.current) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    }
    before.current = earned
  }, [earned, live])

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <ThemedText type="heading">{live ? "Today's wins" : 'Wins'}</ThemedText>
        <ThemedText type="label" themeColor="gold" numeric>
          {earned} of {WIN_KEYS.length}
        </ThemedText>
      </View>
      <View style={[styles.row, roomy && styles.grid]}>
        {WIN_KEYS.map((key) => {
          const { label, icon } = WIN_COPY[key]
          const on = wins[key]
          return (
            <View
              key={key}
              style={[styles.win, roomy ? styles.half : styles.quarter]}
              accessible
              accessibilityLabel={`${label}: ${on ? 'earned' : 'not yet'}`}
            >
              <Pop on={live && on}>
                <View
                  style={[
                    styles.medal,
                    on
                      ? { backgroundColor: theme.medal }
                      : { borderWidth: 2, borderColor: theme.track },
                  ]}
                >
                  <Icon
                    name={icon}
                    color={on ? theme.onMedal : theme.textSecondary}
                  />
                </View>
              </Pop>
              <ThemedText
                type="small"
                themeColor={on ? 'text' : 'textSecondary'}
              >
                {label}
              </ThemedText>
            </View>
          )
        })}
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.three },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    columnGap: Spacing.two,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  grid: { flexWrap: 'wrap', rowGap: Spacing.three },
  win: { alignItems: 'center', gap: Spacing.one },
  quarter: { flex: 1 },
  // A width, not a flex basis: with a basis the cells collapsed and
  // the labels vanished at large text sizes.
  half: { width: '50%' },
  medal: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
