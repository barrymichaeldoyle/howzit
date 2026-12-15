import type { ReactNode } from 'react'
import {
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useSnug } from '@/hooks/use-snug'
import { useTheme } from '@/hooks/use-theme'

const TAIL = { width: 15, height: 17, out: 6 }
// Drawn for the right-hand side: down the bubble's edge, out to a point
// level with its foot, and back under the corner. Mirrored for the left.
const TAIL_PATH = 'M0 0 H9 C9 8 10.5 13.5 15 17 C8.5 17 3 14.5 0 9 Z'

type BubbleProps = {
  mine: boolean
  children: ReactNode
  style?: StyleProp<ViewStyle>
}

/**
 * A chat message: the person's on the right in a wash of the accent, the
 * coach's on the left, each with a tail on its own side.
 */
export function Bubble({ mine, children, style }: BubbleProps) {
  const theme = useTheme()
  // At the largest text sizes a bubble at 80% holds two or three words a
  // line, so it takes nearly the full width.
  const roomy = useWindowDimensions().fontScale > 1.3
  const color = mine ? theme.mine : theme.backgroundElement
  return (
    <View
      style={[
        styles.bubble,
        roomy && styles.roomy,
        mine ? styles.mine : styles.theirs,
        { backgroundColor: color },
        style,
      ]}
    >
      <Svg
        width={TAIL.width}
        height={TAIL.height}
        style={[styles.tail, mine ? styles.tailMine : styles.tailTheirs]}
      >
        <Path d={TAIL_PATH} fill={color} />
      </Svg>
      {children}
    </View>
  )
}

/** The person's own words in a bubble, fitted and balanced. */
export function BubbleText({ children }: { children: string }) {
  const snug = useSnug(children, 1)
  return (
    <ThemedText
      themeColor="onMine"
      style={snug.width === null ? undefined : { width: snug.width }}
      onTextLayout={snug.onTextLayout(0)}
    >
      {children}
    </ThemedText>
  )
}

const styles = StyleSheet.create({
  bubble: {
    maxWidth: '80%',
    borderRadius: 20,
    borderCurve: 'continuous',
    paddingHorizontal: Spacing.three - 2,
    paddingVertical: Spacing.two + 1,
    gap: Spacing.two,
  },
  roomy: { maxWidth: '94%' },
  // Room for the tail, so it does not touch the edge of the screen.
  mine: { alignSelf: 'flex-end', marginRight: TAIL.out },
  theirs: { alignSelf: 'flex-start', marginLeft: TAIL.out },
  tail: { position: 'absolute', bottom: 0 },
  tailMine: { right: -TAIL.out },
  tailTheirs: { left: -TAIL.out, transform: [{ scaleX: -1 }] },
})
