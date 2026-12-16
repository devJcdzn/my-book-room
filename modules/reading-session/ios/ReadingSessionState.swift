import Foundation
import Darwin

enum ReadingSessionState {
  static var group: String { Bundle.main.object(forInfoDictionaryKey: "ReadingSessionAppGroup") as? String ?? "group.com.devjc.bookroom.reading" }
  static func directory() throws -> URL {
    guard let directory = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) else {
      throw NSError(domain: "ReadingSession", code: 1, userInfo: [NSLocalizedDescriptionKey: "Reading session App Group is unavailable"])
    }
    return directory
  }
  static func transaction<T>(readOnly: Bool = false, _ operation: (inout [String: Any]) throws -> T) throws -> T {
    let directory = try directory()
    let fd = open(directory.appendingPathComponent("reading-session.lock").path, O_CREAT | O_RDWR, 0o600)
    guard fd >= 0 else { throw NSError(domain: NSPOSIXErrorDomain, code: Int(errno)) }
    defer { flock(fd, LOCK_UN); close(fd) }
    guard flock(fd, readOnly ? LOCK_SH : LOCK_EX) == 0 else { throw NSError(domain: NSPOSIXErrorDomain, code: Int(errno)) }
    let url = directory.appendingPathComponent("reading-session.json")
    var ledger: [String: Any] = [:]
    if FileManager.default.fileExists(atPath: url.path) {
      guard let decoded = try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any] else {
        throw NSError(domain: "ReadingSession", code: 2, userInfo: [NSLocalizedDescriptionKey: "Invalid reading session storage"])
      }
      ledger = decoded
    }
    let result = try operation(&ledger)
    if !readOnly {
      try JSONSerialization.data(withJSONObject: ledger).write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
    return result
  }
  static func json(_ value: [String: Any]) throws -> String {
    String(decoding: try JSONSerialization.data(withJSONObject: value), as: UTF8.self)
  }
  static func decode(_ value: String) throws -> [String: Any]? {
    let object = try JSONSerialization.jsonObject(with: Data(value.utf8), options: .fragmentsAllowed)
    return object as? [String: Any]
  }
  static func entry(_ scope: String, in ledger: [String: Any]) -> [String: Any] {
    let entries = ledger["entries"] as? [String: [String: Any]] ?? [:]
    return entries[scope] ?? ["scope": scope, "revision": 0, "timer": NSNull(), "pendingReview": false]
  }
  static func put(_ entry: [String: Any], scope: String, in ledger: inout [String: Any]) {
    var entries = ledger["entries"] as? [String: [String: Any]] ?? [:]
    entries[scope] = entry
    ledger["entries"] = entries
  }
  static func activate(_ scope: String, legacy: [String: Any]?) throws -> [String: Any] {
    try transaction { ledger in
      if let previous = ledger["activeScope"] as? String, previous != scope {
        var old = entry(previous, in: ledger)
        if var timer = old["timer"] as? [String: Any], timer["phase"] as? String == "running" {
          timer["elapsedMs"] = elapsed(timer, now: Date().timeIntervalSince1970 * 1000)
          timer["phase"] = "paused"
          timer.removeValue(forKey: "segmentStartedAt")
          old["timer"] = timer
          old["revision"] = (old["revision"] as? Int ?? 0) + 1
          put(old, scope: previous, in: &ledger)
        }
      }
      var state = entry(scope, in: ledger)
      if (state["revision"] as? Int ?? 0) == 0 {
        state["revision"] = 1
        state["timer"] = legacy ?? NSNull()
      }
      ledger["activeScope"] = scope
      put(state, scope: scope, in: &ledger)
      return state
    }
  }
  static func isActive(_ scope: String) throws -> Bool { try transaction(readOnly: true) { $0["activeScope"] as? String == scope } }
  static func read(_ scope: String) throws -> [String: Any] { try transaction(readOnly: true) { entry(scope, in: $0) } }
  static func elapsed(_ timer: [String: Any], now: Double) -> Double {
    let elapsed = timer["elapsedMs"] as? Double ?? 0
    guard timer["phase"] as? String == "running", let date = timer["segmentStartedAt"] as? String else { return elapsed }
    return elapsed + max(0, now - milliseconds(date))
  }
  static func milliseconds(_ text: String) -> Double {
    let formatter = ISO8601DateFormatter()
    formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return (formatter.date(from: text) ?? ISO8601DateFormatter().date(from: text) ?? Date()).timeIntervalSince1970 * 1000
  }
  static func date(_ milliseconds: Double) -> String {
    let formatter = ISO8601DateFormatter()
    formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return formatter.string(from: Date(timeIntervalSince1970: milliseconds / 1000))
  }
  static func command(_ scope: String, revision: Int, id: String, action: String, payload: [String: Any]? = nil, external: Bool = false, now: Double = Date().timeIntervalSince1970 * 1000) throws -> [String: Any] {
    try transaction { ledger in
      var state = entry(scope, in: ledger)
      guard ledger["activeScope"] as? String == scope, state["revision"] as? Int == revision else { return state }
      var timer = state["timer"] as? [String: Any]
      if action == "start" {
        guard timer == nil, let payload, payload["id"] as? String == id, payload["phase"] as? String == "running" else { return state }
        timer = payload
        state.removeValue(forKey: "presentationStarted")
        state.removeValue(forKey: "coverPath")
      } else {
        guard var current = timer, current["id"] as? String == id else { return state }
        let phase = current["phase"] as? String
        switch action {
        case "pause":
          guard phase == "running" else { return state }
          current["elapsedMs"] = elapsed(current, now: now)
          current["phase"] = "paused"
          current.removeValue(forKey: "segmentStartedAt")
        case "resume":
          guard phase == "paused" else { return state }
          current["phase"] = "running"
          current["segmentStartedAt"] = date(now)
        case "review":
          guard phase == "running" || phase == "paused" else { return state }
          current["elapsedMs"] = elapsed(current, now: now)
          current["phase"] = "review"
          current["endedAt"] = date(now)
          current.removeValue(forKey: "segmentStartedAt")
        case "return":
          guard !external, phase == "review" else { return state }
          current["phase"] = "paused"
          current.removeValue(forKey: "endedAt")
          state.removeValue(forKey: "presentationStarted")
        case "clear": break
        default: return state
        }
        timer = action == "clear" ? nil : current
      }
      state["timer"] = timer ?? NSNull()
      state["revision"] = revision + 1
      state["pendingReview"] = external && action == "review"
      put(state, scope: scope, in: &ledger)
      return state
    }
  }
  static func acknowledge(_ scope: String, id: String) throws {
    try transaction { ledger in
      var state = entry(scope, in: ledger)
      guard (state["timer"] as? [String: Any])?["id"] as? String == id else { return }
      state["pendingReview"] = false
      put(state, scope: scope, in: &ledger)
    }
  }
  static func setPresentationStarted(_ scope: String, id: String) throws {
    try transaction { ledger in
      var state = entry(scope, in: ledger)
      guard (state["timer"] as? [String: Any])?["id"] as? String == id else { return }
      state["presentationStarted"] = true
      put(state, scope: scope, in: &ledger)
    }
  }
  static func setCover(_ scope: String, id: String, path: String) throws {
    try transaction { ledger in
      var state = entry(scope, in: ledger)
      guard (state["timer"] as? [String: Any])?["id"] as? String == id else { return }
      state["coverPath"] = path
      put(state, scope: scope, in: &ledger)
    }
  }
}
