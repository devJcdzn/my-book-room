import Foundation
import WidgetKit
import UIKit

// The app writes snapshots; the extension only reads local files.
enum HomeWidgetState {
  static let lock = NSLock()
  static func directory() throws -> URL {
    guard let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: ReadingSessionState.group) else {
      throw NSError(domain: "HomeWidgets", code: 1)
    }
    let directory = root.appendingPathComponent("home-widgets", isDirectory: true)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    return directory
  }
  static func read() -> [String: Any] {
    guard let url = try? directory().appendingPathComponent("state.json"),
      let data = try? Data(contentsOf: url), let state = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return [:] }
    return state
  }
  static func write(_ value: [String: Any]) throws {
    try JSONSerialization.data(withJSONObject: value).write(to: directory().appendingPathComponent("state.json"), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
  }
  static func activate(_ scope: String) throws {
    lock.lock(); defer { lock.unlock() }
    guard read()["scope"] as? String != scope else { return }
    let directory = try directory()
    for file in try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil) { try? FileManager.default.removeItem(at: file) }
    try write(["scope": scope])
    WidgetCenter.shared.reloadAllTimelines()
  }
  static func update(_ scope: String, payload: String) throws {
    lock.lock(); defer { lock.unlock() }
    var state = read()
    guard state["scope"] as? String == scope,
      let data = payload.data(using: .utf8), let snapshot = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { return }
    let previous = (state["data"] as? [String: Any])?["book"] as? [String: Any]
    let next = snapshot["book"] as? [String: Any]
    if previous?["id"] as? String != next?["id"] as? String { try? FileManager.default.removeItem(at: directory().appendingPathComponent("cover.png")) }
    state["data"] = snapshot
    try write(state)
    WidgetCenter.shared.reloadAllTimelines()
  }
  static func image(_ scope: String, key: String, uri: String, identity: String) throws {
    guard ["cover", "room", "library-small", "library-medium", "library-large", "library-tall", "library-wide"].contains(key),
      let url = uri.hasPrefix("/") ? URL(fileURLWithPath: uri) : URL(string: uri), url.isFileURL, let source = UIImage(contentsOfFile: url.path),
      source.size.width > 0, source.size.height > 0 else { return }
    let ratio = min(1, 1024 / max(source.size.width, source.size.height))
    let format = UIGraphicsImageRendererFormat(); format.scale = 1
    let size = CGSize(width: source.size.width * ratio, height: source.size.height * ratio)
    guard let png = UIGraphicsImageRenderer(size: size, format: format).image(actions: { _ in source.draw(in: CGRect(origin: .zero, size: size)) }).pngData() else { return }
    lock.lock(); defer { lock.unlock() }
    let state = read()
    guard state["scope"] as? String == scope else { return }
    let data = state["data"] as? [String: Any] ?? [:]
    let expected = key == "cover" ? (data["book"] as? [String: Any])?["id"] as? String
      : data[key == "room" ? "roomKey" : "libraryKey"] as? String
    guard expected == identity else { return }
    try png.write(to: directory().appendingPathComponent("\(key).png"), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    WidgetCenter.shared.reloadAllTimelines()
  }
}
