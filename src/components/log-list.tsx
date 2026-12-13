import { Pressable, StyleSheet, View } from 'react-native'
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
          <View style={[styles.badge, { backgroundColor: theme.raised }]}>
            <Icon name={row.icon} color={theme.textSecondary} size={18} />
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
            <ThemedText>{row.title}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {row.detail}
            </ThemedText>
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
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The separator starts at the text, as in a system list.
  text: {
    flex: 1,
    minHeight: 56,
    justifyContent: 'center',
    paddingVertical: Spacing.two + 2,
    paddingRight: Spacing.three,
    gap: 2,
  },
})
