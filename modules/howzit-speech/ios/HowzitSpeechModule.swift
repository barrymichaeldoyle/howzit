import AVFoundation
import ExpoModulesCore

// Dictation on Apple's SpeechAnalyzer, the on-device model iOS 26 brought
// in. It punctuates and copes with accents far better than the older
// recogniser. Older phones and iOS versions report it unavailable, and the
// app falls back to expo-speech-recognition. Nothing leaves the phone.
public class HowzitSpeechModule: Module {
  enum AudioFailure: Error { case noInput }

  private var engine: AVAudioEngine?
  private var session: AnyObject?
  private var observers: [NSObjectProtocol] = []

  public func definition() -> ModuleDefinition {
    Name("HowzitSpeech")

    Events("onStart", "onResult", "onEnd", "onError", "onVolume")

    Function("isAvailable") { () -> Bool in
      if #available(iOS 26.0, *) {
        return LiveTranscriber.isAvailable
      }
      return false
    }

    AsyncFunction("start") { (language: String) in
      guard #available(iOS 26.0, *) else {
        self.fail("not-available", "Needs iOS 26")
        return
      }
      await self.cancelCurrent()
      let transcriber = LiveTranscriber()
      self.session = transcriber
      do {
        try await transcriber.start(locale: Locale(identifier: language)) { [weak self] text, isFinal in
          self?.sendEvent("onResult", ["text": text, "isFinal": isFinal])
        }
        try self.startAudio(into: transcriber)
        self.sendEvent("onStart")
      } catch LiveTranscriber.Failure.unsupportedLocale {
        await self.tearDown(transcriber, cancel: true)
        self.fail("language-not-supported", "No model for \(language)")
      } catch {
        await self.tearDown(transcriber, cancel: true)
        self.fail("failed", error.localizedDescription)
      }
    }

    // Stops listening and waits for the last words before ending.
    AsyncFunction("stop") {
      guard #available(iOS 26.0, *), let transcriber = self.session as? LiveTranscriber else {
        return
      }
      await self.tearDown(transcriber, cancel: false)
    }

    // Stops at once and drops anything not yet heard.
    AsyncFunction("abort") {
      await self.cancelCurrent()
    }
  }

  private func fail(_ code: String, _ message: String) {
    sendEvent("onError", ["error": code, "message": message])
  }

  private func cancelCurrent() async {
    guard #available(iOS 26.0, *), let transcriber = session as? LiveTranscriber else {
      return
    }
    await tearDown(transcriber, cancel: true)
  }

  @available(iOS 26.0, *)
  private func startAudio(into transcriber: LiveTranscriber) throws {
    let audio = AVAudioSession.sharedInstance()
    try audio.setCategory(.record, mode: .measurement, options: .duckOthers)
    try audio.setActive(true, options: .notifyOthersOnDeactivation)
    // A new engine for each session. An engine keeps the microphone format
    // from its first use, and the format changes when headphones connect or
    // a call ends. A tap in the old format raises an NSException, which
    // killed the app after it had sat in the background.
    let engine = AVAudioEngine()
    let input = engine.inputNode
    let format = input.outputFormat(forBus: 0)
    // No usable microphone, as during a phone call. A tap would raise.
    guard format.sampleRate > 0, format.channelCount > 0 else {
      throw AudioFailure.noInput
    }
    // Swift cannot catch an NSException, so this turns one into an error
    // and the app falls back to the older recogniser.
    try EXUtilities.catchException {
      input.installTap(onBus: 0, bufferSize: 4096, format: format) { [weak self] buffer, _ in
        transcriber.append(buffer)
        self?.sendEvent("onVolume", ["value": Self.level(of: buffer)])
      }
    }
    engine.prepare()
    try engine.start()
    self.engine = engine
    watch(engine, for: transcriber)
  }

  /// Follows what happens to the microphone while listening. Without this
  /// the engine stops without a word and the waveform goes flat.
  @available(iOS 26.0, *)
  private func watch(_ engine: AVAudioEngine, for transcriber: LiveTranscriber) {
    let center = NotificationCenter.default
    observers = [
      // Headphones connecting or disconnecting. The engine has stopped
      // itself by the time this arrives.
      center.addObserver(
        forName: .AVAudioEngineConfigurationChange, object: engine, queue: nil
      ) { [weak self] _ in
        // The engine must not be released on the queue that calls this, or
        // it can deadlock (see AVAudioEngine.h), so the work moves to a task.
        Task { await self?.resumeAudio(for: transcriber) }
      },
      // A phone call or Siri takes the microphone. Dictation ends and the
      // words heard so far stay.
      center.addObserver(
        forName: AVAudioSession.interruptionNotification,
        object: AVAudioSession.sharedInstance(), queue: nil
      ) { [weak self] note in
        guard let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
          AVAudioSession.InterruptionType(rawValue: raw) == .began
        else { return }
        Task { await self?.tearDown(transcriber, cancel: false) }
      },
    ]
  }

  /// Carries on listening through the new microphone, into the same
  /// transcriber, so nothing said so far is lost. If the new microphone
  /// will not start, dictation ends with the words it has.
  @available(iOS 26.0, *)
  private func resumeAudio(for transcriber: LiveTranscriber) async {
    guard session === transcriber else { return }
    dropEngine()
    do {
      try startAudio(into: transcriber)
    } catch {
      await tearDown(transcriber, cancel: false)
    }
  }

  private func dropEngine() {
    for observer in observers {
      NotificationCenter.default.removeObserver(observer)
    }
    observers = []
    guard let engine else { return }
    self.engine = nil
    engine.stop()
    engine.inputNode.removeTap(onBus: 0)
  }

  @available(iOS 26.0, *)
  private func tearDown(_ transcriber: LiveTranscriber, cancel: Bool) async {
    guard session === transcriber else { return }
    session = nil
    dropEngine()
    if cancel {
      await transcriber.cancel()
    } else {
      await transcriber.finish()
    }
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    sendEvent("onEnd")
  }

  /// Loudness on the scale expo-speech-recognition reports, -2 to 10,
  /// so the waveform reads the same whichever recogniser is listening.
  private static func level(of buffer: AVAudioPCMBuffer) -> Double {
    guard let samples = buffer.floatChannelData?[0], buffer.frameLength > 0 else { return -2 }
    var sum: Float = 0
    for index in 0..<Int(buffer.frameLength) {
      sum += samples[index] * samples[index]
    }
    let rms = sqrt(sum / Float(buffer.frameLength))
    let decibels = 20 * log10(max(rms, 0.000_001))
    return min(max(Double(decibels + 60) / 5 - 2, -2), 10)
  }
}
