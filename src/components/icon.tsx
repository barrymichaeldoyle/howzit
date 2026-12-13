import { SymbolView, type SFSymbol } from 'expo-symbols'
import { Platform } from 'react-native'
import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg'

export type IconName =
  | 'mic'
  | 'stop'
  | 'send'
  | 'plus'
  | 'back'
  | 'forward'
  | 'check'
  | 'target'
  | 'dumbbell'
  | 'meal'
  | 'protein'
  | 'scale'
  | 'lock'
  | 'flag'

type IconProps = { name: IconName; color: string; size?: number }

// The system's own glyphs on iOS, so icons in the screens match the ones
// in the tab bar.
const SF_SYMBOLS: Record<IconName, SFSymbol> = {
  mic: 'mic.fill',
  stop: 'stop.fill',
  send: 'arrow.up',
  plus: 'plus',
  back: 'chevron.left',
  forward: 'chevron.right',
  check: 'checkmark',
  target: 'scope',
  dumbbell: 'dumbbell.fill',
  meal: 'fork.knife',
  protein: 'fish.fill',
  scale: 'scalemass.fill',
  lock: 'lock.fill',
  flag: 'flag.checkered',
}

/** SF Symbols on iOS. Elsewhere, line icons drawn on a 24 unit grid. */
export function Icon({ name, color, size = 24 }: IconProps) {
  if (Platform.OS === 'ios') {
    return (
      <SymbolView
        name={SF_SYMBOLS[name]}
        tintColor={color}
        // A filled symbol looks bigger than a line icon in the same box.
        size={Math.round(size * 0.85)}
        weight="semibold"
        // Decoration. The control around it carries the label, and the
        // symbol's own name ("dumbbell.fill") would be read out otherwise.
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no"
        fallback={<DrawnIcon name={name} color={color} size={size} />}
      />
    )
  }
  return <DrawnIcon name={name} color={color} size={size} />
}

function DrawnIcon({ name, color, size = 24 }: IconProps) {
  const line = {
    stroke: color,
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    fill: 'none',
  } as const
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'mic' && (
        <>
          <Rect x={9} y={2} width={6} height={12} rx={3} {...line} />
          <Path d="M19 11a7 7 0 0 1-14 0" {...line} />
          <Line x1={12} y1={18} x2={12} y2={22} {...line} />
        </>
      )}
      {name === 'stop' && (
        <Rect x={6} y={6} width={12} height={12} rx={2} fill={color} />
      )}
      {name === 'send' && (
        <>
          <Line x1={12} y1={19} x2={12} y2={5} {...line} />
          <Polyline points="5,12 12,5 19,12" {...line} />
        </>
      )}
      {name === 'plus' && (
        <>
          <Line x1={12} y1={5} x2={12} y2={19} {...line} />
          <Line x1={5} y1={12} x2={19} y2={12} {...line} />
        </>
      )}
      {name === 'back' && <Polyline points="15,18 9,12 15,6" {...line} />}
      {name === 'forward' && <Polyline points="9,18 15,12 9,6" {...line} />}
      {name === 'check' && <Polyline points="5,12.5 10,17.5 19,7" {...line} />}
      {name === 'target' && (
        <>
          <Circle cx={12} cy={12} r={9} {...line} />
          <Circle cx={12} cy={12} r={5} {...line} />
          <Circle cx={12} cy={12} r={1.5} fill={color} />
        </>
      )}
      {name === 'dumbbell' && (
        <>
          <Line x1={8} y1={12} x2={16} y2={12} {...line} />
          <Rect x={4.5} y={7} width={3.5} height={10} rx={1.5} {...line} />
          <Rect x={16} y={7} width={3.5} height={10} rx={1.5} {...line} />
          <Line x1={2.5} y1={10} x2={2.5} y2={14} {...line} />
          <Line x1={21.5} y1={10} x2={21.5} y2={14} {...line} />
        </>
      )}
      {name === 'meal' && (
        <>
          <Path d="M7 3v8a2 2 0 0 0 2 2v8" {...line} />
          <Line x1={5} y1={3} x2={5} y2={9} {...line} />
          <Path d="M5 9a2 2 0 0 0 2 2" {...line} />
          <Line x1={9} y1={3} x2={9} y2={9} {...line} />
          <Path d="M17 21v-7h-2.5V8c0-3 1.5-5 2.5-5z" {...line} />
        </>
      )}
      {name === 'protein' && (
        <>
          <Path
            d="M12 3c4 0 6.5 4.5 6.5 9S16 21 12 21s-6.5-4.5-6.5-9S8 3 12 3z"
            {...line}
          />
        </>
      )}
      {name === 'scale' && (
        <>
          <Rect x={4} y={4} width={16} height={16} rx={4} {...line} />
          <Path d="M8.5 9.5a5 5 0 0 1 7 0" {...line} />
          <Line x1={12} y1={11} x2={13.5} y2={8.5} {...line} />
        </>
      )}
      {name === 'lock' && (
        <>
          <Rect x={5} y={11} width={14} height={9} rx={2} {...line} />
          <Path d="M8 11V8a4 4 0 0 1 8 0v3" {...line} />
        </>
      )}
      {name === 'flag' && (
        <>
          <Line x1={6} y1={3} x2={6} y2={21} {...line} />
          <Path d="M6 4h12l-3 4.5 3 4.5H6" {...line} />
        </>
      )}
    </Svg>
  )
}
