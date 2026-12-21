import { useLocalSearchParams } from 'expo-router'
import { ScrollView, StyleSheet, View } from 'react-native'
import { BadgeArt } from '@/components/badge-art'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import type { BadgeGroup } from '@/convex/lib/game'
import { useGame } from '@/hooks/use-game'
import { useTheme } from '@/hooks/use-theme'
import { useToday } from '@/hooks/use-today'
import { longDay } from '@/lib/format'

// What each count is counting, for "3 of 7 days".
const UNIT: Record<BadgeGroup, [one: string, many: string]> = {
  days: ['day logged', 'days logged'],
  protein: ['protein day', 'protein days'],
  energy: ['day on target', 'days on target'],
  sweep: ['clean sweep', 'clean sweeps'],
  training: ['training day', 'training days'],
  weight: ['weigh-in', 'weigh-ins'],
  plans: ['plan done', 'plans done'],
  weeks: ['steady week', 'steady weeks'],
}

/** One badge: what it is for, how far along it is and when it was earned. */
export default function BadgeScreen() {
  const theme = useTheme()
  const { id } = useLocalSearchParams<{ id: string }>()
  const game = useGame(useToday())
  const badge = game?.badges.find((candidate) => candidate.id === id)
  if (badge === undefined) {
    return null
  }
  const [one, many] = UNIT[badge.group]
  const share = badge.have / badge.goal
  return (
    <ScrollView
      contentContainerStyle={styles.page}
      style={{ backgroundColor: theme.backgroundElement }}
    >
      <BadgeArt
        group={badge.group}
        goal={badge.goal}
        earned={badge.earned}
        have={badge.have}
        size={112}
      />
      <View style={styles.words}>
        <ThemedText
          type="label"
          themeColor={badge.earned ? 'gold' : 'textSecondary'}
        >
          {badge.earned ? 'Earned' : 'Not yet earned'}
        </ThemedText>
        <ThemedText type="title" accessibilityRole="header" style={styles.mid}>
          {badge.title}
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.mid}>
          {badge.earned ? badge.cheer : `${badge.detail}.`}
        </ThemedText>
      </View>
      {badge.earned ? (
        badge.earnedOn !== null && (
          <ThemedText
            type="label"
            themeColor="textSecondary"
            style={styles.mid}
          >
            Earned on {longDay(badge.earnedOn)}
          </ThemedText>
        )
      ) : (
        <View
          style={styles.progress}
          accessible
          accessibilityLabel={`${badge.have} of ${badge.goal} ${many}`}
        >
          <View style={[styles.bar, { backgroundColor: theme.track }]}>
            <View
              style={[
                styles.fill,
                {
                  backgroundColor: theme.textSecondary,
                  width: `${Math.max(share * 100, share > 0 ? 4 : 0)}%`,
                },
              ]}
            />
          </View>
          <ThemedText
            type="label"
            themeColor="textSecondary"
            numeric
            style={styles.mid}
          >
            {badge.have} of {badge.goal} {badge.goal === 1 ? one : many}
          </ThemedText>
        </View>
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  page: {
    alignItems: 'center',
    gap: Spacing.four,
    padding: Spacing.four,
    paddingTop: Spacing.five + Spacing.three,
  },
  words: { alignItems: 'center', gap: Spacing.one },
  mid: { textAlign: 'center' },
  progress: { alignSelf: 'stretch', alignItems: 'center', gap: Spacing.two },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden', alignSelf: 'stretch' },
  fill: { height: 8, borderRadius: 4 },
})
