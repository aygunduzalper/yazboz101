import UIKit
import AVFoundation

/// Fotoğrafla sayma için kamera ekranı (Android'deki CameraActivity'nin aynısı): hep arka kamera, onay ekranı yok,
/// yalnızca çerçevenin içi sayfaya gider.
final class CameraViewController: UIViewController, AVCapturePhotoCaptureDelegate {
    enum Result { case photo(UIImage), gallery, cancelled, failed }
    /// Ekran kapandıktan sonra bir kez çağrılır
    var onDone: ((Result) -> Void)?

    private let session = AVCaptureSession()
    private let output = AVCapturePhotoOutput()
    private let queue = DispatchQueue(label: "yazboz.kamera")
    private var device: AVCaptureDevice?
    private var previewLayer: AVCaptureVideoPreviewLayer!
    private var finished = false

    private let topBar = UIView()
    private let wood = UIView()
    private let preview = UIView()
    private let overlay = FrameOverlay()
    private let torch = UIButton(type: .system)
    private let shutter = UIButton(type: .custom)

    private static let cream = UIColor(red: 0.969, green: 0.945, blue: 0.882, alpha: 1)

    static var available: Bool { AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back) != nil }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .portrait }

    override func viewDidLoad() {
        super.viewDidLoad()
        buildUI()
        queue.async { self.configure() }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        previewLayer.frame = preview.bounds
    }

    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        queue.async { if self.session.isRunning { self.session.stopRunning() } }
    }

    // MARK: kamera

    private func configure() {
        guard let cam = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back),
              let input = try? AVCaptureDeviceInput(device: cam) else { finish(.failed); return }
        session.beginConfiguration()
        session.sessionPreset = .photo
        guard session.canAddInput(input), session.canAddOutput(output) else {
            session.commitConfiguration()
            finish(.failed)
            return
        }
        session.addInput(input)
        session.addOutput(output)
        session.commitConfiguration()
        session.startRunning()
        DispatchQueue.main.async {
            self.device = cam
            self.torch.isHidden = !cam.hasTorch
            self.shutter.isEnabled = true
            self.shutter.alpha = 1
        }
    }

    private func finish(_ r: Result) {
        DispatchQueue.main.async {
            if self.finished { return }
            self.finished = true
            let done = self.onDone
            if self.presentingViewController != nil { self.dismiss(animated: true) { done?(r) } } else { done?(r) }
        }
    }

    @objc private func close() { finish(.cancelled) }
    @objc private func openGallery() { finish(.gallery) }

    @objc private func toggleTorch() {
        guard let d = device, d.hasTorch, (try? d.lockForConfiguration()) != nil else { return }
        let on = d.torchMode != .on
        d.torchMode = on ? .on : .off
        d.unlockForConfiguration()
        torch.tintColor = on ? UIColor(red: 0.949, green: 0.757, blue: 0.306, alpha: 1) : Self.cream
        torch.accessibilityLabel = on ? "Işığı kapat" : "Işığı aç"
    }

    /// Dokunulan yere odaklan
    @objc private func focus(_ g: UITapGestureRecognizer) {
        guard let d = device, (try? d.lockForConfiguration()) != nil else { return }
        let p = previewLayer.captureDevicePointConverted(fromLayerPoint: g.location(in: preview))
        if d.isFocusPointOfInterestSupported, d.isFocusModeSupported(.continuousAutoFocus) { d.focusPointOfInterest = p; d.focusMode = .continuousAutoFocus }
        if d.isExposurePointOfInterestSupported, d.isExposureModeSupported(.continuousAutoExposure) { d.exposurePointOfInterest = p; d.exposureMode = .continuousAutoExposure }
        d.unlockForConfiguration()
    }

    @objc private func shoot() {
        guard shutter.isEnabled else { return }
        shutter.isEnabled = false
        shutter.alpha = 0.45
        overlay.hint = "Telefonu sabit tut…"
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        output.capturePhoto(with: AVCapturePhotoSettings(format: [AVVideoCodecKey: AVVideoCodecType.jpeg]), delegate: self)
    }

    func photoOutput(_ o: AVCapturePhotoOutput, didFinishProcessingPhoto photo: AVCapturePhoto, error: Error?) {
        guard error == nil, let d = photo.fileDataRepresentation(), let cg = UIImage(data: d)?.cgImage else { finish(.failed); return }
        DispatchQueue.main.async {
            // Ekrandaki çerçevenin fotoğraftaki yeri. Kameranın ham görüntüsü yan durur, oran da ona göre gelir.
            let r = self.previewLayer.metadataOutputRectConverted(fromLayerRect: self.overlay.part)
            let w = CGFloat(cg.width), h = CGFloat(cg.height)
            let px = CGRect(x: r.minX * w, y: r.minY * h, width: r.width * w, height: r.height * h).integral
                .intersection(CGRect(x: 0, y: 0, width: w, height: h))
            // Alan beklenmedik çıkarsa fotoğrafın tamamı kullanılır; taşlar yine bulunur
            let ok = px.width > w * 0.15 && px.height > h * 0.15
            self.finish(.photo(UIImage(cgImage: (ok ? cg.cropping(to: px) : nil) ?? cg, scale: 1, orientation: .right)))
        }
    }

    // MARK: ekran

    private func symbol(_ b: UIButton, _ name: String, _ label: String, _ sel: Selector) {
        b.setImage(UIImage(systemName: name, withConfiguration: UIImage.SymbolConfiguration(pointSize: 20, weight: .medium)), for: .normal)
        b.tintColor = Self.cream
        b.accessibilityLabel = label
        b.addTarget(self, action: sel, for: .touchUpInside)
    }

    private func buildUI() {
        view.backgroundColor = UIColor(red: 0.071, green: 0.247, blue: 0.176, alpha: 1)
        topBar.backgroundColor = UIColor(red: 0.106, green: 0.361, blue: 0.259, alpha: 1)
        wood.backgroundColor = UIColor(red: 0.541, green: 0.353, blue: 0.200, alpha: 1)
        preview.backgroundColor = .black
        preview.clipsToBounds = true
        previewLayer = AVCaptureVideoPreviewLayer(session: session)
        previewLayer.videoGravity = .resizeAspectFill
        preview.layer.addSublayer(previewLayer)
        preview.addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(focus(_:))))

        let title = UILabel()
        title.text = "Istakayı çek"
        title.textColor = Self.cream
        title.font = .systemFont(ofSize: 19, weight: .semibold)

        let closeB = UIButton(type: .system)
        symbol(closeB, "xmark", "Kapat", #selector(close))
        symbol(torch, "bolt.fill", "Işığı aç", #selector(toggleTorch))
        torch.isHidden = true

        shutter.backgroundColor = Self.cream
        shutter.layer.cornerRadius = 38
        shutter.layer.borderWidth = 5
        shutter.layer.borderColor = UIColor(red: 0.561, green: 0.682, blue: 0.612, alpha: 1).cgColor
        shutter.accessibilityLabel = "Fotoğraf çek"
        shutter.isEnabled = false
        shutter.alpha = 0.45
        shutter.addTarget(self, action: #selector(shoot), for: .touchUpInside)

        let gal = UIButton(type: .system)
        symbol(gal, "photo", "Galeriden seç", #selector(openGallery))
        gal.backgroundColor = UIColor(white: 1, alpha: 0.1)
        gal.layer.cornerRadius = 16
        let galT = UILabel()
        galT.text = "Galeri"
        galT.textColor = UIColor(red: 0.851, green: 0.800, blue: 0.690, alpha: 1)
        galT.font = .systemFont(ofSize: 13)
        galT.isAccessibilityElement = false

        overlay.isUserInteractionEnabled = false
        overlay.backgroundColor = .clear
        [topBar, wood, preview, overlay, shutter, gal, galT].forEach { $0.translatesAutoresizingMaskIntoConstraints = false; view.addSubview($0) }
        [closeB, title, torch].forEach { $0.translatesAutoresizingMaskIntoConstraints = false; topBar.addSubview($0) }
        let g = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            topBar.topAnchor.constraint(equalTo: view.topAnchor),
            topBar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            topBar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            topBar.bottomAnchor.constraint(equalTo: g.topAnchor, constant: 54),
            closeB.leadingAnchor.constraint(equalTo: topBar.leadingAnchor, constant: 8),
            closeB.bottomAnchor.constraint(equalTo: topBar.bottomAnchor, constant: -3),
            closeB.widthAnchor.constraint(equalToConstant: 48),
            closeB.heightAnchor.constraint(equalToConstant: 48),
            torch.trailingAnchor.constraint(equalTo: topBar.trailingAnchor, constant: -8),
            torch.centerYAnchor.constraint(equalTo: closeB.centerYAnchor),
            torch.widthAnchor.constraint(equalToConstant: 48),
            torch.heightAnchor.constraint(equalToConstant: 48),
            title.centerXAnchor.constraint(equalTo: topBar.centerXAnchor),
            title.centerYAnchor.constraint(equalTo: closeB.centerYAnchor),
            wood.topAnchor.constraint(equalTo: topBar.bottomAnchor),
            wood.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            wood.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            wood.heightAnchor.constraint(equalToConstant: 8),
            preview.topAnchor.constraint(equalTo: wood.bottomAnchor),
            preview.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            preview.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            preview.bottomAnchor.constraint(equalTo: g.bottomAnchor, constant: -132),
            overlay.topAnchor.constraint(equalTo: preview.topAnchor),
            overlay.bottomAnchor.constraint(equalTo: preview.bottomAnchor),
            overlay.leadingAnchor.constraint(equalTo: preview.leadingAnchor),
            overlay.trailingAnchor.constraint(equalTo: preview.trailingAnchor),
            shutter.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            shutter.centerYAnchor.constraint(equalTo: g.bottomAnchor, constant: -66),
            shutter.widthAnchor.constraint(equalToConstant: 76),
            shutter.heightAnchor.constraint(equalToConstant: 76),
            gal.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 36),
            gal.centerYAnchor.constraint(equalTo: shutter.centerYAnchor, constant: -10),
            gal.widthAnchor.constraint(equalToConstant: 52),
            gal.heightAnchor.constraint(equalToConstant: 52),
            galT.centerXAnchor.constraint(equalTo: gal.centerXAnchor),
            galT.topAnchor.constraint(equalTo: gal.bottomAnchor, constant: 4)
        ])
    }
}

/// Önizlemenin üstündeki ıstaka çerçevesi: dışı karartılır, içi okunur
private final class FrameOverlay: UIView {
    var hint = "Taşların hepsini çerçeveye sığdır" { didSet { setNeedsDisplay() } }

    private var box: CGRect {
        let w = bounds.width - 24, h = min(w * 0.56, bounds.height * 0.5)
        return CGRect(x: 12, y: (bounds.height - h) / 2 + 14, width: w, height: h)
    }

    /// Okunacak alan: çerçeve, yanlarda ekranın kenarına kadar, üstte ve altta küçük bir payla
    var part: CGRect {
        let b = box, pad = b.height * 0.05
        return CGRect(x: 0, y: b.minY - pad, width: bounds.width, height: b.height + 2 * pad).intersection(bounds)
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        setNeedsDisplay()
    }

    override func draw(_ rect: CGRect) {
        let b = box, r: CGFloat = 18, k: CGFloat = 30
        let dim = UIBezierPath(rect: bounds)
        dim.append(UIBezierPath(roundedRect: b, cornerRadius: r))
        dim.usesEvenOddFillRule = true
        UIColor(red: 0.03, green: 0.08, blue: 0.055, alpha: 0.5).setFill()
        dim.fill()
        let cream = UIColor(red: 0.969, green: 0.945, blue: 0.882, alpha: 1)
        cream.setStroke()
        let corners: [(CGFloat, CGFloat, CGFloat, CGFloat)] = [(b.minX, b.minY, 1, 1), (b.maxX, b.minY, -1, 1), (b.minX, b.maxY, 1, -1), (b.maxX, b.maxY, -1, -1)]
        for (x, y, sx, sy) in corners {
            let p = UIBezierPath()
            p.lineWidth = 4
            p.lineCapStyle = .round
            p.move(to: CGPoint(x: x, y: y + sy * k))
            p.addLine(to: CGPoint(x: x, y: y + sy * r))
            p.addQuadCurve(to: CGPoint(x: x + sx * r, y: y), controlPoint: CGPoint(x: x, y: y))
            p.addLine(to: CGPoint(x: x + sx * k, y: y))
            p.stroke()
        }
        let text = NSAttributedString(string: hint, attributes: [.font: UIFont.systemFont(ofSize: 15.5, weight: .medium), .foregroundColor: cream])
        let s = text.size()
        let pill = CGRect(x: bounds.midX - s.width / 2 - 16, y: b.minY - 14 - 38, width: s.width + 32, height: 38)
        UIColor(red: 0.071, green: 0.247, blue: 0.176, alpha: 0.9).setFill()
        UIBezierPath(roundedRect: pill, cornerRadius: 19).fill()
        text.draw(at: CGPoint(x: pill.minX + 16, y: pill.midY - s.height / 2))
    }
}
