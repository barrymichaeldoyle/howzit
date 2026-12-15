import { useEffect, useState } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated'
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg'
import { Bubble, BubbleText } from '@/components/bubble'
import { Card } from '@/components/card'
import { TargetBar } from '@/components/target-bar'
import { ThemedText } from '@/components/themed-text'
import { ARRIVE_MS, EASE_OUT } from '@/constants/motion'
import { Spacing } from '@/constants/theme'
import { formatEnergy, inUnit, type EnergyUnit } from '@/convex/lib/energy'
import { useTheme } from '@/hooks/use-theme'

const GLOW = 340
// When each part of the scene arrives, in milliseconds.
const SAID_AT = 250
const REPLY_AT = 1000
const BARS_AT = 1500
// The breakfast in the scene: two eggs on toast and a flat white.
const MEAL = { energyKj: 1700, proteinG: 22 }
// A typical day's targets, round in either unit, so the bars show what is
// left as Today does.
const TARGET = { kcal: 2000, kJ: 8400, proteinG: 100 }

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
 * coach answers, and the day's bars fill as they do on Today. Decoration, so it is hidden from
 * screen readers and described by the text beside it.
 */
export function WelcomeHero({ energyUnit }: { energyUnit: EnergyUnit }) {
  const theme = useTheme()
  // At the largest text sizes the bubbles alone fill the screen, so the
  // bars stay out and the words below stay in view.
  const roomy = useWindowDimensions().fontScale > 1.3
  const [filled, setFilled] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setFilled(true), BARS_AT + 250)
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

      {!roomy && (
        <Animated.View
          entering={FadeIn.delay(BARS_AT).duration(ARRIVE_MS).easing(EASE_OUT)}
        >
          <Card style={styles.bars}>
            <TargetBar
              compact
              label="Energy"
              eaten={filled ? inUnit(MEAL.energyKj, energyUnit) : 0}
              target={TARGET[energyUnit]}
              unit={energyUnit}
              color="energy"
            />
            <TargetBar
              compact
              label="Protein"
              goal="floor"
              eaten={filled ? MEAL.proteinG : 0}
              target={TARGET.proteinG}
              unit="g"
              color="protein"
            />
          </Card>
        </Animated.View>
      )}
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
  bars: { gap: Spacing.three, marginTop: Spacing.two },
})
