import AppKit
import CoreGraphics
import Foundation

guard CommandLine.arguments.count >= 2 else {
    fputs("Usage: swift generate_icon.swift <output_icns_path>\n", stderr)
    exit(1)
}

let outputPath = CommandLine.arguments[1]

func renderIconPNG(size: Int) -> Data {
    let fSize = CGFloat(size)
    let colorSpace = CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB()
    guard let ctx = CGContext(
        data: nil,
        width: size,
        height: size,
        bitsPerComponent: 8,
        bytesPerRow: 0,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else {
        fputs("Failed to create CGContext\n", stderr)
        exit(1)
    }

    ctx.interpolationQuality = .high
    ctx.setShouldAntialias(true)
    ctx.setAllowsAntialiasing(true)

    // Flip to top-left origin
    ctx.translateBy(x: 0, y: fSize)
    ctx.scaleBy(x: 1, y: -1)

    let s1024 = fSize / 1024.0
    ctx.scaleBy(x: s1024, y: s1024)

    // macOS rounded icon rect with standard ~88px margin on 1024 canvas
    let inset: CGFloat = 88
    let iconRect = CGRect(x: inset, y: inset, width: 1024 - inset * 2, height: 1024 - inset * 2)
    let cornerRadius: CGFloat = 196
    let bgPath = CGPath(roundedRect: iconRect, cornerWidth: cornerRadius, cornerHeight: cornerRadius, transform: nil)

    ctx.saveGState()
    ctx.addPath(bgPath)
    ctx.clip()

    let bgColors = [
        CGColor(colorSpace: colorSpace, components: [0.20, 0.83, 0.60, 1.0])!,
        CGColor(colorSpace: colorSpace, components: [0.02, 0.54, 0.38, 1.0])!,
    ] as CFArray
    if let grad = CGGradient(colorsSpace: colorSpace, colors: bgColors, locations: [0.0, 1.0]) {
        ctx.drawLinearGradient(
            grad,
            start: CGPoint(x: iconRect.minX, y: iconRect.minY),
            end: CGPoint(x: iconRect.maxX, y: iconRect.maxY),
            options: []
        )
    }

    let glowColors = [
        CGColor(colorSpace: colorSpace, components: [0.72, 1.0, 0.86, 0.24])!,
        CGColor(colorSpace: colorSpace, components: [0.72, 1.0, 0.86, 0.0])!,
    ] as CFArray
    if let glow = CGGradient(colorsSpace: colorSpace, colors: glowColors, locations: [0.0, 1.0]) {
        ctx.drawRadialGradient(
            glow,
            startCenter: CGPoint(x: 1024 * 0.35, y: 1024 * 0.22),
            startRadius: 10,
            endCenter: CGPoint(x: 1024 * 0.35, y: 1024 * 0.22),
            endRadius: 1024 * 0.55,
            options: []
        )
    }

    // Scale 256x256 Kebhom emblem into iconRect
    let emblemScale = iconRect.width / 256.0
    ctx.translateBy(x: iconRect.minX, y: iconRect.minY)
    ctx.scaleBy(x: emblemScale, y: emblemScale)

    // Shadow under coin
    ctx.setFillColor(CGColor(colorSpace: colorSpace, components: [0.01, 0.22, 0.16, 0.42])!)
    ctx.fillEllipse(in: CGRect(x: 84, y: 178, width: 88, height: 22))

    // Golden coin
    let coinRect = CGRect(x: 84, y: 112, width: 88, height: 88)
    ctx.saveGState()
    ctx.addEllipse(in: coinRect)
    ctx.clip()
    let coinColors = [
        CGColor(colorSpace: colorSpace, components: [1.0, 0.94, 0.54, 1.0])!,
        CGColor(colorSpace: colorSpace, components: [0.92, 0.70, 0.03, 1.0])!,
    ] as CFArray
    if let coinGrad = CGGradient(colorsSpace: colorSpace, colors: coinColors, locations: [0.0, 1.0]) {
        ctx.drawLinearGradient(
            coinGrad,
            start: CGPoint(x: coinRect.minX, y: coinRect.minY),
            end: CGPoint(x: coinRect.maxX, y: coinRect.maxY),
            options: []
        )
    }
    ctx.restoreGState()

    // Inner coin ring
    ctx.setStrokeColor(CGColor(colorSpace: colorSpace, components: [0.79, 0.54, 0.02, 0.5])!)
    ctx.setLineWidth(4.5)
    ctx.strokeEllipse(in: CGRect(x: 97, y: 125, width: 62, height: 62))

    // Coin center bar
    ctx.setStrokeColor(CGColor(colorSpace: colorSpace, components: [0.79, 0.54, 0.02, 0.6])!)
    ctx.setLineWidth(6.5)
    ctx.setLineCap(.round)
    ctx.beginPath()
    ctx.move(to: CGPoint(x: 128, y: 134))
    ctx.addLine(to: CGPoint(x: 128, y: 178))
    ctx.strokePath()

    // Left leaf
    let leftLeaf = CGMutablePath()
    leftLeaf.move(to: CGPoint(x: 128, y: 120))
    leftLeaf.addCurve(to: CGPoint(x: 94, y: 68), control1: CGPoint(x: 99, y: 120), control2: CGPoint(x: 73, y: 89))
    leftLeaf.addCurve(to: CGPoint(x: 128, y: 120), control1: CGPoint(x: 110, y: 53), control2: CGPoint(x: 128, y: 89))
    leftLeaf.closeSubpath()
    ctx.setFillColor(CGColor(colorSpace: colorSpace, components: [0.93, 0.99, 0.80, 1.0])!)
    ctx.addPath(leftLeaf)
    ctx.fillPath()

    // Right leaf
    let rightLeaf = CGMutablePath()
    rightLeaf.move(to: CGPoint(x: 128, y: 115))
    rightLeaf.addCurve(to: CGPoint(x: 161, y: 53), control1: CGPoint(x: 151, y: 115), control2: CGPoint(x: 177, y: 79))
    rightLeaf.addCurve(to: CGPoint(x: 128, y: 115), control1: CGPoint(x: 140, y: 38), control2: CGPoint(x: 128, y: 84))
    rightLeaf.closeSubpath()
    ctx.setFillColor(CGColor(colorSpace: colorSpace, components: [0.85, 0.98, 0.62, 1.0])!)
    ctx.addPath(rightLeaf)
    ctx.fillPath()

    // Stem
    ctx.setStrokeColor(CGColor(colorSpace: colorSpace, components: [0.75, 0.95, 0.39, 1.0])!)
    ctx.setLineWidth(7.5)
    ctx.setLineCap(.round)
    ctx.beginPath()
    ctx.move(to: CGPoint(x: 128, y: 152))
    ctx.addLine(to: CGPoint(x: 128, y: 98))
    ctx.strokePath()

    ctx.restoreGState()

    // Subtle outer border
    ctx.setStrokeColor(CGColor(colorSpace: colorSpace, components: [1, 1, 1, 0.18])!)
    ctx.setLineWidth(4)
    ctx.addPath(bgPath)
    ctx.strokePath()

    guard let image = ctx.makeImage(),
          let pngData = NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:]) else {
        fputs("Failed to encode PNG\n", stderr)
        exit(1)
    }
    return pngData
}

func appendUInt32BE(_ data: inout Data, _ value: UInt32) {
    var be = value.bigEndian
    data.append(Data(bytes: &be, count: 4))
}

// Apple ICNS modern PNG chunk table
let entries: [(type: String, size: Int)] = [
    ("icp4", 16),
    ("icp5", 32),
    ("icp6", 64),
    ("ic07", 128),
    ("ic08", 256),
    ("ic09", 512),
    ("ic10", 1024),
    ("ic11", 32),
    ("ic12", 64),
    ("ic13", 256),
    ("ic14", 512),
]

var pngCache: [Int: Data] = [:]
var body = Data()

for entry in entries {
    let png = pngCache[entry.size] ?? {
        let rendered = renderIconPNG(size: entry.size)
        pngCache[entry.size] = rendered
        return rendered
    }()
    body.append(entry.type.data(using: .ascii)!)
    appendUInt32BE(&body, UInt32(8 + png.count))
    body.append(png)
}

var icns = Data()
icns.append("icns".data(using: .ascii)!)
appendUInt32BE(&icns, UInt32(8 + body.count))
icns.append(body)

do {
    try icns.write(to: URL(fileURLWithPath: outputPath))
} catch {
    fputs("Failed to write ICNS: \(error)\n", stderr)
    exit(1)
}
