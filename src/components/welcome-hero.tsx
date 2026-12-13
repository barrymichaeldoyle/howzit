import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated'
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg'
import { Bubble, BubbleText } from '@/components/bubble'
import { Ring } from '@/components/ring'
import { ThemedText } from '@/components/themed-text'
import { ARRIVE_MS, EASE_OUT } from '@/constants/motion'
import { Spacing } from '@/constants/theme'
import { formatEnergy, type EnergyUnit } from '@/convex/lib/energy'
import { useTheme } from '@/hooks/use-theme'

const GLOW = 340
// When each part of the scene arrives, in milliseconds.
const SAID_AT = 250
const REPLY_AT = 1000
const RINGS_AT = 1500
// The breakfast in the scene: two eggs on toast and a flat white.
const MEAL = { energyKj: 1700, proteinG: 22 }
const SHARE = { energy: 0.2, protein: 0.24 }

// A short rise that eases to a stop.
const arrive = (delay: number) =>
  FadeInDown.delay(delay)
    .duration(ARRIVE_MS)
    .easing(EASE_OUT)
    .withInitialValues({ transform: [{ translateY: 10 }] })

/** A number and its unit, kept on one line. */
const figure = (text: string) => text.replaceAll(' ', '\u00A0')

/**
 * The product in one picture, played once: someone says what they ate, the
 * coach answers, and the rings fill. Decoration, so it is hidden from
 * screen readers and described by the text beside it.
 */
export function WelcomeHero({ energyUnit }: { energyUnit: EnergyUnit }) {
  const theme = useTheme()
  const [filled, setFilled] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setFilled(true), RINGS_AT + 250)
    return () => clearTimeout(timer)
  }, [])

  return (
    <View
      style={styles.hero}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={GLOW} height={GLOW} style={styles.glow}>
        <Defs>
          <RadialGradient id="welcome-glow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={theme.energy} stopOpacity={0.32} />
            <Stop offset="1" stopColor={theme.energy} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle
          cx={GLOW / 2}
          cy={GLOW / 2}
          r={GLOW / 2}
          fill="url(#welcome-glow)"
        />
      </Svg>

      <Animated.View entering={arrive(SAID_AT)}>
        <Bubble mine>
          <BubbleText>Two eggs on toast and a flat white</BubbleText>
        </Bubble>
      </Animated.View>

      <Animated.View entering={arrive(REPLY_AT)}>
        <Bubble mine={false}>
          {/* A line per sentence, so the figures stay together. */}
          <ThemedText>
            Logged.{'\n'}
            {figure(formatEnergy(MEAL.energyKj, energyUnit))} and{' '}
            {figure(`${MEAL.proteinG} g`)} of protein.
          </ThemedText>
        </Bubble>
      </Animated.View>

      <Animated.View
        entering={FadeIn.delay(RINGS_AT).duration(ARRIVE_MS).easing(EASE_OUT)}
        style={styles.rings}
      >
        <Ring
          progress={filled ? SHARE.energy : 0}
          size={92}
          stroke={11}
          color={theme.energy}
        >
          <ThemedText type="label">Energy</ThemedText>
        </Ring>
        <Ring
          progress={filled ? SHARE.protein : 0}
          size={92}
          stroke={11}
          color={theme.protein}
        >
          <ThemedText type="label">Protein</ThemedText>
        </Ring>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  hero: {
    minHeight: 300,
    justifyContent: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.four,
  },
  glow: { position: 'absolute', alignSelf: 'center' },
  rings: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.four,
    marginTop: Spacing.two,
  },
})
