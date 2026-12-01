import AVFoundation
import ExpoModulesCore
import UIKit

public final class RoomStoryModule: Module {
  private let queue = DispatchQueue(label: "nookly.room-story")
  private var encoder: RoomStoryEncoder?

  public func definition() -> ModuleDefinition {
    Name("RoomStory")

    AsyncFunction("begin") { (chrome: URL) in
      guard self.encoder == nil else { throw RoomStoryEncoder.Failure.writer }
      let url = FileManager.default.temporaryDirectory.appendingPathComponent("nookly-story-\(UUID().uuidString).mp4")
      do {
        self.encoder = try RoomStoryEncoder(chromeURL: chrome, outputURL: url)
      } catch {
        try? FileManager.default.removeItem(at: url)
        throw error
      }
    }.runOnQueue(queue)

    AsyncFunction("append") { (room: URL, background: Int) in
      guard let encoder = self.encoder else { throw RoomStoryEncoder.Failure.writer }
      try encoder.append(roomURL: room, background: UInt32(clamping: background))
    }.runOnQueue(queue)

    AsyncFunction("finish") { (promise: Promise) in
      guard let encoder = self.encoder else { promise.reject(RoomStoryEncoder.Failure.writer); return }
      encoder.finish { result in
        self.queue.async {
          self.encoder = nil
          switch result {
          case .success(let url): promise.resolve(url.absoluteString)
          case .failure(let error): encoder.cancel(); promise.reject(error)
          }
        }
      }
    }.runOnQueue(queue)

    AsyncFunction("cancel") {
      self.encoder?.cancel()
      self.encoder = nil
    }.runOnQueue(queue)

    View(RoomStoryPreview.self) {
      Prop("uri") { (view, uri: URL?) in view.setVideo(uri) }
    }
  }
}

final class RoomStoryPreview: ExpoView {
  override class var layerClass: AnyClass { AVPlayerLayer.self }
  private var looper: AVPlayerLooper?
  private var player: AVQueuePlayer?

  func setVideo(_ url: URL?) {
    player?.pause()
    looper = nil
    let playerLayer = layer as! AVPlayerLayer
    guard let url else {
      player = nil
      playerLayer.player = nil
      return
    }
    let queue = AVQueuePlayer()
    queue.isMuted = true
    looper = AVPlayerLooper(player: queue, templateItem: AVPlayerItem(url: url))
    player = queue
    playerLayer.player = queue
    playerLayer.videoGravity = .resizeAspect
    queue.play()
  }

  deinit { player?.pause() }
}
