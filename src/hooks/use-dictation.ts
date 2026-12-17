import { requireOptionalNativeModule } from 'expo'
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition'
import * as Haptics from 'expo-haptics'
import { useEffect, useRef, useState } from 'react'

const FALLBACK_LANGUAGE = 'en-US'

type Subscription = { remove: () => void }

// Our module on Apple's SpeechAnalyzer, in modules/howzit-speech. It
// punctuates properly, where the older recogniser barely does.
type HowzitSpeech = {
  isAvailable: () => boolean
  start: (language: string) => Promise<void>
  stop: () => Promise<void>
  abort: () => Promise<void>
  addListener: {
    (event: 'onStart' | 'onEnd', listener: () => void): Subscription
    (
      event: 'onResult',
      listener: (event: { text: string; isFinal: boolean }) => void,
    ): Subscription
    (
      event: 'onError',
      listener: (event: { error: string }) => void,
    ): Subscription
    (
      event: 'onVolume',
      listener: (event: { value: number }) => void,
    ): Subscription
  }
}

const apple = requireOptionalNativeModule<HowzitSpeech>('HowzitSpeech')

type Engine = 'apple' | 'system'

function preferredEngine(): Engine {
  return apple?.isAvailable() === true ? 'apple' : 'system'
}

/** Which recogniser dictation will start with, for feedback reports. */
export function dictationEngineName(): string {
  if (apple === null) {
    return 'older, build lacks SpeechAnalyzer'
  }
  return preferredEngine() === 'apple'
    ? 'SpeechAnalyzer'
    : 'older, phone lacks SpeechAnalyzer'
}

/**
 * How loud the voice is, -2 to 10, from whichever recogniser is listening.
 * Below 0 is silence.
 */
export function useDictationLevel(onLevel: (value: number) => void) {
  const latest = useRef(onLevel)
  useEffect(() => {
    latest.current = onLevel
  })
  useSpeechRecognitionEvent('volumechange', (event) => onLevel(event.value))
  useEffect(() => {
    const subscription = apple?.addListener('onVolume', (event) =>
      latest.current(event.value),
    )
    return () => subscription?.remove()
  }, [])
}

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
 * to the end. The speech is recognised on the phone, by Apple's
 * SpeechAnalyzer where the phone has it and the older recogniser where it
 * does not, so no audio is sent to Howzit.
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
  const engine = useRef<Engine>(preferredEngine())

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
    if (engine.current === 'apple' && apple !== null) {
      void apple.start(language.current)
      return
    }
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

  const stopEngine = () => {
    if (engine.current === 'apple' && apple !== null) {
      void apple.stop()
    } else {
      ExpoSpeechRecognitionModule.stop()
    }
  }

  const abortEngine = () => {
    if (engine.current === 'apple' && apple !== null) {
      void apple.abort()
    } else {
      ExpoSpeechRecognitionModule.abort()
    }
  }

  // Both recognisers report through these. A tap is felt at the start and
  // end, as with the system's own dictation.
  const started = () => {
    if (!owner.current) {
      return
    }
    restarting.current = false
    setListening(true)
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
  }

  const ended = () => {
    if (!owner.current) {
      return
    }
    if (!restarting.current) {
      owner.current = false
    }
    setListening(false)
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    finish()
  }

  const heard = (spoken: string, isFinal: boolean) => {
    if (!owner.current || discarded.current) {
      return
    }
    const text = join(settled.current, spoken)
    if (isFinal) {
      settled.current = text
    }
    latest.current = text
    onText(text)
  }

  const failed = (code: string) => {
    if (!owner.current) {
      return
    }
    setListening(false)
    switch (code) {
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
        if (engine.current === 'apple') {
          // The newer model could not start, so the older one takes over
          // for good on this screen.
          engine.current = 'system'
          restarting.current = true
          begin()
          return
        }
        // The words stay in the box to send by hand.
        afterEnd.current = null
        setError('Dictation stopped. Tap the microphone to try again.')
    }
  }

  useSpeechRecognitionEvent('start', started)
  useSpeechRecognitionEvent('end', ended)
  useSpeechRecognitionEvent('result', (event) =>
    heard(event.results[0]?.transcript ?? '', event.isFinal),
  )
  useSpeechRecognitionEvent('error', (event) => failed(event.error))

  // The newer recogniser's events. Subscribed once, so they reach the
  // handlers through a ref that follows each render.
  const handlers = useRef({ started, ended, heard, failed })
  useEffect(() => {
    handlers.current = { started, ended, heard, failed }
  })
  useEffect(() => {
    if (apple === null) {
      return
    }
    const subscriptions = [
      apple.addListener('onStart', () => handlers.current.started()),
      apple.addListener('onEnd', () => handlers.current.ended()),
      apple.addListener('onResult', (event) =>
        handlers.current.heard(event.text, event.isFinal),
      ),
      apple.addListener('onError', (event) =>
        handlers.current.failed(event.error),
      ),
    ]
    return () => {
      for (const subscription of subscriptions) {
        subscription.remove()
      }
    }
  }, [])

  const start = async (current: string) => {
    setError(null)
    if (
      engine.current === 'system' &&
      !ExpoSpeechRecognitionModule.isRecognitionAvailable()
    ) {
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
      stopEngine()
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
    stopEngine()
  }

  /** Stops listening and throws away anything not yet delivered. */
  const discard = () => {
    discarded.current = true
    afterEnd.current = null
    if (listening) {
      abortEngine()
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
