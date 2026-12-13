import { useRouter } from 'expo-router'
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { BadgeArt } from '@/components/badge-art'
import { Card } from '@/components/card'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import type { Badge } from '@/convex/lib/game'

/** What VoiceOver says for a badge: its name, its state and how far along. */
function badgeLabel(badge: Badge): string {
  return `${badge.title}. ${badge.earned ? 'Earned' : `Locked, ${badge.have} of ${badge.goal}`}. ${badge.detail}.`
}

/**
 * Every badge as a medal in a grid, in the order they are usually earned.
 * Tapping one opens what it is for.
 */
export function BadgesCard({ badges }: { badges: Badge[] }) {
  const router = useRouter()
  // Three across, or two when the text is large enough to need the room.
  const roomy = useWindowDimensions().fontScale > 1.3
  const earned = badges.filter((badge) => badge.earned).length
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <ThemedText type="heading">Badges</ThemedText>
        <ThemedText type="label" themeColor="gold" numeric>
          {earned} of {badges.length}
        </ThemedText>
      </View>
      <View style={styles.grid}>
        {badges.map((badge) => (
          <Pressable
            key={badge.id}
            accessibilityRole="button"
            accessibilityLabel={badgeLabel(badge)}
            accessibilityHint="Shows what this badge is for"
            onPress={() =>
              router.push({
                pathname: '/progress/badge',
                params: { id: badge.id },
              })
            }
            style={({ pressed }) => [
              styles.tile,
              roomy ? styles.half : styles.third,
              pressed && styles.pressed,
            ]}
          >
            <BadgeArt
              group={badge.group}
              goal={badge.goal}
              earned={badge.earned}
              have={badge.have}
              size={64}
            />
            <ThemedText
              type="small"
              themeColor={badge.earned ? 'text' : 'textSecondary'}
              style={styles.name}
            >
              {badge.title}
            </ThemedText>
          </Pressable>
        ))}
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.three },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.four },
  tile: { alignItems: 'center', gap: Spacing.two + 2 },
  third: { width: '33.33%' },
  half: { width: '50%' },
  pressed: { opacity: 0.6 },
  name: { textAlign: 'center', paddingHorizontal: Spacing.one },
})
