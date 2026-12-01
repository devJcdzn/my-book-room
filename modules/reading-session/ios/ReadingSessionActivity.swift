import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

@available(iOS 16.2, *)
struct ReadingSessionAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var revision: Int
    var title: String
    var phase: String
    var elapsedMs: Double
    var segmentStartedAt: Double?
    var coverPath: String?
  }
  var scope: String
  var sessionId: String
}

@available(iOS 16.2, *)
@MainActor
enum ReadingSessionPresentation {
  private static var pendingRefresh: Task<Void, Never>?

  static func refresh(_ scope: String, allowStart: Bool) async {
    let previous = pendingRefresh
    let task = Task {
      await previous?.value
      await refreshPresentation(scope, allowStart: allowStart)
    }
    pendingRefresh = task
    await task.value
  }

  private static func refreshPresentation(_ scope: String, allowStart: Bool) async {
    guard (try? ReadingSessionState.isActive(scope)) == true, let state = try? ReadingSessionState.read(scope) else { return }
    let timer = state["timer"] as? [String: Any]
    let activities = Activity<ReadingSessionAttributes>.activities
    // A local account switch must never leave another account's controls actionable.
    for activity in activities where activity.attributes.scope != scope || activity.attributes.sessionId != timer?["id"] as? String || timer?["phase"] as? String == "review" {
      await activity.end(nil, dismissalPolicy: .immediate)
    }
    guard let timer, let id = timer["id"] as? String, let title = timer["bookTitle"] as? String,
      let phase = timer["phase"] as? String, phase != "review" else { return }
    let content = ActivityContent(state: ReadingSessionAttributes.ContentState(
      revision: state["revision"] as? Int ?? 0, title: title, phase: phase,
      elapsedMs: timer["elapsedMs"] as? Double ?? 0,
      segmentStartedAt: (timer["segmentStartedAt"] as? String).map(ReadingSessionState.milliseconds),
      coverPath: state["coverPath"] as? String), staleDate: nil)
    if let activity = activities.first(where: { $0.attributes.scope == scope && $0.attributes.sessionId == id }) {
      // Recover controls duplicated by earlier overlapping refreshes.
      for duplicate in activities where duplicate.attributes.scope == scope && duplicate.attributes.sessionId == id && duplicate.id != activity.id {
        await duplicate.end(nil, dismissalPolicy: .immediate)
      }
      await activity.update(content)
    } else if allowStart, state["presentationStarted"] as? Bool != true, ActivityAuthorizationInfo().areActivitiesEnabled {
      do {
        _ = try Activity.request(attributes: ReadingSessionAttributes(scope: scope, sessionId: id), content: content)
        try ReadingSessionState.setPresentationStarted(scope, id: id)
      } catch { /* The session keeps counting if the system refuses its presentation. */ }
    }
  }
}

@available(iOS 17.0, *)
struct ReadingPauseIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "Pausar leitura"
  static var isDiscoverable = false
  @Parameter(title: "Conta") var scope: String
  @Parameter(title: "Sessão") var sessionId: String
  @Parameter(title: "Revisão") var revision: Int
  @Parameter(title: "Continuar") var resume: Bool
  init() {}
  init(scope: String, sessionId: String, revision: Int, resume: Bool) {
    self.scope = scope; self.sessionId = sessionId; self.revision = revision; self.resume = resume
  }
  func perform() async throws -> some IntentResult {
    _ = try ReadingSessionState.command(scope, revision: revision, id: sessionId, action: resume ? "resume" : "pause", external: true)
    await ReadingSessionPresentation.refresh(scope, allowStart: false)
    NotificationCenter.default.post(name: .readingSessionChanged, object: nil)
    return .result()
  }
}

@available(iOS 17.0, *)
struct ReadingFinishIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "Encerrar leitura"
  static var isDiscoverable = false
  static var openAppWhenRun = true
  @Parameter(title: "Conta") var scope: String
  @Parameter(title: "Sessão") var sessionId: String
  @Parameter(title: "Revisão") var revision: Int
  init() {}
  init(scope: String, sessionId: String, revision: Int) {
    self.scope = scope; self.sessionId = sessionId; self.revision = revision
  }
  func perform() async throws -> some IntentResult {
    _ = try ReadingSessionState.command(scope, revision: revision, id: sessionId, action: "review", external: true)
    await ReadingSessionPresentation.refresh(scope, allowStart: false)
    NotificationCenter.default.post(name: .readingSessionChanged, object: nil)
    return .result()
  }
}

extension Notification.Name { static let readingSessionChanged = Notification.Name("ReadingSessionChanged") }

@available(iOS 16.2, *)
struct ReadingSessionActivity: Widget {
  private let accent = Color(red: 0.33, green: 0.38, blue: 0.29)
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: ReadingSessionAttributes.self) { context in
      VStack(alignment: .leading, spacing: 12) {
        HStack(spacing: 12) {
          cover(context.state)
          VStack(alignment: .leading, spacing: 4) {
            Text(context.state.title).font(.headline).lineLimit(2)
            Text(context.state.phase == "running" ? "Lendo com Nookly" : "Leitura pausada").font(.caption).foregroundStyle(.secondary)
          }
          Spacer(minLength: 4)
          clock(context.state).font(.title2).monospacedDigit()
        }
        controls(context)
      }
      .padding(16)
      .activityBackgroundTint(Color(.secondarySystemBackground))
      .activitySystemActionForegroundColor(.primary)
      .widgetURL(sessionURL(context.attributes))
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          HStack(spacing: 8) {
            cover(context.state)
            VStack(alignment: .leading, spacing: 3) {
              Text("Nookly").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
              Text(context.state.phase == "running" ? "Em leitura" : "Pausada")
                .font(.caption.weight(.medium)).foregroundStyle(islandAccent)
            }
          }
        }
        DynamicIslandExpandedRegion(.trailing) {
          clock(context.state).font(.system(.title2, design: .rounded, weight: .medium))
            .foregroundStyle(islandAccent).padding(.top, 8)
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(alignment: .leading, spacing: 8) {
            Text(context.state.title).font(.subheadline.weight(.semibold)).lineLimit(2)
            controls(context)
          }
        }
      } compactLeading: {
        ReadingSessionStatus(running: context.state.phase == "running")
          .foregroundStyle(islandAccent)
      } compactTrailing: {
        clock(context.state)
          .font(.system(.caption, design: .rounded, weight: .semibold))
          .foregroundStyle(islandAccent)
          .frame(width: 62, alignment: .trailing)
      } minimal: {
        ReadingSessionStatus(running: context.state.phase == "running")
          .foregroundStyle(islandAccent)
      }
      .widgetURL(sessionURL(context.attributes))
      .keylineTint(islandAccent)
    }
  }
  private let islandAccent = Color(red: 0.74, green: 0.82, blue: 0.66)
  func sessionURL(_ attributes: ReadingSessionAttributes) -> URL? {
    var url = URLComponents(string: "mybookroom://reading-timer")!
    url.queryItems = [URLQueryItem(name: "sessionId", value: attributes.sessionId)]
    return url.url
  }
  @ViewBuilder func cover(_ state: ReadingSessionAttributes.ContentState) -> some View {
    if let path = state.coverPath, let image = UIImage(contentsOfFile: path) {
      Image(uiImage: image).resizable().scaledToFit().frame(width: 34, height: 48).clipShape(RoundedRectangle(cornerRadius: 4))
    } else {
      Image(systemName: "book.closed.fill").foregroundStyle(accent).frame(width: 34, height: 48)
    }
  }
  func clock(_ state: ReadingSessionAttributes.ContentState) -> some View {
    ReadingSessionClock(state: state)
  }
  @ViewBuilder func controls(_ context: ActivityViewContext<ReadingSessionAttributes>) -> some View {
    if #available(iOS 17.0, *) {
      HStack(spacing: 12) {
        Button(intent: ReadingPauseIntent(scope: context.attributes.scope, sessionId: context.attributes.sessionId,
          revision: context.state.revision, resume: context.state.phase == "paused")) {
          Label(context.state.phase == "paused" ? "Continuar" : "Pausar", systemImage: context.state.phase == "paused" ? "play.fill" : "pause.fill")
            .font(.subheadline.weight(.semibold)).frame(maxWidth: .infinity, minHeight: 32)
        }.buttonStyle(.borderedProminent).tint(accent)
          .buttonBorderShape(.capsule)
        Button(intent: ReadingFinishIntent(scope: context.attributes.scope, sessionId: context.attributes.sessionId, revision: context.state.revision)) {
          Label("Encerrar", systemImage: "stop.fill")
            .font(.subheadline.weight(.medium)).frame(maxWidth: .infinity, minHeight: 32)
        }.buttonStyle(.bordered).buttonBorderShape(.capsule)
      }
    } else if let url = sessionURL(context.attributes) {
      Link("Abrir sessão", destination: url)
    }
  }
}

@available(iOS 16.2, *)
private struct ReadingSessionStatus: View {
  let running: Bool
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  var body: some View {
    if #available(iOS 17.0, *), !reduceMotion {
      symbol.contentTransition(.symbolEffect(.replace))
        .animation(.easeInOut(duration: 0.25), value: running)
    } else { symbol }
  }
  private var symbol: some View {
    Image(systemName: running ? "book.pages.fill" : "pause.fill")
      .font(.system(size: 15, weight: .semibold))
      .accessibilityLabel(running ? "Leitura em andamento" : "Leitura pausada")
  }
}

@available(iOS 16.2, *)
private struct ReadingSessionClock: View {
  let state: ReadingSessionAttributes.ContentState
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  var body: some View {
    if #available(iOS 17.0, *), !reduceMotion {
      value.contentTransition(.numericText())
        .animation(.easeInOut(duration: 0.25), value: state.phase)
    } else { value }
  }
  @ViewBuilder private var value: some View {
    Group {
      if state.phase == "running", let start = state.segmentStartedAt {
        Text(Date(timeIntervalSince1970: (start - state.elapsedMs) / 1000), style: .timer)
      } else {
        let seconds = Int(state.elapsedMs / 1000)
        Text(seconds >= 3600
          ? String(format: "%d:%02d:%02d", seconds / 3600, seconds / 60 % 60, seconds % 60)
          : String(format: "%d:%02d", seconds / 60, seconds % 60))
      }
    }
    .monospacedDigit()
    .multilineTextAlignment(.trailing)
    .lineLimit(1)
    .minimumScaleFactor(0.75)
    .accessibilityLabel(state.phase == "running" ? "Tempo de leitura" : "Tempo de leitura pausado")
  }
}

#if READING_SESSION_EXTENSION
@main
struct ReadingSessionWidgetBundle: WidgetBundle {
  var body: some Widget {
    if #available(iOS 16.2, *) { ReadingSessionActivity() }
    NooklyReadingWidget()
    NooklyRoomWidget()
    NooklyLibraryWidget()
  }
}
#endif
