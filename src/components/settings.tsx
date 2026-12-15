import { Children, Fragment, isValidElement, type ReactNode } from 'react'
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { Icon, type IconName } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { Spacing, type ThemeColor } from '@/constants/theme'
import { useTheme } from '@/hooks/use-theme'

// The tile's fill: the row's hue at about 18%, as on the chat cards.
const TILE = '2E'
const TILE_SIZE = 30

/**
 * At the largest text sizes the icon tiles go, as in the system Settings
 * app, so the words get the width.
 */
function useRoomy(): boolean {
  return useWindowDimensions().fontScale > 1.3
}

type GroupProps = {
  title?: string
  // A note under the group, in small grey type.
  footer?: ReactNode
  children: ReactNode
}

/**
 * A set of rows on one rounded surface, as in the system Settings app. A
 * hairline separates the rows and starts after the icon column, so the
 * icons read as one column.
 */
export function SettingsGroup({ title, footer, children }: GroupProps) {
  const theme = useTheme()
  const roomy = useRoomy()
  const rows = Children.toArray(children).filter(Boolean)
  return (
    <View style={styles.group}>
      {title !== undefined && (
        <ThemedText
          type="label"
          themeColor="textSecondary"
          accessibilityRole="header"
          style={styles.title}
        >
          {title}
        </ThemedText>
      )}
      <View
        style={[styles.surface, { backgroundColor: theme.backgroundElement }]}
      >
        {rows.map((row, index) => (
          <Fragment key={isValidElement(row) ? row.key : String(index)}>
            {index > 0 && (
              <View
                style={[
                  styles.separator,
                  roomy && styles.separatorRoomy,
                  { backgroundColor: theme.separator },
                ]}
              />
            )}
            {row}
          </Fragment>
        ))}
      </View>
      {footer !== undefined && (
        <View style={styles.footer}>
          {typeof footer === 'string' ? (
            <ThemedText type="small" themeColor="textSecondary">
              {footer}
            </ThemedText>
          ) : (
            footer
          )}
        </View>
      )}
    </View>
  )
}

type RowProps = {
  label: string
  icon?: IconName
  // The tile's hue. Accent by default.
  hue?: ThemeColor
  // A short value on the right, such as "Connected".
  value?: string | undefined
  // A line under the label.
  detail?: string | undefined
  onPress?: (() => void) | undefined
  // A control on the right in place of the value and chevron.
  accessory?: ReactNode
  // Shows the chevron even without a value. On by default when tappable.
  chevron?: boolean
  tone?: 'normal' | 'accent' | 'danger'
  accessibilityHint?: string
}

/** One row: an icon tile, a label and what it leads to. */
export function SettingsRow({
  label,
  icon,
  hue = 'accent',
  value,
  detail,
  onPress,
  accessory,
  chevron,
  tone = 'normal',
  accessibilityHint,
}: RowProps) {
  const theme = useTheme()
  const roomy = useRoomy()
  const tint =
    tone === 'danger' ? theme.danger : tone === 'accent' ? theme.accent : null
  const showChevron =
    chevron ??
    (onPress !== undefined && accessory === undefined && tone === 'normal')
  const body = (
    <>
      {icon !== undefined && !roomy && (
        <View
          style={[
            styles.tile,
            { backgroundColor: `${tint ?? theme[hue]}${TILE}` },
          ]}
        >
          <Icon name={icon} color={tint ?? theme[hue]} size={18} />
        </View>
      )}
      <View style={styles.text}>
        <ThemedText style={tint === null ? undefined : { color: tint }}>
          {label}
        </ThemedText>
        {detail !== undefined && (
          <ThemedText type="small" themeColor="textSecondary">
            {detail}
          </ThemedText>
        )}
      </View>
      {value !== undefined && (
        <ThemedText themeColor="textSecondary" style={styles.value}>
          {value}
        </ThemedText>
      )}
      {accessory}
      {showChevron && (
        <Icon name="forward" color={theme.textSecondary} size={16} />
      )}
    </>
  )
  if (onPress === undefined) {
    return <View style={styles.row}>{body}</View>
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value === undefined ? label : `${label}, ${value}`}
      {...(accessibilityHint === undefined ? {} : { accessibilityHint })}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: theme.raised },
      ]}
    >
      {body}
    </Pressable>
  )
}

/** Free-form content inside a group, padded like a row. */
export function SettingsBlock({ children }: { children: ReactNode }) {
  return <View style={styles.block}>{children}</View>
}

const styles = StyleSheet.create({
  group: { gap: Spacing.two },
  title: { paddingHorizontal: Spacing.three },
  surface: {
    borderRadius: 20,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: Spacing.three + TILE_SIZE + Spacing.three,
  },
  separatorRoomy: { marginLeft: Spacing.three },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  tile: {
    width: TILE_SIZE,
    height: TILE_SIZE,
    borderRadius: 8,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  value: { flexShrink: 1, textAlign: 'right' },
  footer: { paddingHorizontal: Spacing.three, gap: Spacing.one },
  block: { padding: Spacing.three, gap: Spacing.three },
})
