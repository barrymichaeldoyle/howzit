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
  | 'sparkles'
  | 'calendar'
  | 'star'
  | 'moon'
  | 'walk'
  | 'flame'
  | 'heart'
  | 'pulse'
  | 'person'
  | 'bell'
  | 'key'
  | 'exit'
  | 'trash'
  | 'keyboardDown'
  | 'close'
  | 'coffee'
  | 'tea'
  | 'wine'
  | 'bottle'
  | 'cake'
  | 'carrot'
  | 'leaf'
  | 'pan'
  | 'takeaway'
  | 'snack'
  | 'drop'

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
  sparkles: 'sparkles',
  calendar: 'calendar',
  star: 'star.fill',
  moon: 'moon.fill',
  walk: 'figure.walk',
  flame: 'flame.fill',
  heart: 'heart.fill',
  pulse: 'waveform.path.ecg',
  person: 'person.fill',
  bell: 'bell.fill',
  key: 'key.fill',
  exit: 'rectangle.portrait.and.arrow.right',
  trash: 'trash.fill',
  keyboardDown: 'keyboard.chevron.compact.down',
  close: 'xmark',
  coffee: 'cup.and.saucer.fill',
  tea: 'mug.fill',
  wine: 'wineglass.fill',
  bottle: 'waterbottle.fill',
  cake: 'birthday.cake.fill',
  carrot: 'carrot.fill',
  leaf: 'leaf.fill',
  pan: 'frying.pan.fill',
  takeaway: 'takeoutbag.and.cup.and.straw.fill',
  snack: 'popcorn.fill',
  drop: 'drop.fill',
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
      {name === 'sparkles' && (
        <>
          <Path
            d="M10 4l1.6 4.4L16 10l-4.4 1.6L10 16l-1.6-4.4L4 10l4.4-1.6z"
            {...line}
          />
          <Path
            d="M18 14l.8 2.2L21 17l-2.2.8L18 20l-.8-2.2L15 17l2.2-.8z"
            {...line}
          />
        </>
      )}
      {name === 'calendar' && (
        <>
          <Rect x={4} y={5} width={16} height={15} rx={3} {...line} />
          <Line x1={4} y1={10} x2={20} y2={10} {...line} />
          <Line x1={8} y1={3} x2={8} y2={7} {...line} />
          <Line x1={16} y1={3} x2={16} y2={7} {...line} />
        </>
      )}
      {name === 'star' && (
        <Path
          d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"
          {...line}
        />
      )}
      {name === 'moon' && (
        <Path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" {...line} />
      )}
      {name === 'walk' && (
        <>
          <Circle cx={13} cy={4.5} r={1.8} {...line} />
          <Path d="M9 21l2.5-6-2-2.5 1-4.5 3 1.5 1.5 3 3 1" {...line} />
          <Path d="M13.5 14.5l2 2.5.5 4" {...line} />
          <Path d="M10.5 8L7.5 9.5 7 13" {...line} />
        </>
      )}
      {name === 'flame' && (
        <Path
          d="M12 3c.5 3.5 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.5 1.5 1.5 2 2 2 .5-2.5-.5-5 1-8z"
          {...line}
        />
      )}
      {name === 'heart' && (
        <Path
          d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.5 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"
          {...line}
        />
      )}
      {name === 'pulse' && (
        <Polyline points="3,12 8,12 10,6 13.5,18 16,12 21,12" {...line} />
      )}
      {name === 'person' && (
        <>
          <Circle cx={12} cy={8} r={4} {...line} />
          <Path d="M4 21a8 8 0 0 1 16 0" {...line} />
        </>
      )}
      {name === 'bell' && (
        <>
          <Path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z" {...line} />
          <Path d="M10 21a2 2 0 0 0 4 0" {...line} />
        </>
      )}
      {name === 'key' && (
        <>
          <Circle cx={8} cy={14} r={4} {...line} />
          <Path d="M11 11l9-9 2 2M17 5l2 2" {...line} />
        </>
      )}
      {name === 'exit' && (
        <>
          <Path d="M14 4H5v16h9" {...line} />
          <Line x1={10} y1={12} x2={21} y2={12} {...line} />
          <Polyline points="17,8 21,12 17,16" {...line} />
        </>
      )}
      {name === 'trash' && (
        <>
          <Line x1={4} y1={6} x2={20} y2={6} {...line} />
          <Path d="M6 6l1 15h10l1-15M9 6V3h6v3" {...line} />
        </>
      )}
      {name === 'keyboardDown' && (
        <>
          <Rect x={2} y={3} width={20} height={12} rx={2} {...line} />
          <Polyline points="8,18 12,21 16,18" {...line} />
        </>
      )}
      {name === 'close' && (
        <>
          <Line x1={6} y1={6} x2={18} y2={18} {...line} />
          <Line x1={18} y1={6} x2={6} y2={18} {...line} />
        </>
      )}
      {name === 'coffee' && (
        <>
          <Path d="M5 8h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z" {...line} />
          <Path d="M16 10h1.5a2 2 0 0 1 0 4H16" {...line} />
          <Line x1={3} y1={21} x2={19} y2={21} {...line} />
        </>
      )}
      {name === 'tea' && (
        <>
          <Path d="M5 7h11v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z" {...line} />
          <Path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16" {...line} />
        </>
      )}
      {name === 'wine' && (
        <>
          <Path d="M7 3h10l-1 6a4 4 0 0 1-8 0z" {...line} />
          <Line x1={12} y1={13} x2={12} y2={20} {...line} />
          <Line x1={8} y1={21} x2={16} y2={21} {...line} />
        </>
      )}
      {name === 'bottle' && (
        <>
          <Rect x={10} y={2} width={4} height={3} {...line} />
          <Path d="M9 7h6v13a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z" {...line} />
        </>
      )}
      {name === 'cake' && (
        <>
          <Rect x={4} y={11} width={16} height={9} rx={2} {...line} />
          <Line x1={4} y1={15} x2={20} y2={15} {...line} />
          <Line x1={12} y1={6} x2={12} y2={11} {...line} />
        </>
      )}
      {name === 'carrot' && (
        <>
          <Path d="M15 9 4 20l2-8 6-6z" {...line} />
          <Path d="M15 9l4-4M15 9l5 1M15 9l-1-5" {...line} />
        </>
      )}
      {name === 'leaf' && (
        <>
          <Path d="M5 19C5 9 11 4 20 4c0 9-5 15-15 15z" {...line} />
          <Line x1={5} y1={19} x2={13} y2={11} {...line} />
        </>
      )}
      {name === 'pan' && (
        <>
          <Circle cx={10} cy={13} r={7} {...line} />
          <Line x1={16} y1={9} x2={22} y2={4} {...line} />
        </>
      )}
      {name === 'takeaway' && (
        <>
          <Path d="M5 9h14l-1 12H6z" {...line} />
          <Path d="M9 9V6a3 3 0 0 1 6 0v3" {...line} />
        </>
      )}
      {name === 'snack' && (
        <>
          <Path d="M6 10h12l-2 11H8z" {...line} />
          <Path d="M7 10a2.5 2.5 0 0 1 5-3 2.5 2.5 0 0 1 5 3" {...line} />
        </>
      )}
      {name === 'drop' && (
        <Path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z" {...line} />
      )}
    </Svg>
  )
}
