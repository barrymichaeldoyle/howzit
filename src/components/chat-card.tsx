import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useTheme } from '@/hooks/use-theme'

/** The frame of a card under a coach reply, with its small heading. */
export function ChatCard({
  heading,
  children,
}: {
  heading: string
  children: ReactNode
}) {
  const theme = useTheme()
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.backgroundElement, borderColor: theme.track },
      ]}
    >
      <ThemedText type="small" themeColor="textSecondary">
        {heading}
      </ThemedText>
      {children}
    </View>
  )
}

/** One thing in a card: its name, a line of figures and what can be done. */
export function CardRow({
  title,
  detail,
  children,
}: {
  title: string
  detail?: string | undefined
  children?: ReactNode
}) {
  return (
    <View style={styles.row}>
      <ThemedText type="label">{title}</ThemedText>
      {detail !== undefined && detail !== '' && (
        <ThemedText type="small" themeColor="textSecondary" numeric>
          {detail}
        </ThemedText>
      )}
      {children !== undefined && <View style={styles.actions}>{children}</View>}
    </View>
  )
}

/** A text button in a card. The quiet one is for removing. */
export function CardAction({
  label,
  hint,
  quiet = false,
  onPress,
}: {
  label: string
  // What VoiceOver reads, since "Remove" alone does not say what.
  hint: string
  quiet?: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint}
      hitSlop={8}
      onPress={onPress}
    >
      <ThemedText type="label" themeColor={quiet ? 'textSecondary' : 'accent'}>
        {label}
      </ThemedText>
    </Pressable>
  )
}

/** The line left when everything a reply saved has been removed. */
export function CardGone({ children }: { children: string }) {
  return (
    <ThemedText type="small" themeColor="textSecondary" style={styles.gone}>
      {children}
    </ThemedText>
  )
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'flex-start',
    maxWidth: '88%',
    minWidth: '60%',
    marginLeft: 6,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three - 2,
    gap: Spacing.two,
  },
  row: { gap: 2 },
  actions: {
    flexDirection: 'row',
    gap: Spacing.three,
    paddingTop: Spacing.one,
  },
  gone: { marginLeft: Spacing.three },
})
