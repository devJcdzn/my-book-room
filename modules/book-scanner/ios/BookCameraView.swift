import AVFoundation
import ExpoModulesCore
import UIKit
import Vision

final class BookCameraView: ExpoView, AVCaptureVideoDataOutputSampleBufferDelegate, AVCapturePhotoCaptureDelegate {
  let onReady = EventDispatcher()
  let onFailure = EventDispatcher()
  let onPhoto = EventDispatcher()
  var face = "cover"
  private let session = AVCaptureSession()
  private let queue = DispatchQueue(label: "nookly.book-camera")
  private let photos = AVCapturePhotoOutput()
  private lazy var preview = AVCaptureVideoPreviewLayer(session: session)
  private let outline = CAShapeLayer()
  private var device: AVCaptureDevice?
  private var lastFrame = 0.0
  private var previousCorners: [Double] = []
  private var visibleCorners: [Double] = []
  private var capturedCorners: [Double] = []

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    preview.videoGravity = .resizeAspectFill
    layer.addSublayer(preview)
    outline.fillColor = UIColor(red: 0.7, green: 0.83, blue: 0.58, alpha: 0.16).cgColor
    outline.strokeColor = UIColor(red: 0.82, green: 0.93, blue: 0.72, alpha: 1).cgColor
    outline.lineWidth = 2.5
    outline.lineDashPattern = [7, 5]
    outline.lineJoin = .round
    outline.opacity = 0
    layer.addSublayer(outline)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    preview.frame = bounds
    outline.frame = bounds
    preview.connection?.videoOrientation = .portrait
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    let visible = window != nil
    queue.async {
      if visible {
        if self.device == nil && !self.configure() {
          DispatchQueue.main.async { self.onFailure() }
          return
        }
        self.session.startRunning()
        DispatchQueue.main.async {
          self.preview.connection?.videoOrientation = .portrait
          self.onReady()
        }
      } else {
        self.session.stopRunning()
      }
    }
  }

  private func configure() -> Bool {
    let frames = AVCaptureVideoDataOutput()
    frames.alwaysDiscardsLateVideoFrames = true
    frames.setSampleBufferDelegate(self, queue: queue)
    guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back),
      let input = try? AVCaptureDeviceInput(device: device) else { return false }
    session.beginConfiguration()
    defer { session.commitConfiguration() }
    session.sessionPreset = .photo
    guard session.canAddInput(input), session.canAddOutput(photos) else { return false }
    session.addInput(input)
    session.addOutput(photos)
    photos.maxPhotoQualityPrioritization = .quality
    guard session.canAddOutput(frames) else { return false }
    session.addOutput(frames)
    frames.connection(with: .video)?.videoOrientation = .portrait
    photos.connection(with: .video)?.videoOrientation = .portrait
    self.device = device
    return true
  }

  func setTorch(_ enabled: Bool) {
    queue.async {
      guard let device = self.device, device.hasTorch, (try? device.lockForConfiguration()) != nil else { return }
      device.torchMode = enabled ? .on : .off
      device.unlockForConfiguration()
    }
  }

  func capture() {
    capturedCorners = visibleCorners
    queue.async {
      guard self.session.isRunning else {
        DispatchQueue.main.async { self.onFailure() }
        return
      }
      let settings = AVCapturePhotoSettings()
      settings.photoQualityPrioritization = .quality
      self.photos.capturePhoto(with: settings, delegate: self)
    }
  }

  func photoOutput(_ output: AVCapturePhotoOutput, didFinishProcessingPhoto photo: AVCapturePhoto, error: Error?) {
    let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".jpg")
    guard error == nil, let data = photo.fileDataRepresentation(), (try? data.write(to: url)) != nil else {
      DispatchQueue.main.async { self.onFailure() }
      return
    }
    DispatchQueue.main.async { self.onPhoto(["uri": url.absoluteString, "corners": self.capturedCorners]) }
  }

  func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
    let now = CACurrentMediaTime()
    guard now - lastFrame >= 0.18, let buffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
    lastFrame = now
    let width = CGFloat(CVPixelBufferGetWidth(buffer))
    let height = CGFloat(CVPixelBufferGetHeight(buffer))
    let request = VNDetectRectanglesRequest()
    request.minimumConfidence = 0.6
    request.minimumAspectRatio = 0.02
    request.minimumSize = 0.025
    request.maximumObservations = 8
    try? VNImageRequestHandler(cvPixelBuffer: buffer, orientation: .up).perform([request])
    let candidates = (request.results ?? []).filter {
      let box = $0.boundingBox
      return box.height >= 0.22 && abs(box.midX - 0.5) < 0.18 && abs(box.midY - 0.5) < 0.25
    }
    DispatchQueue.main.async {
      let range: ClosedRange<CGFloat> = (self.face == "cover" || self.face == "back") ? 0.35...1.4 : self.face == "spine" ? 0.025...0.32 : 0.025...0.48
      let best = candidates.filter {
        range.contains($0.boundingBox.width * width / ($0.boundingBox.height * height))
      }.max {
        let a = $0.boundingBox
        let b = $1.boundingBox
        return a.width * a.height < b.width * b.height
      }
      guard let best, self.window != nil else { self.updateOutline(nil); self.previousCorners = []; self.visibleCorners = []; return }
      let scale = max(self.bounds.width / width, self.bounds.height / height)
      let path = UIBezierPath()
      for (index, point) in [best.topLeft, best.topRight, best.bottomRight, best.bottomLeft].enumerated() {
        let display = CGPoint(x: self.bounds.midX + (point.x - 0.5) * width * scale,
                              y: self.bounds.midY + (0.5 - point.y) * height * scale)
        if index == 0 { path.move(to: display) } else { path.addLine(to: display) }
      }
      let corners = [best.topLeft, best.topRight, best.bottomRight, best.bottomLeft]
        .flatMap { [Double($0.x), Double(1 - $0.y)] }
      let stable = self.previousCorners.count == corners.count &&
        zip(self.previousCorners, corners).allSatisfy { abs($0.0 - $0.1) < 0.025 }
      self.previousCorners = corners
      self.visibleCorners = stable ? corners : []
      guard stable else { self.updateOutline(nil); return }
      path.close()
      self.updateOutline(path.cgPath)
    }
  }

  private func updateOutline(_ path: CGPath?) {
    let previousPath = outline.presentation()?.path ?? outline.path
    let previousOpacity = outline.presentation()?.opacity ?? outline.opacity
    let duration = UIAccessibility.isReduceMotionEnabled ? 0 : 0.15
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    if let path { outline.path = path }
    outline.opacity = path == nil ? 0 : 1
    CATransaction.commit()
    guard duration > 0 else { return }
    if let previousPath, let path {
      let animation = CABasicAnimation(keyPath: "path")
      animation.fromValue = previousPath
      animation.toValue = path
      animation.duration = duration
      outline.add(animation, forKey: "corners")
    }
    if previousOpacity != outline.opacity {
      let animation = CABasicAnimation(keyPath: "opacity")
      animation.fromValue = previousOpacity
      animation.toValue = outline.opacity
      animation.duration = duration
      outline.add(animation, forKey: "visibility")
    }
  }

}
