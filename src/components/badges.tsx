import { StyleSheet, View } from 'react-native'
import { Card } from '@/components/card'
import { Icon } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import type { Badge } from '@/convex/lib/game'
import { useTheme } from '@/hooks/use-theme'

/** Every badge, earned ones first, each with how far along it is. */
export function BadgesCard({ badges }: { badges: Badge[] }) {
  const theme = useTheme()
  const earned = badges.filter((badge) => badge.earned).length
  const ordered = [
    ...badges.filter((badge) => badge.earned),
    ...badges.filter((badge) => !badge.earned),
  ]
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <ThemedText type="heading">Badges</ThemedText>
        <ThemedText type="label" themeColor="gold">
          {earned} of {badges.length}
        </ThemedText>
      </View>
      {ordered.map((badge) => (
        <View
          key={badge.id}
          style={styles.badge}
          accessible
          accessibilityLabel={`${badge.title}. ${badge.detail}. ${badge.earned ? 'Earned' : `${badge.have} of ${badge.goal}`}`}
        >
          <View
            style={[
              styles.medal,
              badge.earned
                ? { backgroundColor: theme.medal }
                : { backgroundColor: theme.track },
            ]}
          >
            <Icon
              name={badge.earned ? 'check' : 'lock'}
              color={badge.earned ? theme.onMedal : theme.textSecondary}
              size={20}
            />
          </View>
          <View style={styles.text}>
            <ThemedText
              type="label"
              themeColor={badge.earned ? 'text' : 'textSecondary'}
            >
              {badge.title}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {badge.detail}
            </ThemedText>
          </View>
          {!badge.earned && (
            <ThemedText type="small" themeColor="textSecondary">
              {badge.have}/{badge.goal}
            </ThemedText>
          )}
        </View>
      ))}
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
  badge: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  medal: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1 },
})
