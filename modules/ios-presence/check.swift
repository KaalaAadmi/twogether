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
