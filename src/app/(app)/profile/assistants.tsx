import { Stack } from 'expo-router'
import { useState } from 'react'
import { Alert, Share, StyleSheet, TextInput, View } from 'react-native'
import { Button } from '@/components/button'
import { CopyButton } from '@/components/copy-button'
import { Screen } from '@/components/screen'
import { SettingsGroup, SettingsRow } from '@/components/settings'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import type { Id } from '@/convex/_generated/dataModel'
import {
  useAccessTokens,
  useCreateAccessToken,
  useRevokeAccessToken,
} from '@/hooks/use-access-tokens'
import { useTheme } from '@/hooks/use-theme'
import { mcpUrl } from '@/lib/mcp-url'
import { problemText } from '@/lib/problem'

const ADDRESS = mcpUrl(process.env.EXPO_PUBLIC_CONVEX_URL ?? '')

function usedText(lastUsedAt: number | null): string {
  if (lastUsedAt === null) {
    return 'Not used yet'
  }
  const when = new Date(lastUsedAt)
  if (when.toDateString() === new Date().toDateString()) {
    return 'Last used today'
  }
  return `Last used ${when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
}

/**
 * Connecting an AI assistant such as Claude or Grok, which then reads and
 * changes the log and plan with the coach's own tools. Claude signs in
 * with the person's Howzit account. Assistants that cannot take a token
 * made here.
 */
export default function AssistantsScreen() {
  const theme = useTheme()
  const tokens = useAccessTokens()
  const create = useCreateAccessToken()
  const revoke = useRevokeAccessToken()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Shown once, straight after it is made, and never again.
  const [made, setMade] = useState<{ name: string; token: string } | null>(null)

  const submit = async () => {
    setError(null)
    setBusy(true)
    try {
      const label = name.trim() || 'AI assistant'
      const { token } = await create({ name: label })
      setMade({ name: label, token })
      setName('')
    } catch (caught) {
      setError(problemText(caught, 'That token was not made. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  const confirmRevoke = (id: Id<'accessTokens'>, label: string) => {
    Alert.alert(
      `Revoke “${label}”?`,
      'The assistant using it loses access straight away.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Revoke',
          style: 'destructive',
          onPress: () => {
            revoke({ id }).catch((caught: unknown) => {
              Alert.alert(problemText(caught, 'That did not work. Try again.'))
            })
          },
        },
      ],
    )
  }

  return (
    <Screen titled>
      <Stack.Screen options={{ title: 'AI assistants' }} />
      <View style={styles.page}>
        <ThemedText themeColor="textSecondary">
          Let Claude, Grok or another AI assistant see your log and plan, and
          log meals, workouts and plans for you. It uses the same tools as your
          coach, and what it saves shows here straight away.
        </ThemedText>

        <View style={styles.block}>
          <ThemedText type="label">Server address</ThemedText>
          <View
            style={[styles.well, { backgroundColor: theme.backgroundElement }]}
          >
            <ThemedText selectable style={styles.mono}>
              {ADDRESS}
            </ThemedText>
          </View>
          <View style={styles.row}>
            <CopyButton
              text={ADDRESS}
              label="Copy address"
              announcement="Address copied"
            />
            <Button
              kind="quiet"
              label="Share address"
              onPress={() => void Share.share({ message: ADDRESS })}
            />
          </View>
        </View>

        <View style={styles.block}>
          <ThemedText type="label">Claude</ThemedText>
          <ThemedText themeColor="textSecondary">
            In Claude, open Settings, then Connectors, and add a custom
            connector with the address above. Claude asks you to sign in to
            Howzit. Custom connectors need a paid Claude plan.
          </ThemedText>
        </View>

        <View style={styles.block}>
          <ThemedText type="label">Grok and others</ThemedText>
          <ThemedText themeColor="textSecondary">
            Give the assistant the address and a token from here. It sends the
            token as a bearer token. Anyone holding a token can read and change
            your log, so keep it private.
          </ThemedText>
        </View>

        {made !== null && (
          <View
            style={[styles.made, { backgroundColor: `${theme.accent}1F` }]}
            accessibilityLiveRegion="polite"
          >
            <ThemedText type="label">Token for {made.name}</ThemedText>
            <ThemedText selectable style={styles.mono}>
              {made.token}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Copy it now. Howzit only keeps a fingerprint, so it cannot show it
              again.
            </ThemedText>
            <View style={styles.row}>
              <CopyButton
                kind="primary"
                text={made.token}
                label="Copy token"
                announcement="Token copied"
              />
              <Button
                kind="quiet"
                label="Share token"
                onPress={() => void Share.share({ message: made.token })}
              />
              <Button kind="quiet" label="Done" onPress={() => setMade(null)} />
            </View>
          </View>
        )}

        <View style={styles.block}>
          <ThemedText type="label">New token</ThemedText>
          <TextInput
            accessibilityLabel="Name the assistant this token is for"
            placeholder="What it’s for, e.g. Grok"
            placeholderTextColor={theme.textSecondary}
            selectionColor={theme.accent}
            value={name}
            onChangeText={setName}
            maxLength={60}
            returnKeyType="done"
            onSubmitEditing={() => void submit()}
            style={[
              styles.input,
              { backgroundColor: theme.backgroundElement, color: theme.text },
            ]}
          />
          <Button
            label={busy ? 'Making…' : 'Make a token'}
            disabled={busy}
            onPress={() => void submit()}
          />
          {error !== null && (
            <ThemedText
              type="small"
              themeColor="danger"
              accessibilityRole="alert"
            >
              {error}
            </ThemedText>
          )}
        </View>

        {tokens !== undefined && tokens.length > 0 && (
          <SettingsGroup
            title="Your tokens"
            footer="Revoke a token you no longer use. Claude’s sign-in is not listed here: remove the connector in Claude to end it."
          >
            {tokens.map((token) => (
              <SettingsRow
                key={token._id}
                icon="key"
                hue="planned"
                label={`${token.name} · …${token.hint}`}
                detail={usedText(token.lastUsedAt)}
                value="Revoke"
                onPress={() => confirmRevoke(token._id, token.name)}
              />
            ))}
          </SettingsGroup>
        )}
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  page: { gap: Spacing.four },
  block: { gap: Spacing.two },
  well: {
    borderRadius: 16,
    borderCurve: 'continuous',
    padding: Spacing.three,
  },
  mono: { fontFamily: 'Menlo', fontSize: 14, lineHeight: 20 },
  made: {
    gap: Spacing.two,
    borderRadius: 20,
    borderCurve: 'continuous',
    padding: Spacing.three,
  },
  row: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
  input: {
    borderRadius: 16,
    borderCurve: 'continuous',
    padding: Spacing.three,
    fontSize: 17,
  },
})
