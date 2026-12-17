import AVFoundation
import ExpoModulesCore

// Dictation on Apple's SpeechAnalyzer, the on-device model iOS 26 brought
// in. It punctuates and copes with accents far better than the older
// recogniser. Older phones and iOS versions report it unavailable, and the
// app falls back to expo-speech-recognition. Nothing leaves the phone.
public class HowzitSpeechModule: Module {
  private let engine = AVAudioEngine()
  private var session: AnyObject?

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
    let input = engine.inputNode
    let format = input.outputFormat(forBus: 0)
    input.removeTap(onBus: 0)
    input.installTap(onBus: 0, bufferSize: 4096, format: format) { [weak self] buffer, _ in
      transcriber.append(buffer)
      self?.sendEvent("onVolume", ["value": Self.level(of: buffer)])
    }
    engine.prepare()
    try engine.start()
  }

  @available(iOS 26.0, *)
  private func tearDown(_ transcriber: LiveTranscriber, cancel: Bool) async {
    guard session === transcriber else { return }
    session = nil
    if engine.isRunning {
      engine.stop()
    }
    engine.inputNode.removeTap(onBus: 0)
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
