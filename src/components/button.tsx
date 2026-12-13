import { Pressable, StyleSheet, type PressableProps } from 'react-native'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useTheme } from '@/hooks/use-theme'

type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string
  kind?: 'primary' | 'quiet'
}

export function Button({ label, kind = 'primary', ...rest }: ButtonProps) {
  const theme = useTheme()
  const primary = kind === 'primary'
  const off = rest.disabled === true
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: rest.disabled === true }}
      style={({ pressed }) => [
        styles.button,
        primary
          ? // A faded accent reads as a muddy, pressed button. A disabled
            // one is plainly grey.
            { backgroundColor: off ? theme.raised : theme.accent }
          : styles.quiet,
        (pressed || (off && !primary)) && styles.dimmed,
      ]}
      {...rest}
    >
      <ThemedText
        type="label"
        themeColor={primary ? (off ? 'textSecondary' : 'onAccent') : 'accent'}
      >
        {label}
      </ThemedText>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: 26,
    paddingHorizontal: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // A text button lines up with the text around it.
  quiet: { minHeight: 44, paddingHorizontal: 0, paddingRight: Spacing.three },
  dimmed: { opacity: 0.5 },
})
