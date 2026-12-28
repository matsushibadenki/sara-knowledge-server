import CoreGraphics
import Foundation
import ImageIO
import Vision

let input = URL(fileURLWithPath: CommandLine.arguments[1])
let locale = CommandLine.arguments[2] == "zh-CN" ? "zh-Hans" : CommandLine.arguments[2]
guard let source = CGImageSourceCreateWithURL(input as CFURL, nil),
      let page = CGImageSourceCreateImageAtIndex(source, 0, nil),
      page.width == 1440, page.height == 1440 else {
    throw CocoaError(.fileReadCorruptFile)
}
var regions = [String]()
for i in 0..<9 {
    let box = CGRect(x: i % 3 * 480, y: i / 3 * 480, width: 480, height: 480)
    guard let crop = page.cropping(to: box),
          let canvas = CGContext(data: nil, width: 320, height: 320, bitsPerComponent: 8, bytesPerRow: 0,
                                 space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
    else { throw CocoaError(.fileReadCorruptFile) }
    canvas.draw(crop, in: CGRect(x: 0, y: 0, width: 320, height: 320))
    guard let preview = canvas.makeImage() else { throw CocoaError(.fileReadCorruptFile) }
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = locale == "en" ? ["en-US"] : [locale, "en-US"]
    request.usesLanguageCorrection = false
    try VNImageRequestHandler(cgImage: preview).perform([request])
    regions.append((request.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n"))
}
FileHandle.standardOutput.write(try JSONEncoder().encode(regions))
