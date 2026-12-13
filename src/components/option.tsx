import { Pressable, StyleSheet } from 'react-native'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useTheme } from '@/hooks/use-theme'

type OptionProps = {
  label: string
  detail?: string
  selected: boolean
  onPress: () => void
}

/** One choice in a single-choice list. */
export function Option({ label, detail, selected, onPress }: OptionProps) {
  const theme = useTheme()
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={detail === undefined ? label : `${label}. ${detail}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        {
          backgroundColor: theme.backgroundElement,
          borderColor: selected ? theme.accent : 'transparent',
        },
        pressed && styles.pressed,
      ]}
    >
      <ThemedText type="label" style={styles.label}>
        {label}
      </ThemedText>
      {detail !== undefined && (
        <ThemedText type="small" themeColor="textSecondary">
          {detail}
        </ThemedText>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  option: {
    minHeight: 60,
    borderRadius: 16,
    borderWidth: 2,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three - 2,
    justifyContent: 'center',
    gap: 2,
  },
  label: { fontSize: 17, lineHeight: 22 },
  pressed: { opacity: 0.7 },
})
