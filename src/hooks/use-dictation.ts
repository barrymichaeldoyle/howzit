import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition'
import * as Haptics from 'expo-haptics'
import { useRef, useState } from 'react'

const FALLBACK_LANGUAGE = 'en-US'

function deviceLanguage(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale
  } catch {
    return FALLBACK_LANGUAGE
  }
}

function join(before: string, spoken: string): string {
  if (before.trim() === '') {
    return spoken
  }
  return spoken === '' ? before : `${before.trimEnd()} ${spoken}`
}

/**
 * Speech to text for the message box. While listening, `onText` receives
 * the text from before dictation started with the words heard so far added
 * to the end. The speech is recognised by the phone's own service, so no
 * audio is sent to Howzit.
 */
export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Text that is settled: what was typed before, plus finished phrases.
  const settled = useRef('')
  const language = useRef(deviceLanguage())
  // Set once the message has been sent, so late results are dropped.
  const discarded = useRef(false)
  // The box as it was before dictation, for cancelling.
  const before = useRef('')
  // The box as it is now, with everything heard so far.
  const latest = useRef('')
  // What to do with the words once the recogniser has finished.
  const afterEnd = useRef<((text: string) => void) | null>(null)
  const fallback = useRef<ReturnType<typeof setTimeout> | null>(null)
  // The recogniser's events reach every mounted box, and the Today and
  // Coach tabs both have one. Only the box that started listening acts on
  // them, or words sent from one tab stay behind in the other.
  const owner = useRef(false)
  // Set while restarting in the fallback language, so the first session's
  // end does not give up ownership.
  const restarting = useRef(false)

  const finish = () => {
    if (fallback.current !== null) {
      clearTimeout(fallback.current)
      fallback.current = null
    }
    const then = afterEnd.current
    afterEnd.current = null
    then?.(latest.current)
  }

  const begin = () => {
    ExpoSpeechRecognitionModule.start({
      lang: language.current,
      interimResults: true,
      // Keeps listening through pauses, until the person taps stop.
      continuous: true,
      addsPunctuation: true,
      iosTaskHint: 'dictation',
      // Drives the waveform, so the person can see they are being heard.
      volumeChangeEventOptions: { enabled: true, intervalMillis: 80 },
    })
  }

  // A tap felt at the start and end, as with the system's own dictation.
  useSpeechRecognitionEvent('start', () => {
    if (!owner.current) {
      return
    }
    restarting.current = false
    setListening(true)
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
  })
  useSpeechRecognitionEvent('end', () => {
    if (!owner.current) {
      return
    }
    if (!restarting.current) {
      owner.current = false
    }
    setListening(false)
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    finish()
  })
  useSpeechRecognitionEvent('result', (event) => {
    if (!owner.current || discarded.current) {
      return
    }
    const spoken = event.results[0]?.transcript ?? ''
    const text = join(settled.current, spoken)
    if (event.isFinal) {
      settled.current = text
    }
    latest.current = text
    onText(text)
  })
  useSpeechRecognitionEvent('error', (event) => {
    if (!owner.current) {
      return
    }
    setListening(false)
    switch (event.error) {
      case 'aborted':
      case 'no-speech':
        // Stopping, or saying nothing, is not a fault worth a message.
        finish()
        return
      case 'language-not-supported':
        if (language.current !== FALLBACK_LANGUAGE) {
          language.current = FALLBACK_LANGUAGE
          restarting.current = true
          begin()
          return
        }
        setError('Dictation is not available in your language.')
        return
      case 'not-allowed':
        setError(
          'Allow the microphone and speech recognition for Howzit in Settings to dictate.',
        )
        return
      default:
        // The words stay in the box to send by hand.
        afterEnd.current = null
        setError('Dictation stopped. Tap the microphone to try again.')
    }
  })

  const start = async (current: string) => {
    setError(null)
    if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
      setError('Dictation is not available on this phone.')
      return
    }
    const permission =
      await ExpoSpeechRecognitionModule.requestPermissionsAsync()
    if (!permission.granted) {
      setError(
        'Allow the microphone and speech recognition for Howzit in Settings to dictate.',
      )
      return
    }
    settled.current = current
    before.current = current
    latest.current = current
    discarded.current = false
    owner.current = true
    begin()
  }

  const stop = () => {
    if (listening) {
      ExpoSpeechRecognitionModule.stop()
    }
  }

  /**
   * Stops listening and hands over the words once the last of them have
   * arrived. People forget a second tap to send, so finishing can send.
   */
  const stopThen = (then: (text: string) => void) => {
    if (!listening) {
      then(latest.current)
      return
    }
    afterEnd.current = then
    // In case the recogniser never says it has ended.
    fallback.current = setTimeout(finish, 2000)
    ExpoSpeechRecognitionModule.stop()
  }

  /** Stops listening and throws away anything not yet delivered. */
  const discard = () => {
    discarded.current = true
    afterEnd.current = null
    if (listening) {
      ExpoSpeechRecognitionModule.abort()
    } else {
      owner.current = false
    }
  }

  /** Stops listening and puts the box back as it was before. */
  const cancel = () => {
    discard()
    onText(before.current)
  }

  return { listening, error, start, stop, stopThen, discard, cancel }
}
