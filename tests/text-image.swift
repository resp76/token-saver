// text-image <out.png> <word> : a 1600x1000 white PNG with <word> in large black text (fixture for scripts.sh)
import AppKit
let args = CommandLine.arguments
let size = NSSize(width: 1600, height: 1000)
let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 1600, pixelsHigh: 1000, bitsPerSample: 8,
                           samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
NSColor.white.setFill(); NSRect(origin: .zero, size: size).fill()
let attrs: [NSAttributedString.Key: Any] = [.font: NSFont.systemFont(ofSize: 96), .foregroundColor: NSColor.black]
("Report \(args[2]) quarterly" as NSString).draw(at: NSPoint(x: 80, y: 600), withAttributes: attrs)
("Total \(args[2]) 42" as NSString).draw(at: NSPoint(x: 80, y: 300), withAttributes: attrs)
NSGraphicsContext.restoreGraphicsState()
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: args[1]))
