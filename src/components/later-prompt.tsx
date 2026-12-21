import { useRouter } from 'expo-router'
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { Card } from '@/components/card'
import { Icon, type IconName } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { Spacing, type ThemeColor } from '@/constants/theme'
import type { Later } from '@/convex/lib/person'
import { useSnoozeLater } from '@/hooks/use-profile'
import { useTheme } from '@/hooks/use-theme'

// The tile's fill: the hue at about 18%, as on the settings rows.
const TILE = '2E'

const ASKS: Record<
  Later,
  { title: string; why: string; icon: IconName; hue: ThemeColor }
> = {
  usual: {
    title: 'What do you usually eat?',
    why: 'Tell me your regular meals and “my usual breakfast” is enough to log one.',
    icon: 'meal',
    hue: 'energy',
  },
  moves: {
    title: 'How do you like to move?',
    why: 'Walks, the gym, a sport, or not much at all. It shapes the training I suggest.',
    icon: 'walk',
    hue: 'training',
  },
  sleep: {
    title: 'How are you sleeping?',
    why: 'A rough night changes what I suggest the next day. Skip it if you would rather not say.',
    icon: 'moon',
    hue: 'planned',
  },
  habits: {
    title: 'Do you drink or smoke?',
    why: 'Only so my advice fits your days. Skip it if you would rather not say.',
    icon: 'heart',
    hue: 'weighed',
  },
}

/**
 * One of the questions onboarding leaves for later, asked a day at a time
 * once the person has started logging. The whole card opens the question.
 * "Not now" waits until tomorrow.
 */
export function LaterPrompt({
  question,
  today,
}: {
  question: Later
  today: string
}) {
  const router = useRouter()
  const theme = useTheme()
  const snooze = useSnoozeLater()
  // At the largest text sizes the tile goes, so the words get the width.
  const roomy = useWindowDimensions().fontScale > 1.3
  const { title, why, icon, hue } = ASKS[question]
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint="Opens the question. It takes a minute."
      onPress={() => router.push(`/onboarding?edit=1&later=1&step=${question}`)}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Card style={styles.card}>
        <View style={styles.head}>
          {!roomy && (
            <View
              style={[styles.tile, { backgroundColor: `${theme[hue]}${TILE}` }]}
            >
              <Icon name={icon} color={theme[hue]} size={18} />
            </View>
          )}
          <View style={styles.words}>
            <ThemedText type="label">{title}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {why}
            </ThemedText>
          </View>
        </View>
        <View
          style={[
            styles.foot,
            !roomy && styles.footIndent,
            { borderTopColor: theme.separator },
          ]}
        >
          <View style={styles.answer}>
            <ThemedText type="label" themeColor="accent">
              Answer
            </ThemedText>
            <Icon name="forward" color={theme.accent} size={14} />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Not now"
            accessibilityHint="Asks again tomorrow"
            hitSlop={12}
            onPress={() => void snooze({ day: today })}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <ThemedText type="label" themeColor="textSecondary">
              Not now
            </ThemedText>
          </Pressable>
        </View>
      </Card>
    </Pressable>
  )
}

const TILE_SIZE = 34

const styles = StyleSheet.create({
  card: { gap: Spacing.three },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three },
  tile: {
    width: TILE_SIZE,
    height: TILE_SIZE,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1, gap: 2 },
  // Lines up with the words, so the tile reads as the card's own column.
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footIndent: { marginLeft: TILE_SIZE + Spacing.three },
  answer: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  pressed: { opacity: 0.6 },
})
