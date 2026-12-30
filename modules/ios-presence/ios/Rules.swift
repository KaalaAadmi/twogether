// The pure parts (no iOS frameworks): checked on a Mac by ../check.swift.
import Foundation

/// One upload point, in the JSON the /location endpoint reads. Missing values are left out.
struct Point: Codable, Equatable {
  var lat: Double
  var lng: Double
  var accuracyM: Double
  var recordedAt: Double // ms
  var battery: Int?
  var charging: Bool?
  var trigger: String
  var arrivedAt: Double?
  var departedAt: Double?
}

enum Rules {
  static let queueMax = 200 // the server takes at most 200 points per request

  static func capped(_ queue: [Point]) -> [Point] {
    Array(queue.sorted { $0.recordedAt < $1.recordedAt }.suffix(queueMax))
  }

  static func isMovement(_ trigger: String) -> Bool { ["slc", "region-exit", "visit-arrive", "visit-depart"].contains(trigger) }

  /// iOS repeats region exits and hands back cached positions: a movement event needs a position newer than any already queued.
  static func stale(trigger: String, recordedAt: Double, newest: Double) -> Bool {
    (trigger == "slc" || trigger == "region-exit") && recordedAt <= newest
  }

  /// Stationary circle: two minutes of travel at the fix's speed, 200 m to 2 km. CoreLocation's unknown speed is negative.
  static func radius(speed: Double) -> Double { min(max(speed * 120, 200), 2000) }

  /// Moving fast, exits come every few seconds: within a minute of an upload they only move the circle. Times in ms.
  static func throttled(trigger: String, now: Double, lastUpload: Double?) -> Bool {
    guard trigger == "region-exit", let lastUpload else { return false }
    return (0..<60_000).contains(now - lastUpload)
  }

  /// Same rules as the JS queue: keep when offline (nil), on 5xx and on a rejected key; anything else is final.
  static func keep(status: Int?) -> Bool {
    guard let status else { return true }
    return status >= 500 || status == 401
  }

  /// CoreLocation marks an unknown visit time with distantPast / distantFuture: never send those.
  static func visit(arrival: Date, departure: Date) -> (trigger: String, arrivedAt: Double?, departedAt: Double?) {
    let ms = { (d: Date) -> Double? in d == .distantPast || d == .distantFuture ? nil : (d.timeIntervalSince1970 * 1000).rounded() }
    return departure == .distantFuture ? ("visit-arrive", ms(arrival), nil) : ("visit-depart", ms(arrival), ms(departure))
  }
}
