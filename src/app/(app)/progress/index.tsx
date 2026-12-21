import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { BarChart } from '@/components/bar-chart'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { Field } from '@/components/field'
import { Icon, type IconName } from '@/components/icon'
import { BadgesCard } from '@/components/badges'
import { DaysLogged } from '@/components/level'
import { LineChart } from '@/components/line-chart'
import { StrengthCard } from '@/components/strength-card'
import { Screen } from '@/components/screen'
import { Segmented } from '@/components/segmented'
import { WeekRecapCard } from '@/components/week-recap'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { energyFigure, kjToKcal } from '@/convex/lib/energy'
import { LIMITS } from '@/convex/lib/person'
import { bodyWeight, toKg } from '@/convex/lib/weight'
import { useTotals, useWeights } from '@/hooks/use-day'
import { useGame } from '@/hooks/use-game'
import { useLogWeight } from '@/hooks/use-log'
import { useProfile, useTracking, useWeightUnit } from '@/hooks/use-profile'
import { useTheme } from '@/hooks/use-theme'
import { useToday } from '@/hooks/use-today'
import { dayLabel, oneDecimal, weekdayInitial } from '@/lib/format'
import { FIBRE_AIM_G, SAT_FAT_LIMIT_G } from '@/lib/nutrients'
import { problemText } from '@/lib/problem'
import {
  changeText,
  CHART_DAYS,
  CHART_POINTS,
  gramsAverage,
  summarise,
  tierFor,
} from '@/lib/progress'

const RANGES = [
  { days: 7, label: '7 days' },
  { days: 28, label: '4 weeks' },
] as const

/**
 * A chart's title with its headline figure set large in the chart's own
 * colour, and what the figure means under it.
 */
function ChartHead({
  title,
  figure,
  note,
  color,
}: {
  title: string
  figure: string | undefined
  note?: string | undefined
  color: string
}) {
  return (
    <View style={styles.head}>
      <ThemedText type="label" themeColor="textSecondary">
        {title}
      </ThemedText>
      {figure !== undefined && (
        <ThemedText type="figure" numeric style={{ color }}>
          {figure}
        </ThemedText>
      )}
      {note !== undefined && (
        <ThemedText type="small" themeColor="textSecondary">
          {note}
        </ThemedText>
      )}
    </View>
  )
}

function WeightCard({ today }: { today: string }) {
  const theme = useTheme()
  const weights = useWeights()
  const logWeight = useLogWeight()
  const unit = useWeightUnit()
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  const kg = toKg(Number(text.trim().replace(',', '.')), unit)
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
  // Worked out in the unit shown, so the change matches the two figures.
  const change =
    first === undefined || latest === undefined
      ? 0
      : Math.round(
          (bodyWeight(latest.kg, unit) - bodyWeight(first.kg, unit)) * 10,
        ) / 10
  return (
    <Card style={styles.card}>
      <ChartHead
        title="Weight"
        figure={
          latest === undefined
            ? undefined
            : `${oneDecimal(bodyWeight(latest.kg, unit))} ${unit}`
        }
        note={
          weights !== undefined && weights.length > 1 && first !== undefined
            ? `${
                change === 0
                  ? 'No change'
                  : `${change < 0 ? 'Down' : 'Up'} ${oneDecimal(Math.abs(change))} ${unit}`
              } since ${dayLabel(first.day)}`
            : undefined
        }
        color={theme.weighed}
      />
      {weights !== undefined && weights.length > 1 && first !== undefined && (
        <>
          <LineChart
            points={weights.map((weight) => ({
              key: weight.day,
              value: bodyWeight(weight.kg, unit),
            }))}
            color={theme.weighed}
            format={(value) => `${oneDecimal(value)}`}
            summary={`Weight from ${oneDecimal(bodyWeight(first.kg, unit))} to ${oneDecimal(bodyWeight(latest?.kg ?? first.kg, unit))} ${unit === 'kg' ? 'kilograms' : 'pounds'} over ${weights.length} weigh-ins`}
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
          unit={unit}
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

// What the page will hold, said before there is anything to draw.
const COMING: { icon: IconName; text: string }[] = [
  { icon: 'meal', text: 'Energy and protein, day by day' },
  { icon: 'dumbbell', text: 'Training minutes each week' },
  { icon: 'scale', text: 'Your weight trend, from the odd weigh-in' },
  { icon: 'star', text: 'Badges for showing up' },
]

/** The page before anything is logged: what will appear, and no charts. */
function GettingStarted() {
  const theme = useTheme()
  return (
    <Card style={styles.card}>
      <ThemedText type="heading">Your progress builds here</ThemedText>
      <ThemedText themeColor="textSecondary">
        Tell the coach what you eat or how you train. After the first day this
        page starts to fill in.
      </ThemedText>
      <View style={styles.coming}>
        {COMING.map(({ icon, text }) => (
          <View key={icon} style={styles.comingRow}>
            <View
              style={[styles.comingIcon, { backgroundColor: theme.raised }]}
            >
              <Icon name={icon} color={theme.textSecondary} size={20} />
            </View>
            <ThemedText style={styles.comingText}>{text}</ThemedText>
          </View>
        ))}
      </View>
    </Card>
  )
}

/** One number with what it counts, for the first days and for comparisons. */
function Stat({
  figure,
  unit,
  label,
  note,
  color,
}: {
  figure: string
  // Drawn smaller than the figure. Tiles shrink a figure that does not
  // fit, so a long unit such as "kcal" made one tile's number smaller
  // than its neighbour's.
  unit?: string
  label: string
  note?: string | undefined
  // The figure's colour, matching the ring or chart it belongs to.
  color: string
}) {
  const theme = useTheme()
  return (
    <View
      style={[styles.stat, { backgroundColor: theme.backgroundElement }]}
      accessible
      accessibilityLabel={`${label}: ${figure}${unit === undefined ? '' : ` ${unit}`}${note === undefined ? '' : `, ${note}`}`}
    >
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText
        type="figure"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{ color }}
      >
        {figure}
        {unit !== undefined && (
          <ThemedText
            style={[styles.statUnit, { color }]}
          >{` ${unit}`}</ThemedText>
        )}
      </ThemedText>
      {note !== undefined && (
        <ThemedText type="small" themeColor="textSecondary">
          {note}
        </ThemedText>
      )}
    </View>
  )
}

/** A chart's place before it has enough to draw. */
function ChartWaiting({ title, needs }: { title: string; needs: string }) {
  return (
    <Card style={styles.card}>
      <ThemedText type="heading">{title}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {needs}
      </ThemedText>
    </Card>
  )
}

export default function ProgressScreen() {
  const theme = useTheme()
  const profile = useProfile()
  const today = useToday()
  const [range, setRange] = useState<7 | 28>(7)
  // Four weeks every time. The week view and the comparison are cut from it.
  const month = useTotals(today, 28)
  const game = useGame(today)
  const tracking = useTracking()

  if (
    profile === undefined ||
    profile === null ||
    game === undefined ||
    game === null ||
    month === undefined
  ) {
    return <Screen titled>{null}</Screen>
  }
  const unit = profile.energyUnit
  const energy = (kj: number) => (unit === 'kJ' ? kj : kjToKcal(kj))
  const tier = tierFor(game.days.total)
  const week = month.slice(-7)
  const weekBefore = month.slice(-14, -7)
  // The longer range only matters once something sits outside the week.
  const hasOlder = month
    .slice(0, -7)
    .some((day) => day.logged || day.minutes > 0)
  const shownRange = hasOlder ? range : 7
  const totals = shownRange === 7 ? week : month
  const label = (day: string) =>
    shownRange === 7 ? weekdayInitial(day) : dayLabel(day)

  const span = summarise(totals, today)
  const averageEnergy = Math.round(energy(span.energyKj))
  const averageProtein = Math.round(span.proteinG)
  const proteinTarget = profile.targetProteinG
  const hitProtein =
    proteinTarget === undefined
      ? 0
      : totals.filter(
          (day) =>
            day.logged && day.day !== today && day.proteinG >= proteinTarget,
        ).length
  const enoughFood = span.logged >= CHART_POINTS
  // Fibre and saturated fat for people who chose to see them on Today.
  // Days logged before these were estimated are left out.
  const fibre = gramsAverage(
    totals,
    (day) => day.fibreG,
    (grams) => grams >= FIBRE_AIM_G,
    today,
  )
  const satFat = gramsAverage(
    totals,
    (day) => day.satFatG,
    (grams) => grams <= SAT_FAT_LIMIT_G,
    today,
  )
  const showFibre = tracking?.fibre === true && fibre.days >= CHART_POINTS
  const showSatFat = tracking?.satFat === true && satFat.days >= CHART_POINTS
  const toGo = CHART_DAYS - game.days.total

  const all = summarise(month, today)
  const now = summarise(week, today)
  const before = summarise(weekBefore)

  return (
    <Screen titled>
      {tier === 'empty' ? (
        <GettingStarted />
      ) : (
        <Card style={styles.card}>
          <View style={styles.cardHeader}>
            <DaysLogged total={game.days.total} thisWeek={game.days.thisWeek} />
            <ThemedText type="small" themeColor="textSecondary">
              {game.days.thisWeek} this week
            </ThemedText>
          </View>
        </Card>
      )}

      {tier === 'early' && (
        <>
          <View style={styles.stats}>
            {all.logged > 0 && (
              <>
                <Stat
                  label="Energy a day"
                  color={theme.energy}
                  figure={energyFigure(all.energyKj, unit)}
                  unit={unit}
                  note={`over ${all.logged} logged ${all.logged === 1 ? 'day' : 'days'}`}
                />
                <Stat
                  label="Protein a day"
                  color={theme.protein}
                  figure={String(Math.round(all.proteinG))}
                  unit="g"
                  note={
                    proteinTarget === undefined
                      ? undefined
                      : `aiming for about ${proteinTarget} g`
                  }
                />
              </>
            )}
            {all.trainedDays > 0 && (
              <Stat
                label="Training"
                color={theme.training}
                figure={String(Math.round(all.minutes))}
                unit="min"
                note={`across ${all.trainedDays} ${all.trainedDays === 1 ? 'day' : 'days'}`}
              />
            )}
          </View>
          <ThemedText
            type="small"
            themeColor="textSecondary"
            style={styles.centred}
          >
            {`Trend charts appear after ${CHART_DAYS} days of logging. ${toGo} to go, whenever they happen.`}
          </ThemedText>
        </>
      )}

      {tier !== 'empty' && tier !== 'early' && (
        <>
          {game.lastWeek !== null && <WeekRecapCard recap={game.lastWeek} />}

          {tier === 'compare' && now.logged > 0 && before.logged > 0 && (
            <View style={styles.section}>
              <ThemedText type="heading" accessibilityRole="header">
                Last 7 days
              </ThemedText>
              <View style={styles.stats}>
                <Stat
                  label="Energy a day"
                  color={theme.energy}
                  figure={energyFigure(now.energyKj, unit)}
                  unit={unit}
                  note={changeText(
                    energy(now.energyKj),
                    energy(before.energyKj),
                    unit,
                  )}
                />
                <Stat
                  label="Protein a day"
                  color={theme.protein}
                  figure={String(Math.round(now.proteinG))}
                  unit="g"
                  note={changeText(now.proteinG, before.proteinG, 'g')}
                />
                <Stat
                  label="Training"
                  color={theme.training}
                  figure={String(Math.round(now.minutes))}
                  unit="min"
                  note={changeText(now.minutes, before.minutes, 'min')}
                />
                <Stat
                  label="Days logged"
                  color={theme.accent}
                  figure={`${now.logged} of 7`}
                  note={`${before.logged} the week before`}
                />
              </View>
            </View>
          )}

          {hasOlder && (
            <Segmented
              options={RANGES.map(({ days, label: name }) => ({
                value: days,
                label: name,
              }))}
              value={range}
              onChange={setRange}
            />
          )}

          {enoughFood ? (
            <>
              <Card style={styles.card}>
                <ChartHead
                  title="Energy"
                  figure={`${averageEnergy} ${unit}`}
                  note="A day on average"
                  color={theme.energy}
                />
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
                  targetNote="The line is your average target. Training days sit above it and rest days below."

                  color={theme.energy}
                  summary={`Energy over ${shownRange} days. Logged on ${span.logged} days, averaging ${averageEnergy} ${unit}.`}
                />
              </Card>

              <Card style={styles.card}>
                <ChartHead
                  title="Protein"
                  figure={`${averageProtein} g`}
                  note={
                    proteinTarget === undefined
                      ? 'A day on average'
                      : `A day on average. Target reached on ${hitProtein} of ${span.logged} logged ${span.logged === 1 ? 'day' : 'days'}.`
                  }
                  color={theme.protein}
                />
                <BarChart
                  bars={totals.map((day) => ({
                    key: day.day,
                    value: day.proteinG,
                    label: label(day.day),
                    soft: day.day === today,
                  }))}
                  target={proteinTarget}
                  color={theme.protein}
                  summary={`Protein over ${shownRange} days. Logged on ${span.logged} days, averaging ${averageProtein} grams.`}
                />
              </Card>

              {showFibre && (
                <Card style={styles.card}>
                  <ChartHead
                    title="Fibre"
                    figure={`${Math.round(fibre.average)} g`}
                    note={
                      fibre.within === 0
                        ? 'A day on average.'
                        : `A day on average. ${FIBRE_AIM_G} g or more on ${fibre.within} of ${fibre.days} days.`
                    }
                    color={theme.weighed}
                  />
                  <BarChart
                    bars={totals.map((day) => ({
                      key: day.day,
                      value: day.fibreG ?? 0,
                      label: label(day.day),
                      soft: day.day === today,
                    }))}
                    target={FIBRE_AIM_G}
                    targetNote={`The line is ${FIBRE_AIM_G} g, a general aim for adults.`}
                    color={theme.weighed}
                    summary={`Fibre over ${shownRange} days, averaging ${Math.round(fibre.average)} grams.`}
                  />
                </Card>
              )}

              {showSatFat && (
                <Card style={styles.card}>
                  <ChartHead
                    title="Saturated fat"
                    figure={`${Math.round(satFat.average)} g`}
                    note={
                      satFat.within === 0
                        ? 'A day on average.'
                        : `A day on average. Under ${SAT_FAT_LIMIT_G} g on ${satFat.within} of ${satFat.days} days.`
                    }
                    color={theme.gold}
                  />
                  <BarChart
                    bars={totals.map((day) => ({
                      key: day.day,
                      value: day.satFatG ?? 0,
                      label: label(day.day),
                      soft: day.day === today,
                    }))}
                    target={SAT_FAT_LIMIT_G}
                    targetNote={`The line is ${SAT_FAT_LIMIT_G} g, a general limit for adults.`}
                    color={theme.gold}
                    summary={`Saturated fat over ${shownRange} days, averaging ${Math.round(satFat.average)} grams.`}
                  />
                </Card>
              )}
            </>
          ) : (
            <ChartWaiting
              title="Energy and protein"
              needs={`Log food on ${CHART_POINTS} days ${shownRange === 7 ? 'this week' : 'in these 4 weeks'} and the charts show here.`}
            />
          )}

          {span.minutes > 0 ? (
            <Card style={styles.card}>
              <ChartHead
                title="Training"
                figure={`${Math.round(span.minutes)} min`}
                note={`Across ${span.trainedDays} ${span.trainedDays === 1 ? 'day' : 'days'}`}
                color={theme.training}
              />
              <BarChart
                bars={totals.map((day) => ({
                  key: day.day,
                  value: day.minutes,
                  label: label(day.day),
                }))}
                color={theme.training}
                summary={`${Math.round(span.minutes)} minutes of training over ${shownRange} days.`}
              />
            </Card>
          ) : (
            <ChartWaiting
              title="Training"
              needs="Tell the coach about a workout and your training minutes show here."
            />
          )}
        </>
      )}

      <StrengthCard today={today} />
      <WeightCard today={today} />
      <BadgesCard badges={game.badges} />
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
  head: { gap: 2 },
  section: { gap: Spacing.two },
  centred: { textAlign: 'center' },
  coming: { gap: Spacing.three },
  comingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  comingIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  comingText: { flex: 1 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  // Two across. A lone third card takes the full width.
  stat: {
    flexGrow: 1,
    flexBasis: '45%',
    borderRadius: 20,
    borderCurve: 'continuous',
    padding: Spacing.three,
    gap: 2,
  },
  statUnit: { fontSize: 17, fontWeight: 600 },
  weighIn: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.three },
})
