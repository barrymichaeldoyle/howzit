import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { BarChart } from '@/components/bar-chart'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { Field } from '@/components/field'
import { BadgesCard } from '@/components/badges'
import { DaysLogged, LevelBar } from '@/components/level'
import { LineChart } from '@/components/line-chart'
import { Screen } from '@/components/screen'
import { Segmented } from '@/components/segmented'
import { WeekRecapCard } from '@/components/week-recap'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { kjToKcal } from '@/convex/lib/energy'
import { LIMITS } from '@/convex/lib/person'
import { useTotals, useWeights } from '@/hooks/use-day'
import { useGame } from '@/hooks/use-game'
import { useLogWeight } from '@/hooks/use-log'
import { useProfile } from '@/hooks/use-profile'
import { useTheme } from '@/hooks/use-theme'
import { useToday } from '@/hooks/use-today'
import { dayLabel, oneDecimal, weekdayInitial } from '@/lib/format'
import { problemText } from '@/lib/problem'

const RANGES = [
  { days: 7, label: '7 days' },
  { days: 28, label: '4 weeks' },
] as const

function WeightCard({ today }: { today: string }) {
  const theme = useTheme()
  const weights = useWeights()
  const logWeight = useLogWeight()
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  const kg = Number(text.trim().replace(',', '.'))
  const valid = kg >= LIMITS.weightKg.min && kg <= LIMITS.weightKg.max
  const save = async () => {
    setError(null)
    try {
      await logWeight({ kg, day: today })
      setText('')
    } catch (caught) {
      setError(problemText(caught, 'That did not save. Try again.'))
    }
  }

  const first = weights?.[0]
  const latest = weights?.at(-1)
  const change =
    first === undefined || latest === undefined ? 0 : latest.kg - first.kg
  return (
    <Card style={styles.card}>
      <View style={styles.cardHeader}>
        <ThemedText type="heading">Weight</ThemedText>
        {latest !== undefined && (
          <ThemedText type="heading" numeric>
            {oneDecimal(latest.kg)} kg
          </ThemedText>
        )}
      </View>
      {weights !== undefined && weights.length > 1 && first !== undefined && (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {change === 0
              ? 'No change'
              : `${change < 0 ? 'Down' : 'Up'} ${oneDecimal(Math.abs(change))} kg`}{' '}
            since {dayLabel(first.day)}
          </ThemedText>
          <LineChart
            points={weights.map((weight) => ({
              key: weight.day,
              value: weight.kg,
            }))}
            color={theme.energy}
            format={(value) => `${oneDecimal(value)}`}
            summary={`Weight from ${oneDecimal(first.kg)} to ${oneDecimal(latest?.kg ?? first.kg)} kilograms over ${weights.length} weigh-ins`}
          />
        </>
      )}
      {weights !== undefined && weights.length <= 1 && (
        <ThemedText type="small" themeColor="textSecondary">
          Weigh in now and then and the trend shows here. Once a week is plenty.
        </ThemedText>
      )}
      <View style={styles.weighIn}>
        <Field
          onCard
          label="Today's weight"
          unit="kg"
          value={text}
          onChangeText={setText}
          keyboardType="decimal-pad"
          maxLength={5}
        />
        <Button label="Save" disabled={!valid} onPress={() => void save()} />
      </View>
      {error !== null && (
        <ThemedText type="label" themeColor="accent" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}
    </Card>
  )
}

export default function ProgressScreen() {
  const theme = useTheme()
  const profile = useProfile()
  const today = useToday()
  const [range, setRange] = useState<7 | 28>(7)
  const totals = useTotals(today, range)
  const game = useGame(today)

  if (profile === undefined || profile === null) {
    return <Screen titled>{null}</Screen>
  }
  const unit = profile.energyUnit
  const energy = (kj: number) => (unit === 'kJ' ? kj : kjToKcal(kj))
  const label = (day: string) =>
    range === 7 ? weekdayInitial(day) : dayLabel(day)

  // Averages count only days with food logged, so a missed day does not
  // read as a day of eating nothing.
  const everyLogged = totals?.filter((day) => day.logged) ?? []
  // Today is still being eaten. Counting it would drag the average down
  // every morning, so it waits until the day is over.
  const finished = everyLogged.filter((day) => day.day !== today)
  const logged = finished.length > 0 ? finished : everyLogged
  const average = (pick: (day: (typeof logged)[number]) => number) =>
    logged.length === 0
      ? 0
      : logged.reduce((sum, day) => sum + pick(day), 0) / logged.length
  const averageEnergy = Math.round(energy(average((day) => day.energyKj)))
  const averageProtein = Math.round(average((day) => day.proteinG))
  const minutes = totals?.reduce((sum, day) => sum + day.minutes, 0) ?? 0
  const proteinTarget = profile.targetProteinG
  const hitProtein =
    proteinTarget === undefined
      ? 0
      : logged.filter((day) => day.proteinG >= proteinTarget).length

  return (
    <Screen titled>
      {game !== undefined && game !== null && (
        <Card style={styles.card}>
          <View style={styles.cardHeader}>
            <DaysLogged total={game.days.total} thisWeek={game.days.thisWeek} />
            <ThemedText type="small" themeColor="textSecondary">
              {game.days.thisWeek} this week
            </ThemedText>
          </View>
          <LevelBar level={game.level} />
          <ThemedText type="small" themeColor="textSecondary">
            Points come from logging, reaching protein, landing close to your
            energy target, training and weighing in.
          </ThemedText>
        </Card>
      )}
      {game !== undefined && game !== null && game.lastWeek !== null && (
        <WeekRecapCard recap={game.lastWeek} />
      )}
      <Segmented
        options={RANGES.map(({ days, label: name }) => ({
          value: days,
          label: name,
        }))}
        value={range}
        onChange={setRange}
      />

      {totals !== undefined && (
        <>
          <Card style={styles.card}>
            <View style={styles.cardHeader}>
              <ThemedText type="heading">Energy</ThemedText>
              {logged.length > 0 && (
                <ThemedText type="small" themeColor="textSecondary">
                  {averageEnergy} {unit} a day on average
                </ThemedText>
              )}
            </View>
            <BarChart
              bars={totals.map((day) => ({
                key: day.day,
                value: energy(day.energyKj),
                label: label(day.day),
                soft: day.day === today,
              }))}
              target={
                profile.targetEnergyKj === undefined
                  ? undefined
                  : energy(profile.targetEnergyKj)
              }
              color={theme.energy}
              summary={`Energy over ${range} days. Logged on ${logged.length} days, averaging ${averageEnergy} ${unit}.`}
            />
          </Card>

          <Card style={styles.card}>
            <View style={styles.cardHeader}>
              <ThemedText type="heading">Protein</ThemedText>
              {logged.length > 0 && (
                <ThemedText type="small" themeColor="textSecondary">
                  {averageProtein} g a day on average
                </ThemedText>
              )}
            </View>
            <BarChart
              bars={totals.map((day) => ({
                key: day.day,
                value: day.proteinG,
                label: label(day.day),
                soft: day.day === today,
              }))}
              target={proteinTarget}
              color={theme.protein}
              summary={`Protein over ${range} days. Logged on ${logged.length} days, averaging ${averageProtein} grams.`}
            />
            {proteinTarget !== undefined && logged.length > 0 && (
              <ThemedText type="small" themeColor="textSecondary">
                Reached your protein target on {hitProtein} of {logged.length}{' '}
                logged {logged.length === 1 ? 'day' : 'days'}.
              </ThemedText>
            )}
          </Card>

          <Card style={styles.card}>
            <View style={styles.cardHeader}>
              <ThemedText type="heading">Training</ThemedText>
              <ThemedText type="heading" numeric>
                {Math.round(minutes)} min
              </ThemedText>
            </View>
            <BarChart
              bars={totals.map((day) => ({
                key: day.day,
                value: day.minutes,
                label: label(day.day),
              }))}
              color={theme.text}
              summary={`${Math.round(minutes)} minutes of training over ${range} days.`}
            />
          </Card>
        </>
      )}

      <WeightCard today={today} />
      {game !== undefined && game !== null && (
        <BadgesCard badges={game.badges} />
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.three },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    // A long figure drops under its heading at large text sizes.
    flexWrap: 'wrap',
    columnGap: Spacing.two,
  },
  weighIn: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.three },
})
