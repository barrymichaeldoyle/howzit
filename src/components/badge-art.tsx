import { StyleSheet, View } from 'react-native'
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg'
import { Icon, type IconName } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import type { BadgeGroup } from '@/convex/lib/game'
import { useTheme } from '@/hooks/use-theme'

const GROUP_ICON: Record<BadgeGroup, IconName> = {
  days: 'meal',
  protein: 'protein',
  energy: 'target',
  sweep: 'sparkles',
  training: 'dumbbell',
  weight: 'scale',
  plans: 'flag',
  weeks: 'calendar',
}

type BadgeArtProps = {
  group: BadgeGroup
  goal: number
  earned: boolean
  // Progress towards a locked badge, drawn as a ring around it.
  have?: number
  size?: number
  // On the celebration banner the medal sits on medal yellow, so it takes
  // the dark side of the pair.
  inverted?: boolean
}

/**
 * A badge as a medal: its group's icon, with the goal on a tag when the
 * group has more than one badge to tell apart. Earned is medal yellow with
 * a sheen. Locked is the same icon in grey inside a ring of progress.
 */
export function BadgeArt({
  group,
  goal,
  earned,
  have = 0,
  size = 56,
  inverted = false,
}: BadgeArtProps) {
  const theme = useTheme()
  const stroke = Math.max(3, Math.round(size / 16))
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const share = goal === 0 ? 0 : Math.min(have / goal, 1)
  const fill = inverted ? theme.onMedal : theme.medal
  const ink = inverted ? theme.medal : theme.onMedal
  const tagged = goal > 1
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        {earned ? (
          <>
            <Defs>
              <LinearGradient id="sheen" x1="0" y1="0" x2="1" y2="1">
                <Stop
                  offset="0"
                  stopColor={theme.medalSheen}
                  stopOpacity={0.55}
                />
                <Stop
                  offset="0.45"
                  stopColor={theme.medalSheen}
                  stopOpacity={0}
                />
                <Stop
                  offset="1"
                  stopColor={theme.medalDepth}
                  stopOpacity={0.12}
                />
              </LinearGradient>
            </Defs>
            <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={fill} />
            {!inverted && (
              <Circle
                cx={size / 2}
                cy={size / 2}
                r={size / 2}
                fill="url(#sheen)"
              />
            )}
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={size / 2 - stroke * 1.6}
              stroke={ink}
              strokeOpacity={0.25}
              strokeWidth={1}
              fill="none"
            />
          </>
        ) : (
          <>
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={theme.track}
              strokeWidth={stroke}
              fill={theme.raised}
            />
            {share > 0 && (
              <Circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke={theme.textSecondary}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={[circumference * share, circumference * 2]}
                fill="none"
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            )}
          </>
        )}
      </Svg>
      <View
        style={[
          StyleSheet.absoluteFill,
          styles.centre,
          tagged && { paddingBottom: size * 0.2 },
          !earned && styles.locked,
        ]}
      >
        <Icon
          name={GROUP_ICON[group]}
          color={earned ? ink : theme.textSecondary}
          size={Math.round(size * (tagged ? 0.4 : 0.46))}
        />
      </View>
      {tagged && (
        <View
          style={[
            styles.tag,
            {
              bottom: -size * 0.06,
              minWidth: size * 0.4,
              height: size * 0.34,
              borderRadius: size * 0.17,
              backgroundColor: earned ? ink : theme.track,
              borderColor: earned ? fill : theme.raised,
            },
          ]}
        >
          <ThemedText
            numeric
            allowFontScaling={false}
            style={{
              fontSize: size * 0.22,
              lineHeight: size * 0.28,
              fontWeight: 700,
              color: earned ? fill : theme.textSecondary,
            }}
          >
            {goal}
          </ThemedText>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
  locked: { opacity: 0.7 },
  tag: {
    position: 'absolute',
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    borderWidth: 2,
  },
})
