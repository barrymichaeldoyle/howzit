import AVFoundation
import Speech

/// Live speech to text on Apple's SpeechAnalyzer. Audio buffers go in,
/// and each phrase comes out twice or more: as it is heard, then once
/// settled.
@available(iOS 26.0, *)
final class LiveTranscriber {
  enum Failure: Error { case unsupportedLocale, notAvailable }

  private var analyzer: SpeechAnalyzer?
  private var input: AsyncStream<AnalyzerInput>.Continuation?
  private var results: Task<Void, Error>?
  private var converter: AVAudioConverter?
  private(set) var format: AVAudioFormat?

  static var isAvailable: Bool { SpeechTranscriber.isAvailable }

  /// Gets the model ready for a locale, downloading it if needed.
  func prepare(locale: Locale) async throws -> SpeechTranscriber {
    guard SpeechTranscriber.isAvailable else { throw Failure.notAvailable }
    guard let supported = await SpeechTranscriber.supportedLocale(equivalentTo: locale) else {
      throw Failure.unsupportedLocale
    }
    let transcriber = SpeechTranscriber(
      locale: supported, transcriptionOptions: [], reportingOptions: [.volatileResults],
      attributeOptions: [])
    if let request = try await AssetInventory.assetInstallationRequest(supporting: [transcriber]) {
      try await request.downloadAndInstall()
    }
    return transcriber
  }

  func start(
    locale: Locale, onText: @escaping @Sendable (String, Bool) -> Void
  ) async throws {
    let transcriber = try await prepare(locale: locale)
    let analyzer = SpeechAnalyzer(modules: [transcriber])
    format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber])
    let (stream, continuation) = AsyncStream<AnalyzerInput>.makeStream()
    input = continuation
    self.analyzer = analyzer
    results = Task {
      for try await result in transcriber.results {
        // Each phrase after the first starts with a space. The caller
        // joins phrases itself.
        let text = String(result.text.characters).trimmingCharacters(in: .whitespaces)
        onText(text, result.isFinal)
      }
    }
    try await analyzer.start(inputSequence: stream)
  }

  /// Hands over a buffer from the microphone, converted to what the model
  /// wants.
  func append(_ buffer: AVAudioPCMBuffer) {
    guard let format, let input else { return }
    if buffer.format == format {
      input.yield(AnalyzerInput(buffer: buffer))
      return
    }
    if converter == nil || converter?.inputFormat != buffer.format {
      converter = AVAudioConverter(from: buffer.format, to: format)
      converter?.primeMethod = .none
    }
    guard let converter else { return }
    let ratio = format.sampleRate / buffer.format.sampleRate
    let capacity = AVAudioFrameCount((Double(buffer.frameLength) * ratio).rounded(.up)) + 1
    guard let out = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: capacity) else { return }
    var used = false
    var error: NSError?
    converter.convert(to: out, error: &error) { _, status in
      if used {
        status.pointee = .noDataNow
        return nil
      }
      used = true
      status.pointee = .haveData
      return buffer
    }
    if error == nil, out.frameLength > 0 {
      input.yield(AnalyzerInput(buffer: out))
    }
  }

  /// Stops taking audio and waits for the last words.
  func finish() async {
    input?.finish()
    input = nil
    try? await analyzer?.finalizeAndFinishThroughEndOfInput()
    _ = try? await results?.value
    reset()
  }

  /// Stops at once and drops anything not yet delivered.
  func cancel() async {
    input?.finish()
    input = nil
    results?.cancel()
    await analyzer?.cancelAndFinishNow()
    reset()
  }

  private func reset() {
    analyzer = nil
    results = nil
    converter = nil
  }
}
