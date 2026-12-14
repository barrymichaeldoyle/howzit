import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Card } from '@/components/card'
import { Icon, type IconName } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useTheme } from '@/hooks/use-theme'

export type LogRow = {
  key: string
  icon: IconName
  title: string
  detail: string
  // The row's colour: the icon and its tile take it. Grey without one.
  hue?: string
  // A short figure set on the right in the row's colour, such as "167 kcal".
  figure?: string
  // Drawn in place of the icon, for a food: the emoji says what it is in
  // its own colours, on a plain tile.
  emoji?: string
  // What a tap does, read out as a hint. Rows without one are not buttons.
  hint?: string
  onPress?: () => void
}

/** Things logged for a day, as rows in one grouped card. */
export function LogList({ rows }: { rows: LogRow[] }) {
  const theme = useTheme()
  return (
    <Card style={styles.card}>
      {rows.map((row, index) => (
        <Pressable
          key={row.key}
          accessibilityRole={row.onPress === undefined ? 'text' : 'button'}
          accessibilityHint={row.hint}
          disabled={row.onPress === undefined}
          onPress={row.onPress}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <View
            style={[
              styles.badge,
              {
                backgroundColor:
                  row.emoji !== undefined || row.hue === undefined
                    ? theme.raised
                    : `${row.hue}2E`,
              },
            ]}
          >
            {row.emoji === undefined ? (
              <Icon
                name={row.icon}
                color={row.hue ?? theme.textSecondary}
                size={18}
              />
            ) : (
              <Text
                style={styles.emoji}
                allowFontScaling={false}
                accessibilityElementsHidden
                importantForAccessibility="no"
              >
                {row.emoji}
              </Text>
            )}
          </View>
          <View
            style={[
              styles.text,
              index > 0 && {
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: theme.separator,
              },
            ]}
          >
            <View style={styles.words}>
              <ThemedText>{row.title}</ThemedText>
              {row.detail !== '' && (
                <ThemedText type="small" themeColor="textSecondary">
                  {row.detail}
                </ThemedText>
              )}
            </View>
            {row.figure !== undefined && (
              <ThemedText
                type="label"
                numeric
                style={[styles.figure, { color: row.hue ?? theme.text }]}
              >
                {row.figure}
              </ThemedText>
            )}
          </View>
        </Pressable>
      ))}
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { paddingVertical: 0, paddingRight: 0, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  pressed: { opacity: 0.5 },
  badge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The separator starts at the text, as in a system list.
  text: {
    flex: 1,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two + 2,
    paddingRight: Spacing.three,
  },
  words: { flex: 1, gap: 2 },
  emoji: { fontSize: 20, lineHeight: 24 },
  figure: { fontWeight: 600 },
})
