import ExpoModulesCore
import CoreImage
import ImageIO
import UniformTypeIdentifiers
import Vision

private struct InvalidBookImage: Error {}

public class BookScannerModule: Module {
  private let context = CIContext()

  public func definition() -> ModuleDefinition {
    Name("BookScanner")

    View(BookCameraView.self) {
      Events("onReady", "onFailure", "onPhoto")
      Prop("face") { (view: BookCameraView, face: String) in view.face = face }
      Prop("torch") { (view: BookCameraView, torch: Bool) in view.setTorch(torch) }
      Prop("captureRequest") { (view: BookCameraView, request: Int) in
        if request > 0 { view.capture() }
      }
    }

    Function("supportsLiveCamera") { true }

    AsyncFunction("inspect") { (uri: String) -> [Double]? in
      let image = try self.load(uri)
      let request = VNDetectRectanglesRequest()
      request.minimumConfidence = 0.65
      request.minimumAspectRatio = 0.02
      request.minimumSize = 0.025
      request.maximumObservations = 1
      try VNImageRequestHandler(ciImage: image).perform([request])
      guard let rectangle = request.results?.first else { return nil }
      return [rectangle.topLeft, rectangle.topRight, rectangle.bottomRight, rectangle.bottomLeft]
        .flatMap { [Double($0.x), Double(1 - $0.y)] }
    }

    AsyncFunction("rectify") { (uri: String, points: [Double]) -> String in
      let image = try self.load(uri)
      guard points.count == 8, points.allSatisfy({ $0.isFinite && $0 >= 0 && $0 <= 1 }) else { throw InvalidBookImage() }
      let extent = image.extent
      let keys = ["inputTopLeft", "inputTopRight", "inputBottomRight", "inputBottomLeft"]
      var arguments: [String: Any] = [:]
      for index in 0..<4 {
        arguments[keys[index]] = CIVector(x: extent.minX + points[index * 2] * extent.width,
          y: extent.minY + (1 - points[index * 2 + 1]) * extent.height)
      }
      let corrected = image.applyingFilter("CIPerspectiveCorrection", parameters: arguments)
      let longest = max(corrected.extent.width, corrected.extent.height)
      guard longest.isFinite, longest > 1 else { throw InvalidBookImage() }
      let scale = min(1, 2000 / longest)
      let adjusted = corrected.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
        .applyingFilter("CIColorControls", parameters: [kCIInputContrastKey: 1.02, kCIInputSaturationKey: 1.02])
        .applyingFilter("CISharpenLuminance", parameters: [kCIInputSharpnessKey: 0.22])
      guard let rendered = self.context.createCGImage(adjusted, from: adjusted.extent) else { throw InvalidBookImage() }
      let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".jpg")
      guard let writer = CGImageDestinationCreateWithURL(url as CFURL, UTType.jpeg.identifier as CFString, 1, nil) else { throw InvalidBookImage() }
      CGImageDestinationAddImage(writer, rendered, [kCGImageDestinationLossyCompressionQuality: 0.97] as CFDictionary)
      guard CGImageDestinationFinalize(writer) else { throw InvalidBookImage() }
      return url.absoluteString
    }

    AsyncFunction("recognize") { (uri: String) -> [String] in
      let request = VNRecognizeTextRequest()
      request.recognitionLanguages = ["pt-BR", "en-US"]
      request.recognitionLevel = .accurate
      try VNImageRequestHandler(ciImage: self.load(uri)).perform([request])
      return request.results?.compactMap { $0.topCandidates(1).first?.string } ?? []
    }
  }

  private func load(_ uri: String) throws -> CIImage {
    guard let url = URL(string: uri), url.isFileURL,
      let image = CIImage(contentsOf: url, options: [.applyOrientationProperty: true]) else { throw InvalidBookImage() }
    return image
  }
}
