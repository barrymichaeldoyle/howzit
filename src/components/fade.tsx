import { StyleSheet, View } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

const HEIGHT = 24

type FadeProps = {
  color: string
  // `above` sits just over its parent's top edge, for a docked bar.
  // `top` lies over the top of its parent, for under the status bar.
  edge: 'above' | 'top'
}

/**
 * A soft edge, so a list scrolling under a bar fades out instead of being
 * cut by a hard line.
 */
export function Fade({ color, edge }: FadeProps) {
  const solidFirst = edge === 'top'
  return (
    <View
      pointerEvents="none"
      style={[styles.fade, edge === 'above' ? styles.above : styles.top]}
    >
      <Svg width="100%" height={HEIGHT}>
        <Defs>
          <LinearGradient id={`fade-${edge}`} x1="0" y1="0" x2="0" y2="1">
            <Stop
              offset="0"
              stopColor={color}
              stopOpacity={solidFirst ? 1 : 0}
            />
            <Stop
              offset="1"
              stopColor={color}
              stopOpacity={solidFirst ? 0 : 1}
            />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height={HEIGHT} fill={`url(#fade-${edge})`} />
      </Svg>
    </View>
  )
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0, height: HEIGHT },
  above: { top: -HEIGHT },
  top: { top: 0, zIndex: 1 },
})
