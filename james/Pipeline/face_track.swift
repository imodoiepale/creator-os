// Find the face in a video a few times per second with Apple Vision. Used to keep captions off eyes and mouth.
// Usage: swift Pipeline/face_track.swift <video> <out.json> [samplesPerSecond]
// Output: [{"t":seconds,"top":0-1,"bottom":0-1,"eyes":0-1,"mouth":0-1,"left":0-1,"right":0-1}], y measured from the top of the frame.
import AVFoundation
import Foundation
import Vision

let args = CommandLine.arguments
let asset = AVURLAsset(url: URL(fileURLWithPath: args[1]))
let rate = args.count > 3 ? Double(args[3])! : 3.0
let gen = AVAssetImageGenerator(asset: asset)
gen.appliesPreferredTrackTransform = true
gen.requestedTimeToleranceBefore = .zero
gen.requestedTimeToleranceAfter = .zero
let total = CMTimeGetSeconds(asset.duration)
var rows: [[String: Double]] = []
var t = 0.0
while t < total {
    let time = CMTime(seconds: t, preferredTimescale: 600)
    if let img = try? gen.copyCGImage(at: time, actualTime: nil) {
        let req = VNDetectFaceLandmarksRequest()
        try? VNImageRequestHandler(cgImage: img, options: [:]).perform([req])
        if let f = (req.results ?? []).max(by: { $0.boundingBox.height < $1.boundingBox.height }) {
            let b = f.boundingBox
            var row: [String: Double] = ["t": t, "top": 1 - Double(b.maxY), "bottom": 1 - Double(b.minY), "left": Double(b.minX), "right": Double(b.maxX)]
            func y(_ r: VNFaceLandmarkRegion2D?) -> Double? {
                guard let r = r, r.pointCount > 0 else { return nil }
                let m = r.normalizedPoints.map { Double($0.y) }.reduce(0, +) / Double(r.pointCount)
                return 1 - (Double(b.minY) + m * Double(b.height))
            }
            if let e = y(f.landmarks?.leftEye) ?? y(f.landmarks?.rightEye) { row["eyes"] = e }
            if let m = y(f.landmarks?.outerLips) { row["mouth"] = m }
            rows.append(row)
        }
    }
    t += 1.0 / rate
}
let data = try! JSONSerialization.data(withJSONObject: rows, options: [.sortedKeys])
try! data.write(to: URL(fileURLWithPath: args[2]))
print("faces in \(rows.count) of \(Int(total * rate)) samples")
