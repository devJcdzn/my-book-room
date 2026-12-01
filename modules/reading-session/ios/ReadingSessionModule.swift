import ExpoModulesCore
import UIKit

public class ReadingSessionModule: Module {
  private var observer: NSObjectProtocol?
  public func definition() -> ModuleDefinition {
    Name("ReadingSession")
    Events("onChange")
    Function("activateWidgets") { (scope: String) throws in try HomeWidgetState.activate(scope) }
    Function("updateWidgets") { (scope: String, payload: String) throws in try HomeWidgetState.update(scope, payload: payload) }
    AsyncFunction("setWidgetImage") { (scope: String, key: String, uri: String, identity: String) throws in try HomeWidgetState.image(scope, key: key, uri: uri, identity: identity) }
    OnCreate {
      self.observer = NotificationCenter.default.addObserver(forName: .readingSessionChanged, object: nil, queue: .main) { [weak self] _ in
        self?.sendEvent("onChange", [:])
      }
    }
    OnDestroy { if let observer = self.observer { NotificationCenter.default.removeObserver(observer) } }
    Function("activate") { (scope: String, legacy: String) throws -> String in
      let state = try ReadingSessionState.activate(scope, legacy: ReadingSessionState.decode(legacy))
      self.refresh(scope)
      return try ReadingSessionState.json(state)
    }
    Function("read") { (scope: String) throws -> String in try ReadingSessionState.json(ReadingSessionState.read(scope)) }
    Function("command") { (scope: String, revision: Int, id: String, action: String, payload: String) throws -> String in
      let state = try ReadingSessionState.command(scope, revision: revision, id: id, action: action, payload: ReadingSessionState.decode(payload))
      self.refresh(scope)
      return try ReadingSessionState.json(state)
    }
    Function("acknowledgeReview") { (scope: String, id: String) throws in try ReadingSessionState.acknowledge(scope, id: id) }
    Function("requestControls") { /* ActivityKit has no notification permission prompt. */ }
    AsyncFunction("setCover") { (scope: String, id: String, uri: String) throws in
      guard let url = URL(string: uri) else { return }
      // Only cached local images are passed here; the extension never downloads assets.
      guard url.isFileURL, let image = UIImage(contentsOfFile: url.path) else { return }
      let data = UIGraphicsImageRenderer(size: CGSize(width: 80, height: 112)).image { _ in
        let scale = min(80 / image.size.width, 112 / image.size.height)
        let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        image.draw(in: CGRect(x: (80 - size.width) / 2, y: (112 - size.height) / 2, width: size.width, height: size.height))
      }.pngData()
      guard let data else { return }
      let safeId = id.replacingOccurrences(of: "[^a-zA-Z0-9_-]", with: "_", options: .regularExpression)
      let path = try ReadingSessionState.directory().appendingPathComponent("cover-\(safeId).png")
      try data.write(to: path, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
      try ReadingSessionState.setCover(scope, id: id, path: path.path)
      self.refresh(scope)
    }
  }
  private func refresh(_ scope: String) {
    if #available(iOS 16.2, *) {
      Task { @MainActor in await ReadingSessionPresentation.refresh(scope, allowStart: UIApplication.shared.applicationState == .active) }
    }
  }
}
