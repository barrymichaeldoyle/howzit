import { Pressable, StyleSheet } from 'react-native'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useTheme } from '@/hooks/use-theme'

type OptionProps = {
  label: string
  detail?: string
  selected: boolean
  // One of several that can be on together, so it reads as a checkbox.
  multiple?: boolean
  onPress: () => void
}

/** One choice in a list. Single-choice unless `multiple` is set. */
export function Option({
  label,
  detail,
  selected,
  multiple = false,
  onPress,
}: OptionProps) {
  const theme = useTheme()
  return (
    <Pressable
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityLabel={detail === undefined ? label : `${label}. ${detail}`}
      accessibilityState={multiple ? { checked: selected } : { selected }}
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
