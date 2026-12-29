// Run: cd modules/ios-presence && swiftc ios/Rules.swift check.swift -o /tmp/presence-check && /tmp/presence-check
import Foundation

@main struct Check {
  static func main() {
    func point(_ at: Double) -> Point { Point(lat: 1, lng: 2, accuracyM: 5, recordedAt: at, trigger: "slc") }
    let capped = Rules.capped((0..<250).reversed().map { point(Double($0)) })
    precondition(capped.count == 200 && capped.first!.recordedAt == 50 && capped.last!.recordedAt == 249, "newest 200, in order")

    precondition(Rules.keep(status: nil) && Rules.keep(status: 500) && Rules.keep(status: 401), "offline, 5xx, bad key: keep")
    precondition(!Rules.keep(status: 200) && !Rules.keep(status: 400) && !Rules.keep(status: 404), "sent or unfixable: drop")

    precondition(Rules.stale(trigger: "region-exit", recordedAt: 5, newest: 5) && Rules.stale(trigger: "slc", recordedAt: 4, newest: 5), "seen or older position")
    precondition(!Rules.stale(trigger: "slc", recordedAt: 6, newest: 5) && !Rules.stale(trigger: "visit-arrive", recordedAt: 4, newest: 5) && !Rules.stale(trigger: "refresh", recordedAt: 5, newest: 5), "new position, visits and app requests are kept")

    precondition([-1, 0, 1, 1.4, 10, 30].map { Rules.radius(speed: $0) } == [200, 200, 200, 200, 1200, 2000], "speed x 120 s, 200...2000 m, unknown is 200")

    func throttled(_ trigger: String, ago: Double?) -> Bool { Rules.throttled(trigger: trigger, now: 100_000, lastUpload: ago.map { 100_000 - $0 }) }
    precondition(throttled("region-exit", ago: 0) && throttled("region-exit", ago: 59_999), "an exit within a minute of an upload")
    precondition(!throttled("region-exit", ago: 60_000) && !throttled("region-exit", ago: nil) && !throttled("region-exit", ago: -1), "a minute on, never uploaded, clock set back")
    precondition(!throttled("slc", ago: 10_000) && !throttled("visit-depart", ago: 10_000) && !throttled("refresh", ago: 10_000), "only exits are throttled")

    let t = Date(timeIntervalSince1970: 1_700_000_000)
    let arrive = Rules.visit(arrival: t, departure: .distantFuture)
    precondition(arrive.trigger == "visit-arrive" && arrive.arrivedAt == 1_700_000_000_000 && arrive.departedAt == nil)
    let depart = Rules.visit(arrival: .distantPast, departure: t)
    precondition(depart.trigger == "visit-depart" && depart.arrivedAt == nil && depart.departedAt == 1_700_000_000_000)

    let json = String(data: try! JSONEncoder().encode(point(1_700_000_000_000)), encoding: .utf8)!
    precondition(json.contains("1700000000000") && !json.contains("arrivedAt") && !json.contains("battery"), "missing values are left out")
    print("presence ok")
  }
}
