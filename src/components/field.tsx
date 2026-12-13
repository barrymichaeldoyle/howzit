import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useTheme } from '@/hooks/use-theme'

type FieldProps = TextInputProps & {
  label: string
  // Shown after the value, for example "kg".
  unit?: string
  // Set when the field sits on a card, so its box still stands out.
  onCard?: boolean
}

export function Field({
  label,
  unit,
  onCard = false,
  style,
  ...rest
}: FieldProps) {
  const theme = useTheme()
  return (
    <View style={styles.field}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <View
        style={[
          styles.box,
          {
            backgroundColor: onCard ? theme.raised : theme.backgroundElement,
          },
        ]}
      >
        <TextInput
          accessibilityLabel={unit === undefined ? label : `${label}, ${unit}`}
          placeholderTextColor={theme.textSecondary}
          selectionColor={theme.accent}
          style={[styles.input, { color: theme.text }, style]}
          {...rest}
        />
        {unit !== undefined && (
          <ThemedText themeColor="textSecondary">{unit}</ThemedText>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  field: { flex: 1, gap: Spacing.one },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    paddingHorizontal: Spacing.three,
    gap: Spacing.two,
  },
  input: { flex: 1, minHeight: 56, fontSize: 20 },
})
