import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import { Button } from '@/components/button'
import { Icon } from '@/components/icon'
import { Option } from '@/components/option'
import { Screen } from '@/components/screen'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { MESSAGES_PER_DAY } from '@/convex/lib/access'
import { usePlan } from '@/hooks/use-plan'
import {
  buy,
  isPending,
  manageUrl,
  purchasesAvailable,
  restore,
  useOffers,
} from '@/hooks/use-purchases'
import { PRIVACY_URL, TERMS_URL } from '@/lib/links'
import { STORE_ACCOUNT, STORE_NAME } from '@/lib/store'
import { useTheme } from '@/hooks/use-theme'

const INCLUDED = [
  'Plans, reviews and advice, with no weekly limit',
  'Training plans towards your events',
  'Meals logged from a photo',
  'Search across your whole chat',
  `${MESSAGES_PER_DAY.plus} messages a day`,
]

const PERIODS = [
  {
    period: 'yearly',
    label: 'Yearly',
    detail: 'Billed once a year',
  },
  {
    period: 'monthly',
    label: 'Monthly',
    detail: 'Billed every month',
  },
] as const

type Period = (typeof PERIODS)[number]['period']

function standing(status: ReturnType<typeof usePlan>): string | null {
  if (status === undefined || status === null) {
    return null
  }
  if (status.plan === 'plus') {
    return 'You are on Plus.'
  }
  if (status.plan === 'trial') {
    const days = status.trialDaysLeft
    return `Your free trial has ${days === 1 ? '1 day' : `${days} days`} left.`
  }
  return `You have ${status.coachLeft ?? 0} of ${status.coachPerWeek} free coach replies left this week.`
}

export default function PlusScreen() {
  const router = useRouter()
  const theme = useTheme()
  const status = usePlan()
  const { offers, retry } = useOffers()
  const [period, setPeriod] = useState<Period>('yearly')
  const [busy, setBusy] = useState(false)
  const [bought, setBought] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const note = standing(status)
  const onPlus = status?.plan === 'plus'
  const live = offers !== undefined && offers.length > 0

  // The store tells the server, and the server changes the plan. The
  // screen closes when that lands, a moment after paying.
  useEffect(() => {
    if (bought && onPlus) {
      router.back()
    }
  }, [bought, onPlus, router])

  const options = live
    ? offers.map((offer) => ({
        period: offer.period,
        label: offer.period === 'yearly' ? 'Yearly' : 'Monthly',
        detail: `${offer.price} a ${offer.period === 'yearly' ? 'year' : 'month'}`,
      }))
    : PERIODS
  const chosen = offers?.find((offer) => offer.period === period) ?? offers?.[0]

  const run = async (task: () => Promise<boolean>, nothing: string | null) => {
    setProblem(null)
    setBusy(true)
    try {
      if (await task()) {
        setBought(true)
      } else {
        setProblem(nothing)
      }
    } catch (error) {
      setProblem(
        isPending(error)
          ? `Your payment is waiting for approval. Plus starts once ${STORE_NAME} confirms it.`
          : 'That did not go through. You have not been charged.',
      )
    } finally {
      setBusy(false)
    }
  }

  const footer = onPlus ? (
    <View style={styles.footer}>
      <Button
        label="Manage subscription"
        onPress={() => void manageUrl().then((url) => Linking.openURL(url))}
      />
    </View>
  ) : live && chosen !== undefined ? (
    <View style={styles.footer}>
      {problem !== null && (
        <ThemedText type="label" themeColor="accent" accessibilityRole="alert">
          {problem}
        </ThemedText>
      )}
      <Button
        label={bought ? 'Switching on Plus' : 'Start Plus'}
        disabled={busy || bought}
        onPress={() => void run(() => buy(chosen), null)}
      />
      <ThemedText type="small" themeColor="textSecondary">
        Renews until you cancel. Cancel any time in {STORE_NAME}.
      </ThemedText>
      <View style={styles.links}>
        <Button
          kind="quiet"
          label="Restore purchases"
          disabled={busy}
          onPress={() =>
            void run(
              restore,
              `No earlier purchase was found for this ${STORE_ACCOUNT}.`,
            )
          }
        />
        <Button
          kind="quiet"
          label="Terms"
          onPress={() => void Linking.openURL(TERMS_URL)}
        />
        <Button
          kind="quiet"
          label="Privacy"
          onPress={() => void Linking.openURL(PRIVACY_URL)}
        />
      </View>
    </View>
  ) : !purchasesAvailable ? (
    <View style={styles.footer}>
      <Button label="Start Plus" disabled />
      <ThemedText type="small" themeColor="textSecondary">
        Plus cannot be bought on this phone yet.
      </ThemedText>
    </View>
  ) : offers === undefined ? (
    <View style={styles.footer}>
      <Button label="Loading prices" disabled />
    </View>
  ) : (
    <View style={styles.footer}>
      <ThemedText type="label" themeColor="accent" accessibilityRole="alert">
        {problem ??
          `Could not reach ${STORE_NAME}. Check your connection and try again.`}
      </ThemedText>
      <Button label="Try again" onPress={retry} />
      <View style={styles.links}>
        <Button
          kind="quiet"
          label="Restore purchases"
          disabled={busy}
          onPress={() =>
            void run(
              restore,
              `No earlier purchase was found for this ${STORE_ACCOUNT}.`,
            )
          }
        />
        <Button
          kind="quiet"
          label="Terms"
          onPress={() => void Linking.openURL(TERMS_URL)}
        />
        <Button
          kind="quiet"
          label="Privacy"
          onPress={() => void Linking.openURL(PRIVACY_URL)}
        />
      </View>
    </View>
  )

  return (
    <Screen footer={footer}>
      <View style={styles.close}>
        <Button kind="quiet" label="Close" onPress={() => router.back()} />
      </View>

      <View style={styles.head}>
        <ThemedText type="title">Howzit Plus</ThemedText>
        <ThemedText themeColor="textSecondary">
          The full coach, whenever you ask.
        </ThemedText>
      </View>

      <View style={styles.list}>
        {INCLUDED.map((line) => (
          <View key={line} style={styles.line}>
            <Icon name="check" color={theme.accent} size={20} />
            <ThemedText style={styles.lineText}>{line}</ThemedText>
          </View>
        ))}
      </View>

      {!onPlus && (
        <View accessibilityRole="radiogroup" style={styles.options}>
          {options.map((item) => (
            <Option
              key={item.period}
              label={item.label}
              detail={item.detail}
              selected={period === item.period}
              onPress={() => setPeriod(item.period)}
            />
          ))}
        </View>
      )}

      <ThemedText type="small" themeColor="textSecondary">
        Logging by text and voice, your dashboard and your progress stay free.
        Questions about your health are always answered in full.
      </ThemedText>
      {note !== null && (
        <ThemedText type="small" themeColor="textSecondary">
          {note}
        </ThemedText>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  close: { flexDirection: 'row' },
  head: { gap: Spacing.one, marginBottom: Spacing.two },
  list: { gap: Spacing.three, marginBottom: Spacing.three },
  line: { flexDirection: 'row', gap: Spacing.three, alignItems: 'center' },
  lineText: { flex: 1 },
  options: { gap: Spacing.two },
  footer: { gap: Spacing.two, padding: Spacing.three },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
})
