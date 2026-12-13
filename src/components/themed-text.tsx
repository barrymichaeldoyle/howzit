import { Platform, StyleSheet, Text, type TextProps } from 'react-native'
import type { ThemeColor } from '@/constants/theme'
import { useTheme } from '@/hooks/use-theme'
import { tidyCopy } from '@/lib/format'

type ThemedTextProps = TextProps & {
  type?: keyof typeof styles
  themeColor?: ThemeColor
  // For a figure that stands on its own, like a count or a total.
  numeric?: boolean
}

export function ThemedText({
  style,
  type = 'body',
  themeColor = 'text',
  numeric = false,
  children,
  ...rest
}: ThemedTextProps) {
  const theme = useTheme()
  return (
    <Text
      // Keeps a single word from being left alone on the last line.
      lineBreakStrategyIOS="standard"
      textBreakStrategy={
        type === 'title' || type === 'heading' ? 'balanced' : 'highQuality'
      }
      style={[
        { color: theme[themeColor] },
        styles[type],
        numeric && number,
        style,
      ]}
      {...rest}
    >
      {/* Lines break between sentences and never inside a figure. */}
      {typeof children === 'string' ? tidyCopy(children) : children}
    </Text>
  )
}

// The rounded cut of the system face, for numbers. Android has no such
// cut, so it keeps the default.
const rounded = Platform.select({ ios: 'ui-rounded', default: undefined })

const number = {
  fontFamily: rounded,
  fontVariant: ['tabular-nums' as const],
}

const styles = StyleSheet.create({
  title: { fontSize: 34, lineHeight: 41, fontWeight: 700, letterSpacing: 0.3 },
  figure: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: 700,
    fontFamily: rounded,
    fontVariant: ['tabular-nums'],
  },
  body: { fontSize: 17, lineHeight: 23 },
  heading: { fontSize: 20, lineHeight: 25, fontWeight: 700 },
  label: { fontSize: 15, lineHeight: 20, fontWeight: 600 },
  small: { fontSize: 13, lineHeight: 18 },
})
