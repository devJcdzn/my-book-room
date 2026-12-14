import AVFoundation
import CoreGraphics
import ImageIO

final class RoomStoryEncoder {
  static let width = 1080
  static let height = 1920
  static let fps: Int32 = 24
  static let frameCount = 96

  enum Failure: LocalizedError {
    case image, writer, frame, timeout
    var errorDescription: String? { "Não foi possível codificar o vídeo da sala." }
  }

  let url: URL
  private let writer: AVAssetWriter
  private let input: AVAssetWriterInput
  private let adaptor: AVAssetWriterInputPixelBufferAdaptor
  private let chrome: CGImage
  private var frameIndex = 0

  init(chromeURL: URL, outputURL: URL) throws {
    chrome = try Self.image(chromeURL)
    url = outputURL
    writer = try AVAssetWriter(outputURL: outputURL, fileType: .mp4)
    input = AVAssetWriterInput(mediaType: .video, outputSettings: [
      AVVideoCodecKey: AVVideoCodecType.h264,
      AVVideoWidthKey: Self.width,
      AVVideoHeightKey: Self.height,
      AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: 6_000_000,
        AVVideoExpectedSourceFrameRateKey: Self.fps
      ]
    ])
    adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
      kCVPixelBufferWidthKey as String: Self.width,
      kCVPixelBufferHeightKey as String: Self.height,
      kCVPixelBufferCGImageCompatibilityKey as String: true,
      kCVPixelBufferCGBitmapContextCompatibilityKey as String: true
    ])
    guard writer.canAdd(input) else { throw Failure.writer }
    writer.add(input)
    guard writer.startWriting() else { throw writer.error ?? Failure.writer }
    writer.startSession(atSourceTime: .zero)
  }

  private static func image(_ url: URL) throws -> CGImage {
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
          let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { throw Failure.image }
    return image
  }

  func append(roomURL: URL, background: UInt32) throws {
    guard frameIndex < Self.frameCount else { throw Failure.frame }
    let deadline = ProcessInfo.processInfo.systemUptime + 3
    while !input.isReadyForMoreMediaData {
      guard writer.status == .writing else { throw writer.error ?? Failure.writer }
      guard ProcessInfo.processInfo.systemUptime < deadline else { throw Failure.timeout }
      Thread.sleep(forTimeInterval: 0.005)
    }

    try autoreleasepool {
      let room = try Self.image(roomURL)
      var buffer: CVPixelBuffer?
      guard let pool = adaptor.pixelBufferPool,
            CVPixelBufferPoolCreatePixelBuffer(nil, pool, &buffer) == kCVReturnSuccess,
            let buffer else { throw Failure.frame }
      CVPixelBufferLockBaseAddress(buffer, [])
      do {
        defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
        let colorSpace = CGColorSpace(name: CGColorSpace.sRGB)!
        guard let context = CGContext(data: CVPixelBufferGetBaseAddress(buffer),
          width: Self.width, height: Self.height, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer),
          space: colorSpace, bitmapInfo: CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.premultipliedFirst.rawValue)
          else { throw Failure.frame }
        let bounds = CGRect(x: 0, y: 0, width: Self.width, height: Self.height)
        context.setFillColor(red: CGFloat((background >> 16) & 255) / 255,
          green: CGFloat((background >> 8) & 255) / 255, blue: CGFloat(background & 255) / 255, alpha: 1)
        context.fill(bounds)
        context.interpolationQuality = .high
        let square = CGRect(x: 0, y: (Self.height - Self.width) / 2, width: Self.width, height: Self.width)
        context.draw(room, in: room.height > room.width ? bounds : square)
        context.draw(chrome, in: bounds)
      }
      guard adaptor.append(buffer, withPresentationTime: CMTime(value: Int64(frameIndex), timescale: Self.fps))
        else { throw writer.error ?? Failure.frame }
    }
    frameIndex += 1
  }

  func finish(_ completion: @escaping (Result<URL, Error>) -> Void) {
    guard frameIndex == Self.frameCount else { completion(.failure(Failure.frame)); return }
    writer.endSession(atSourceTime: CMTime(value: Int64(Self.frameCount), timescale: Self.fps))
    input.markAsFinished()
    writer.finishWriting { [self] in
      completion(writer.status == .completed ? .success(url) : .failure(writer.error ?? Failure.writer))
    }
  }

  func cancel() {
    if writer.status == .writing { writer.cancelWriting() }
    try? FileManager.default.removeItem(at: url)
  }
}
