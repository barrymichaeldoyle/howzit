import { Pressable, StyleSheet, View } from 'react-native'
import { ThemedText } from '@/components/themed-text'
import { useTheme } from '@/hooks/use-theme'

type SegmentedProps<T extends string | number> = {
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  // On a card the track is a step lighter than the card. On the page it
  // is the card colour.
  onCard?: boolean
}

/**
 * A full-width choice between a few options, shaped like the system
 * segmented control so it reads as one on both platforms.
 */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  onCard = false,
}: SegmentedProps<T>) {
  const theme = useTheme()
  return (
    <View
      accessibilityRole="radiogroup"
      style={[
        styles.track,
        {
          backgroundColor: onCard ? theme.raised : theme.backgroundElement,
        },
      ]}
    >
      {options.map((option) => {
        const selected = option.value === value
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[
              styles.segment,
              selected && { backgroundColor: theme.accent },
            ]}
          >
            <ThemedText
              type="label"
              themeColor={selected ? 'onAccent' : 'text'}
              numberOfLines={1}
            >
              {option.label}
            </ThemedText>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderRadius: 14,
    borderCurve: 'continuous',
    padding: 3,
    gap: 3,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    borderRadius: 11,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
})
