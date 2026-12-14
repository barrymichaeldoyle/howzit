import { Children, Fragment, isValidElement, type ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Icon, type IconName } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useTheme } from '@/hooks/use-theme'

// The hue at these strengths over the card: a wash for the ground, a
// stronger one for chips and tiles, and the edge.
const WASH = '14'
const CHIP = '2E'
const EDGE = '4D'

type ChatCardProps = {
  heading: string
  // Each kind of card has its own hue and picture, so the eye knows a
  // meal from a run before reading a word.
  hue: string
  icon: IconName
  children: ReactNode
}

/** The frame of a card under a coach reply: a medallion, a heading and the hue. */
export function ChatCard({ heading, hue, icon, children }: ChatCardProps) {
  const theme = useTheme()
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.backgroundElement, borderColor: hue + EDGE },
      ]}
    >
      <View
        style={[StyleSheet.absoluteFill, { backgroundColor: hue + WASH }]}
      />
      <View style={styles.header}>
        <View style={[styles.medallion, { backgroundColor: hue }]}>
          <Icon name={icon} color={theme.backgroundElement} size={16} />
        </View>
        <ThemedText type="label" style={{ color: hue }}>
          {heading}
        </ThemedText>
      </View>
      {children}
    </View>
  )
}

type CardRowProps = {
  title: string
  detail?: string | undefined
  // A picture to the left of the words, such as a calendar tile.
  lead?: ReactNode
  // Figures as chips, under the title.
  chips?: ReactNode
  // Buttons, under everything else.
  children?: ReactNode
}

/**
 * The things a card holds, on their own panel with a hairline between
 * each, so three foods read as three and not as one long block.
 */
export function CardList({ children }: { children: ReactNode }) {
  const theme = useTheme()
  const rows = Children.toArray(children).filter(Boolean)
  return (
    <View style={[styles.list, { backgroundColor: theme.backgroundElement }]}>
      {rows.map((row, index) => (
        <Fragment key={isValidElement(row) ? row.key : String(index)}>
          {index > 0 && (
            <View
              style={[styles.divider, { backgroundColor: theme.separator }]}
            />
          )}
          {row}
        </Fragment>
      ))}
    </View>
  )
}

/** One thing in a card: its name, its figures and what can be done. */
export function CardRow({
  title,
  detail,
  lead,
  chips,
  children,
}: CardRowProps) {
  return (
    <View style={styles.row}>
      {lead}
      <View style={styles.words}>
        <ThemedText type="label">{title}</ThemedText>
        {detail !== undefined && detail !== '' && (
          <ThemedText type="small" themeColor="textSecondary" numeric>
            {detail}
          </ThemedText>
        )}
        {chips !== undefined && <View style={styles.chips}>{chips}</View>}
        {children !== undefined && (
          <View style={styles.actions}>{children}</View>
        )}
      </View>
    </View>
  )
}

/** A figure in a tinted chip, with a small picture of what it measures. */
export function CardChip({
  icon,
  hue,
  children,
}: {
  icon: IconName
  hue: string
  children: string
}) {
  return (
    <View style={[styles.chip, { backgroundColor: hue + CHIP }]}>
      <Icon name={icon} color={hue} size={13} />
      <ThemedText type="small" numeric>
        {children}
      </ThemedText>
    </View>
  )
}

/** A small calendar page for a day: "Tue" over "15". */
export function DayTile({
  weekday,
  date,
  hue,
}: {
  weekday: string
  date: string
  hue: string
}) {
  return (
    <View
      style={[styles.tile, { backgroundColor: hue + CHIP }]}
      // The row's title already says the day.
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <ThemedText type="small" style={[styles.weekday, { color: hue }]}>
        {weekday}
      </ThemedText>
      <ThemedText type="label" numeric maxFontSizeMultiplier={1.3}>
        {date}
      </ThemedText>
    </View>
  )
}

/** A text button in a card. The quiet one is for removing. */
export function CardAction({
  label,
  hint,
  quiet = false,
  onPress,
}: {
  label: string
  // What VoiceOver reads, since "Remove" alone does not say what.
  hint: string
  quiet?: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint}
      hitSlop={8}
      onPress={onPress}
    >
      <ThemedText type="label" themeColor={quiet ? 'textSecondary' : 'accent'}>
        {label}
      </ThemedText>
    </Pressable>
  )
}

/** The line left when everything a reply saved has been removed. */
export function CardGone({ children }: { children: string }) {
  return (
    <ThemedText type="small" themeColor="textSecondary" style={styles.gone}>
      {children}
    </ThemedText>
  )
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'flex-start',
    // A set width: with only a maximum, rows that wrap were measured
    // before they wrapped and ran over one another.
    width: '86%',
    marginLeft: 6,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: Spacing.three - 2,
    gap: Spacing.three - 4,
    overflow: 'hidden',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  medallion: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    borderRadius: 14,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: Spacing.three },
  row: {
    flexDirection: 'row',
    gap: Spacing.two + 2,
    paddingHorizontal: Spacing.three - 4,
    paddingVertical: Spacing.two + 2,
  },
  words: { flex: 1, gap: 3 },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one + 2,
    paddingTop: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderRadius: 10,
    borderCurve: 'continuous',
    paddingHorizontal: Spacing.two,
    paddingVertical: 3,
  },
  tile: {
    width: 44,
    height: 46,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekday: { fontSize: 11, lineHeight: 13, fontWeight: 600 },
  actions: {
    flexDirection: 'row',
    gap: Spacing.three,
    paddingTop: Spacing.one,
  },
  gone: { marginLeft: Spacing.three },
})
