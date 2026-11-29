// ocr <image>... : Apple Vision text recognition, on-device. Prints "y% x% text" top-to-bottom.
import Vision
import AppKit
for path in CommandLine.arguments.dropFirst() {
    guard let img = NSImage(contentsOfFile: path),
          let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { print("## \(path): unreadable"); continue }
    let req = VNRecognizeTextRequest()
    req.recognitionLevel = .accurate
    req.usesLanguageCorrection = true
    try? VNImageRequestHandler(cgImage: cg).perform([req])
    print("## \(path) (\(cg.width)x\(cg.height))")
    for o in (req.results ?? []).sorted(by: { $0.boundingBox.maxY > $1.boundingBox.maxY }) {
        guard let t = o.topCandidates(1).first, t.confidence > 0.3 else { continue }
        print(String(format: "%3d%% %3d%% ", Int((1 - o.boundingBox.maxY) * 100), Int(o.boundingBox.minX * 100)) + t.string)
    }
}
