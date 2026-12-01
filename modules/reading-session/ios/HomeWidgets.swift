import SwiftUI
import WidgetKit

struct HomeWidgetEntry: TimelineEntry {
  let date: Date
  let data: [String: Any]
  let images: [String: UIImage]
}
struct HomeWidgetProvider: TimelineProvider {
  let kind: String
  func placeholder(in context: Context) -> HomeWidgetEntry { HomeWidgetEntry(date: Date(), data: [:], images: [:]) }
  func getSnapshot(in context: Context, completion: @escaping (HomeWidgetEntry) -> Void) { completion(load(context.family)) }
  func getTimeline(in context: Context, completion: @escaping (Timeline<HomeWidgetEntry>) -> Void) {
    let entry = load(context.family)
    let midnight = Calendar.current.startOfDay(for: Date().addingTimeInterval(86400))
    completion(Timeline(entries: [entry], policy: .after(midnight)))
  }
  private func load(_ family: WidgetFamily) -> HomeWidgetEntry {
    HomeWidgetState.lock.lock(); defer { HomeWidgetState.lock.unlock() }
    let state = HomeWidgetState.read()
    var images: [String: UIImage] = [:]
    if let directory = try? HomeWidgetState.directory() {
      let size = family == .systemSmall ? "small" : family == .systemMedium ? "medium" : "large"
      let keys = kind == "library" ? ["library-\(size)"] : kind == "room" ? ["room"] : ["cover"]
      for key in keys {
        images[key] = UIImage(contentsOfFile: directory.appendingPathComponent("\(key).png").path)
      }
    }
    return HomeWidgetEntry(date: Date(), data: state["data"] as? [String: Any] ?? [:], images: images)
  }
}

struct HomeWidgetView: View {
  let entry: HomeWidgetEntry
  let kind: String
  @Environment(\.widgetFamily) private var family
  private var size: String { family == .systemSmall ? "small" : family == .systemMedium ? "medium" : "large" }
  private var book: [String: Any]? { entry.data["book"] as? [String: Any] }
  private var background: Color { widgetColor(entry.data[kind == "room" ? "roomBackground" : "background"], fallback: "F6EFE5") }
  private var ink: Color { widgetColor(entry.data["foreground"], fallback: "32251F") }
  private var muted: Color { widgetColor(entry.data["secondary"], fallback: "71645A") }
  private var destination: URL {
    if kind == "library" { return URL(string: "mybookroom://books?source=widget")! }
    if kind == "reading", let id = book?["id"] as? String {
      var components = URLComponents(string: "mybookroom://book-progress")!
      components.queryItems = [URLQueryItem(name: "bookId", value: id), URLQueryItem(name: "source", value: "widget")]
      return components.url!
    }
    return URL(string: kind == "reading" ? "mybookroom://books?source=widget" : "mybookroom:///?source=widget")!
  }
  var body: some View {
    GeometryReader { geometry in
      HomeWidgetCanvas(size: geometry.size) {
      ZStack(alignment: .bottom) {
        background
        if kind == "library" {
          if let image = entry.images["library-\(size)"] {
            HomeWidgetArtwork(image: image, fill: true).frame(width: geometry.size.width, height: geometry.size.height).clipped()
              .accessibilityLabel("Minha biblioteca personalizada. Toque para abrir.")
          } else { empty("Minha biblioteca", icon: "books.vertical", message: "Abra o Nookly para preparar sua estante.") }
        } else if kind == "room" {
          if let image = entry.images["room"] {
            if family == .systemMedium {
              HStack(spacing: 0) {
                HomeWidgetArtwork(image: image).frame(width: geometry.size.width * 0.6)
                roomStats.foregroundStyle(widgetColor(entry.data["roomForeground"], fallback: "32251F")).padding(12)
              }.frame(width: geometry.size.width, height: geometry.size.height)
            } else {
              HomeWidgetArtwork(image: image).padding(.bottom, family == .systemSmall ? 0 : 58)
                .frame(width: geometry.size.width, height: geometry.size.height)
              if family != .systemSmall { roomStats.foregroundStyle(widgetColor(entry.data["roomForeground"], fallback: "32251F")).padding(12).frame(maxWidth: .infinity) }
            }
          } else { empty("Meu quarto", icon: "house", message: "Abra sua sala no Nookly.") }
        } else { reading.padding(14).frame(maxWidth: .infinity, maxHeight: .infinity) }
      }.frame(width: geometry.size.width, height: geometry.size.height).clipped()
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(kind == "reading" ? "\(book?["title"] as? String ?? "Sua próxima leitura"), \(number(book?["page"])) de \(number(book?["totalPages"])) páginas. Toque para abrir."
      : kind == "library" ? "Minha biblioteca personalizada. Toque para abrir." : "Meu quarto personalizado. Toque para abrir.")
    .widgetURL(destination)
    .modifier(HomeWidgetBackground(color: background))
  }
  @ViewBuilder private var reading: some View {
    if let book {
      VStack(alignment: .leading, spacing: 10) {
        HStack(alignment: .center, spacing: 12) {
          if let image = entry.images["cover"] {
            HomeWidgetArtwork(image: image).frame(width: family == .systemSmall ? 38 : family == .systemLarge ? 86 : 56, height: family == .systemSmall ? 56 : family == .systemLarge ? 126 : 82).clipShape(RoundedRectangle(cornerRadius: 5))
          } else { Image(systemName: "book.closed").font(.title2).accessibilityHidden(true) }
          VStack(alignment: .leading, spacing: 5) {
            Text(book["title"] as? String ?? "Sua leitura").font(.system(.headline, design: .serif)).lineLimit(family == .systemSmall ? 3 : 2)
            if family != .systemSmall { Text(book["author"] as? String ?? "").font(.caption).foregroundStyle(muted).lineLimit(1) }
            Text("\(number(book["page"])) de \(number(book["totalPages"])) páginas").font(.caption2).foregroundStyle(muted)
          }
        }
        progress(book["progress"] as? Double ?? 0)
        if family != .systemSmall {
          let currentWeek = (entry.data["weekEnds"] as? Double ?? 0) > Date().timeIntervalSince1970
          Text("\(currentWeek ? number(entry.data["weeklyPages"]) : 0) páginas · \(currentWeek ? number(entry.data["weeklyMinutes"]) : 0) min nesta semana").font(.caption).foregroundStyle(muted)
        }
      }.foregroundStyle(ink).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    } else { empty("Sua próxima leitura", icon: "book", message: "Escolha um livro na biblioteca.") }
  }
  private var roomStats: some View {
    let year = Calendar.current.component(.year, from: Date())
    let currentYear = number(entry.data["year"]) == year
    let completed = currentYear ? number(entry.data["completed"]) : 0
    let target = currentYear ? number(entry.data["annualTarget"]) : 0
    return VStack(spacing: 4) {
      Text("\(completed) \(completed == 1 ? "livro concluído" : "livros concluídos") em \(String(year))").font(.caption)
      if target > 0 { progress(Double(completed) / Double(target)); Text("Meta anual: \(completed) de \(target)").font(.caption2) }
    }
  }
  private func progress(_ value: Double) -> some View {
    GeometryReader { geometry in
      ZStack(alignment: .leading) {
        Capsule().fill(.primary.opacity(0.18))
        Capsule().fill(.primary).frame(width: geometry.size.width * min(1, max(0, value)))
      }
    }.frame(height: 4)
  }
  private func number(_ value: Any?) -> Int { (value as? NSNumber)?.intValue ?? 0 }
  private func empty(_ title: String, icon: String, message: String) -> some View {
    VStack(spacing: 8) { Image(systemName: icon).font(.title); Text(title).font(.headline); Text(message).font(.caption).multilineTextAlignment(.center) }
      .foregroundStyle(ink).padding(16).frame(maxWidth: .infinity, maxHeight: .infinity)
  }
}
private func widgetColor(_ value: Any?, fallback: String) -> Color {
  let hex = (value as? String ?? fallback).replacingOccurrences(of: "#", with: "")
  let rgb = UInt64(hex, radix: 16) ?? UInt64(fallback, radix: 16)!
  return Color(red: Double((rgb >> 16) & 255) / 255, green: Double((rgb >> 8) & 255) / 255, blue: Double(rgb & 255) / 255)
}
private struct HomeWidgetBackground: ViewModifier {
  let color: Color
  @ViewBuilder func body(content: Content) -> some View {
    if #available(iOS 17.0, *) { content.containerBackground(color, for: .widget) }
    else { content.background(color) }
  }
}
private func homeWidgetConfiguration(_ kind: String) -> some WidgetConfiguration {
  let configuration = StaticConfiguration(kind: "nookly.\(kind)", provider: HomeWidgetProvider(kind: kind)) { entry in HomeWidgetView(entry: entry, kind: kind) }
    .configurationDisplayName(kind == "reading" ? "Livro atual" : kind == "library" ? "Minha biblioteca" : "Meu quarto")
    .description("Sua leitura, no seu ritmo. Toque para continuar no Nookly.")
    .supportedFamilies(kind == "library" ? [.systemMedium, .systemLarge] : [.systemSmall, .systemMedium, .systemLarge])
  if #available(iOS 17.0, *) {
    return configuration.contentMarginsDisabled().containerBackgroundRemovable(false)
  } else {
    return configuration
  }
}
struct NooklyReadingWidget: Widget { var body: some WidgetConfiguration { homeWidgetConfiguration("reading") } }
struct NooklyLibraryWidget: Widget { var body: some WidgetConfiguration { homeWidgetConfiguration("library") } }
struct NooklyRoomWidget: Widget { var body: some WidgetConfiguration { homeWidgetConfiguration("room") } }

// WidgetKit may otherwise treat book covers and room captures as monochrome symbols.
private struct HomeWidgetArtwork: View {
  let image: UIImage
  var fill = false
  @ViewBuilder var body: some View {
    if #available(iOS 18.0, *) {
      let artwork = Image(uiImage: image).resizable().renderingMode(.original).widgetAccentedRenderingMode(.fullColor)
      if fill { artwork.scaledToFill() } else { artwork.scaledToFit() }
    } else {
      let artwork = Image(uiImage: image).resizable().renderingMode(.original)
      if fill { artwork.scaledToFill() } else { artwork.scaledToFit() }
    }
  }
}


// A single original-color surface also preserves text and the user's palette in tinted widgets.
private struct HomeWidgetCanvas<Content: View>: View {
  let size: CGSize
  let content: Content
  init(size: CGSize, @ViewBuilder content: () -> Content) { self.size = size; self.content = content() }
  @ViewBuilder var body: some View {
    let renderer = ImageRenderer(content: content.frame(width: size.width, height: size.height))
    let _ = { renderer.scale = 2.0 }()
    if let image = renderer.uiImage {
      HomeWidgetArtwork(image: image, fill: true).frame(width: size.width, height: size.height).clipped()
    } else { content }
  }
}
