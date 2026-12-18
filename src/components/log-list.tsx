import { useEffect, useState, type ReactNode } from 'react'
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native'
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { Card } from '@/components/card'
import { Icon, type IconName } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useTheme } from '@/hooks/use-theme'

export type LogRow = {
  key: string
  icon: IconName
  title: string
  detail: string
  // The row's colour: the icon and its tile take it. Grey without one.
  hue?: string
  // A short figure set on the right in the row's colour, such as "167 kcal".
  figure?: string
  // Drawn in place of the icon, for a food: the emoji says what it is in
  // its own colours, on a plain tile.
  emoji?: string
  // What a tap does, read out as a hint. Rows without one are not buttons.
  hint?: string
  onPress?: () => void
}

// How long a removed row takes to fold away.
const LEAVE_MS = 240

type Leaving = { row: LogRow; index: number; height: number }

/**
 * Things logged for a day, as rows in one grouped card. A row that goes
 * folds away, so the rows and sections below slide up instead of jumping,
 * and a new row fades in. When every row changes at once, as on another
 * day, the list is simply redrawn.
 */
export function LogList({ rows }: { rows: LogRow[] }) {
  const keys = rows.map((row) => row.key).join('|')
  const [before, setBefore] = useState({ keys, rows })
  const [leaving, setLeaving] = useState<Leaving[]>([])
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set())
  // Each row's height, so a removed one can fold from where it was.
  const [heights, setHeights] = useState<Readonly<Record<string, number>>>({})
  if (keys !== before.keys) {
    const now = new Set(rows.map((row) => row.key))
    const was = new Set(before.rows.map((row) => row.key))
    const kept = rows.some((row) => was.has(row.key))
    setBefore({ keys, rows })
    if (kept) {
      setLeaving((going) => [
        ...going.filter((one) => !now.has(one.row.key)),
        ...before.rows.flatMap((row, index) =>
          now.has(row.key)
            ? []
            : [{ row, index, height: heights[row.key] ?? 0 }],
        ),
      ])
      setFresh(
        new Set(rows.filter((row) => !was.has(row.key)).map((row) => row.key)),
      )
    } else {
      setLeaving([])
      setFresh(new Set())
    }
  }

  const shown: { row: LogRow; leaving: Leaving | null }[] = rows.map((row) => ({
    row,
    leaving: null,
  }))
  // Copied, then sorted in place: the phone's JavaScript engine has no
  // `toSorted`, and calling it here broke Today.
  const inOrder = [...leaving]
  // oxlint-disable-next-line unicorn/no-array-sort
  inOrder.sort((a, b) => a.index - b.index)
  for (const one of inOrder) {
    shown.splice(Math.min(one.index, shown.length), 0, {
      row: one.row,
      leaving: one,
    })
  }

  return (
    <Card style={styles.card}>
      {shown.map(({ row, leaving: going }, index) =>
        going === null ? (
          <Appear key={row.key} fresh={fresh.has(row.key)}>
            <RowView
              row={row}
              first={index === 0}
              leaving={false}
              onLayout={(event) => {
                const height = event.nativeEvent.layout.height
                setHeights((known) =>
                  known[row.key] === height
                    ? known
                    : { ...known, [row.key]: height },
                )
              }}
            />
          </Appear>
        ) : (
          <FoldAway
            key={`leaving-${row.key}`}
            height={going.height}
            onGone={() =>
              setLeaving((all) => all.filter((one) => one !== going))
            }
          >
            <RowView row={row} first={index === 0} leaving />
          </FoldAway>
        ),
      )}
    </Card>
  )
}

function Appear({ fresh, children }: { fresh: boolean; children: ReactNode }) {
  return fresh ? (
    <Animated.View entering={FadeIn.duration(LEAVE_MS)}>
      {children}
    </Animated.View>
  ) : (
    children
  )
}

/** Shrinks from the row's height to nothing while fading, then reports. */
function FoldAway({
  height,
  onGone,
  children,
}: {
  height: number
  onGone: () => void
  children: ReactNode
}) {
  const reduced = useReducedMotion()
  const progress = useSharedValue(1)
  useEffect(() => {
    progress.value = withTiming(
      0,
      { duration: reduced ? 0 : LEAVE_MS },
      (finished) => {
        if (finished === true) {
          scheduleOnRN(onGone)
        }
      },
    )
  }, [progress, reduced, onGone])
  const style = useAnimatedStyle(() => ({
    height: height * progress.value,
    opacity: progress.value,
  }))
  return (
    <Animated.View
      style={[styles.folding, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {children}
    </Animated.View>
  )
}

function RowView({
  row,
  first,
  leaving,
  onLayout,
}: {
  row: LogRow
  first: boolean
  leaving: boolean
  onLayout?: (event: LayoutChangeEvent) => void
}) {
  const theme = useTheme()
  const index = first ? 0 : 1
  return (
    <Pressable
      accessibilityRole={row.onPress === undefined ? 'text' : 'button'}
      accessibilityHint={row.hint}
      disabled={leaving || row.onPress === undefined}
      onPress={row.onPress}
      onLayout={onLayout}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View
        style={[
          styles.badge,
          {
            backgroundColor:
              row.emoji !== undefined || row.hue === undefined
                ? theme.raised
                : `${row.hue}2E`,
          },
        ]}
      >
        {row.emoji === undefined ? (
          <Icon
            name={row.icon}
            color={row.hue ?? theme.textSecondary}
            size={18}
          />
        ) : (
          <Text
            style={styles.emoji}
            allowFontScaling={false}
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            {row.emoji}
          </Text>
        )}
      </View>
      <View
        style={[
          styles.text,
          index > 0 && {
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: theme.separator,
          },
        ]}
      >
        <View style={styles.words}>
          <ThemedText>{row.title}</ThemedText>
          {row.detail !== '' && (
            <ThemedText type="small" themeColor="textSecondary">
              {row.detail}
            </ThemedText>
          )}
        </View>
        {row.figure !== undefined && (
          <ThemedText
            type="label"
            numeric
            style={[styles.figure, { color: row.hue ?? theme.text }]}
          >
            {row.figure}
          </ThemedText>
        )}
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: { paddingVertical: 0, paddingRight: 0, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  pressed: { opacity: 0.5 },
  // Keeps the row's contents inside the shrinking height.
  folding: { overflow: 'hidden' },
  badge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The separator starts at the text, as in a system list.
  text: {
    flex: 1,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two + 2,
    paddingRight: Spacing.three,
  },
  words: { flex: 1, gap: 2 },
  emoji: { fontSize: 20, lineHeight: 24 },
  figure: { fontWeight: 600 },
})
