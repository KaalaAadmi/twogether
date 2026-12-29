import CoreLocation
import Security
import UIKit

/// Low-power location: significant changes, visits and one stationary circle, uploaded from here so it works without JS.
/// Everything runs on the main thread.
final class Presence: NSObject, CLLocationManagerDelegate {
  static let shared = Presence()
  var onUpload: (([String: Any]) -> Void)?

  private static let regionId = "twogether.presence.still" // also in src/lib/presence.ts
  private static let goodAccuracy = 100.0
  private let enabledKey = "presence.enabled", centreKey = "presence.still"

  private var manager: CLLocationManager? // the three services
  private var fixer: CLLocationManager?   // one-shot fixes only, so its answers can't be mistaken for events
  private var waiting: [(id: Int, trigger: String, fallback: CLLocation?, arrivedAt: Double?, departedAt: Double?)] = []
  private var timeout: Timer?
  private var requestedAt = Date.distantPast
  private var uploading = false
  private var again = false
  private var requests: [(job: Int, recordedAt: Double?, done: (Bool) -> Void)] = [] // JS calls waiting for their upload
  private var lastJob = 0
  private var newestRecordedAt = 0.0
  private var uploadedAt: Double? // ms, when the server last took an upload
  private var generation = 0 // bumped by stop(), so an upload still in flight writes nothing afterwards
  private var background = UIBackgroundTaskIdentifier.invalid

  private var enabled: Bool { UserDefaults.standard.bool(forKey: enabledKey) }

  // MARK: - control

  func launched(forLocation: Bool) {
    guard enabled else { return }
    if forLocation { note("relaunch", status: "started by iOS for location") }
    monitor()
  }

  func configure(siteUrl: String, uploadKey: String) {
    Keychain.save(["siteUrl": siteUrl, "uploadKey": uploadKey])
    flush()
  }

  func startNormal() {
    // No key = signed out: a late call must not start collecting points that would upload after the next sign-in.
    guard Keychain.load() != nil else { return }
    UserDefaults.standard.set(true, forKey: enabledKey)
    monitor()
    flush()
  }

  /// A new fix for the app (opened, background check-in, "Update"). `done` gets true only if the server took it.
  func requestFixAndUpload(_ trigger: String, done: @escaping (Bool) -> Void) {
    guard Keychain.load() != nil else { return done(false) }
    let id = handle(trigger, nil)
    requests.append((id, nil, done))
  }

  /// Sign-out or unpair: stop everything and forget the key, the queue and the log.
  func stop() {
    generation += 1
    UserDefaults.standard.removeObject(forKey: enabledKey)
    UserDefaults.standard.removeObject(forKey: centreKey)
    manager?.stopMonitoringSignificantLocationChanges()
    manager?.stopMonitoringVisits()
    for region in manager?.monitoredRegions ?? [] where region.identifier == Self.regionId { manager?.stopMonitoring(for: region) }
    UserDefaults.standard.removeObject(forKey: "presence.lastUpload")
    timeout?.invalidate()
    timeout = nil
    waiting = []
    answer { _ in true }
    uploading = false
    again = false
    uploadedAt = nil
    Keychain.delete()
    Files.remove("queue.json")
    Files.remove("log.json")
    release()
  }

  /// Idempotent: (re)starts all three services. Turning expo-location's updates off also stops significant changes, so this is re-run after it.
  private func monitor() {
    if manager == nil {
      let m = CLLocationManager()
      m.delegate = self
      m.allowsBackgroundLocationUpdates = true
      m.showsBackgroundLocationIndicator = false
      manager = m
    }
    manager?.startMonitoringSignificantLocationChanges()
    manager?.startMonitoringVisits()
    rearm()
  }

  // MARK: - stationary circle

  func holdStill(lat: Double, lng: Double, accuracyM: Double, speed: Double = -1) {
    guard enabled else { return }
    UserDefaults.standard.set([lat, lng, radius(speed: speed, accuracyM: accuracyM)], forKey: centreKey)
    rearm()
  }

  private func radius(speed: Double, accuracyM: Double) -> Double {
    max(Rules.radius(speed: speed), accuracyM).rounded() // never smaller than the fix's own error
  }

  /// expo-location stops every region in the app when it re-registers its geofences, so JS calls this after each time.
  func rearm() {
    guard enabled, let manager, let c = UserDefaults.standard.array(forKey: centreKey) as? [Double], c.count == 3 else { return }
    let region = CLCircularRegion(center: CLLocationCoordinate2D(latitude: c[0], longitude: c[1]), radius: c[2], identifier: Self.regionId)
    region.notifyOnEntry = false
    region.notifyOnExit = true
    manager.startMonitoring(for: region) // same identifier: replaces the old circle
  }

  // MARK: - events

  func locationManager(_ m: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard enabled, let location = locations.last else { return }
    guard m === fixer else { handle("slc", location); return }
    // requestLocation() may answer with a cached position, which would use up an exit without moving the circle: ask again.
    if let timer = timeout, location.timestamp < requestedAt.addingTimeInterval(-5), waiting.contains(where: { Rules.isMovement($0.trigger) }) {
      DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in
        if self?.timeout === timer { self?.fixer?.requestLocation() } // not after the 20 s limit or stop()
      }
      return
    }
    finishFix(location)
  }

  func locationManager(_ m: CLLocationManager, didVisit visit: CLVisit) {
    guard enabled else { return }
    let v = Rules.visit(arrival: visit.arrivalDate, departure: visit.departureDate)
    // A departure's coordinate is the place just left, so it always needs a new fix.
    let here = v.trigger == "visit-arrive" ? CLLocation(coordinate: visit.coordinate, altitude: 0, horizontalAccuracy: visit.horizontalAccuracy, verticalAccuracy: -1, timestamp: Date()) : nil
    handle(v.trigger, here, arrivedAt: v.arrivedAt, departedAt: v.departedAt)
  }

  func locationManager(_ m: CLLocationManager, didExitRegion region: CLRegion) {
    guard enabled, region.identifier == Self.regionId else { return } // the saved places are expo-location's
    handle("region-exit", nil)
  }

  func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
    if enabled, m === manager { rearm() } // "Always" may have just been granted
  }

  func locationManager(_ m: CLLocationManager, didFailWithError error: Error) {
    if m === fixer { finishFix(nil) } else { note("error", status: error.localizedDescription) }
  }

  func locationManager(_ m: CLLocationManager, monitoringDidFailFor region: CLRegion?, withError error: Error) {
    if region?.identifier == Self.regionId { note("error", status: "circle: \(error.localizedDescription)") }
  }

  @discardableResult
  private func handle(_ trigger: String, _ location: CLLocation?, arrivedAt: Double? = nil, departedAt: Double? = nil) -> Int {
    hold()
    let good = location.map { $0.horizontalAccuracy >= 0 && $0.horizontalAccuracy <= Self.goodAccuracy && -$0.timestamp.timeIntervalSinceNow < 120 } ?? false
    lastJob += 1
    let id = lastJob
    waiting.append((id, trigger, location, arrivedAt, departedAt))
    if good { finishFix(location); return id } // also good enough for anything still waiting
    guard timeout == nil else { return id } // a fix is already on its way; this event shares it
    if fixer == nil {
      let m = CLLocationManager()
      m.delegate = self
      m.allowsBackgroundLocationUpdates = true
      m.desiredAccuracy = kCLLocationAccuracyHundredMeters
      fixer = m
    }
    requestedAt = Date()
    timeout = Timer.scheduledTimer(withTimeInterval: 20, repeats: false) { [weak self] _ in self?.finishFix(nil) }
    DispatchQueue.main.async { [weak self] in self?.fixer?.requestLocation() } // after the caller has noted the job
    return id
  }

  /// Queues every waiting event with the best position we have, then uploads.
  private func finishFix(_ fix: CLLocation?) {
    timeout?.invalidate()
    timeout = nil
    let jobs = waiting
    waiting = []
    var newest: CLLocation?
    for job in jobs {
      // Without a new fix: the event's own position, else the phone's last one if it is recent enough to still be true.
      let last = manager?.location.flatMap { -$0.timestamp.timeIntervalSinceNow < 120 ? $0 : nil }
      guard let location = fix ?? job.fallback ?? last, location.horizontalAccuracy >= 0 else {
        note(job.trigger, status: "no position")
        answer { $0.job == job.id }
        continue
      }
      UIDevice.current.isBatteryMonitoringEnabled = true
      let level = UIDevice.current.batteryLevel, state = UIDevice.current.batteryState
      let point = Point(
        lat: location.coordinate.latitude, lng: location.coordinate.longitude, accuracyM: location.horizontalAccuracy,
        recordedAt: (location.timestamp.timeIntervalSince1970 * 1000).rounded(),
        battery: level >= 0 ? Int((level * 100).rounded()) : nil,
        charging: state == .unknown ? nil : state != .unplugged,
        trigger: job.trigger, arrivedAt: job.arrivedAt, departedAt: job.departedAt)
      if Rules.stale(trigger: job.trigger, recordedAt: point.recordedAt, newest: newestRecordedAt) {
        note(job.trigger, status: "no new position")
        continue
      }
      let recent = -location.timestamp.timeIntervalSinceNow < 15 * 60
      let circle = recent ? radius(speed: location.speed, accuracyM: location.horizontalAccuracy) : nil
      // Not queued, and newestRecordedAt is left alone so an slc sharing this fix is still sent.
      if Rules.throttled(trigger: job.trigger, now: Date().timeIntervalSince1970 * 1000, lastUpload: uploadedAt) {
        if recent { newest = location }
        note(job.trigger, status: "re-centred, not sent", radius: circle)
        continue
      }
      newestRecordedAt = max(newestRecordedAt, point.recordedAt)
      Files.write("queue.json", Rules.capped(queue() + [point])) // on disk before the network, in case iOS suspends us
      for i in requests.indices where requests[i].job == job.id { requests[i].recordedAt = point.recordedAt }
      note(job.trigger, at: point.recordedAt, accuracy: point.accuracyM, status: "queued", radius: circle)
      if recent { newest = location }
    }
    if let newest { holdStill(lat: newest.coordinate.latitude, lng: newest.coordinate.longitude, accuracyM: newest.horizontalAccuracy, speed: newest.speed) }
    flush()
  }

  // MARK: - upload

  private func queue() -> [Point] { Files.read("queue.json") ?? [] }

  private func flush() {
    if uploading { again = true; return }
    let points = queue()
    guard !points.isEmpty, let config = Keychain.load(), let site = config["siteUrl"], let key = config["uploadKey"],
          let url = URL(string: "\(site)/location"), let body = try? JSONEncoder().encode(["points": points])
    else { // nothing to send, or no key yet (or locked): the points stay queued
      answer { $0.recordedAt != nil }
      return release()
    }
    hold()
    uploading = true
    var request = URLRequest(url: url, timeoutInterval: 8)
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "content-type")
    request.setValue("Bearer \(key)", forHTTPHeaderField: "authorization")
    request.httpBody = body
    let started = generation
    URLSession.shared.dataTask(with: request) { [weak self] data, response, _ in
      DispatchQueue.main.async { self?.uploaded(points, (response as? HTTPURLResponse)?.statusCode, data, started) }
    }.resume()
  }

  private func uploaded(_ sent: [Point], _ status: Int?, _ data: Data?, _ started: Int) {
    guard started == generation else { return }
    uploading = false
    if !Rules.keep(status: status) { Files.write("queue.json", queue().filter { !sent.contains($0) }) }
    let ok = status.map { (200..<300).contains($0) } ?? false
    if ok { uploadedAt = Date().timeIntervalSince1970 * 1000 }
    let outcome = ok ? "sent" : status.map { "error \($0)" } ?? "offline"
    mark(sent, outcome)
    answer(ok) { r in sent.contains { $0.recordedAt == r.recordedAt } }
    let at = (Date().timeIntervalSince1970 * 1000).rounded()
    var last: [String: Any] = ["at": at, "trigger": sent.last?.trigger ?? "", "ok": ok]
    if let status { last["status"] = status }
    // Background health's "Last move update": opening the app to read it must not overwrite it.
    if let move = sent.last(where: { Rules.isMovement($0.trigger) }) {
      UserDefaults.standard.set(last.merging(["trigger": move.trigger]) { $1 }, forKey: "presence.lastUpload")
    }
    if ok, let data, let body = String(data: data, encoding: .utf8) { last["body"] = body }
    onUpload?(last)
    let more = again
    again = false
    if more { flush() } else { release() }
  }

  private func answer(_ ok: Bool = false, where match: ((job: Int, recordedAt: Double?, done: (Bool) -> Void)) -> Bool) {
    let ready = requests.filter(match)
    requests.removeAll(where: match)
    ready.forEach { $0.done(ok) }
  }

  private func hold() {
    guard background == .invalid else { return }
    background = UIApplication.shared.beginBackgroundTask(withName: "presence") { [weak self] in
      // Out of time: put anything still waiting on disk, then let go.
      self?.finishFix(nil)
      self?.answer { _ in true }
      self?.release(force: true)
    }
  }

  private func release(force: Bool = false) {
    guard background != .invalid, force || (waiting.isEmpty && !uploading) else { return }
    UIApplication.shared.endBackgroundTask(background)
    background = .invalid
  }

  // MARK: - status and debug log (no coordinates are logged)

  func status() -> [String: Any] {
    let allowed = (manager ?? CLLocationManager()).authorizationStatus == .authorizedAlways
    let on = enabled && allowed && manager != nil
    var out: [String: Any] = [
      "enabled": enabled,
      "slc": on && CLLocationManager.significantLocationChangeMonitoringAvailable(),
      "visits": on,
      "region": on && (manager?.monitoredRegions.contains { $0.identifier == Self.regionId } ?? false),
      "queued": queue().count,
    ]
    if let last = UserDefaults.standard.dictionary(forKey: "presence.lastUpload"), enabled { out["lastUpload"] = last }
    if let event = recentLog().last { out["lastEvent"] = event }
    return out
  }

  func recentLog() -> [[String: Any]] {
    (Files.read("log.json") ?? [LogEntry]()).map { e in
      var out: [String: Any] = ["at": e.at, "kind": e.kind, "status": e.status]
      if let accuracy = e.accuracyM { out["accuracyM"] = accuracy }
      if let radius = e.radiusM { out["radiusM"] = radius }
      return out
    }
  }

  private func note(_ kind: String, at: Double? = nil, accuracy: Double? = nil, status: String, radius: Double? = nil) {
    var log: [LogEntry] = Files.read("log.json") ?? []
    if status == "no new position", log.last?.status == status { return } // iOS repeats itself; keep the log readable
    log.append(LogEntry(at: at ?? (Date().timeIntervalSince1970 * 1000).rounded(), kind: kind, accuracyM: accuracy, status: status, radiusM: radius))
    Files.write("log.json", Array(log.suffix(50)))
  }

  private func mark(_ sent: [Point], _ status: String) {
    var log: [LogEntry] = Files.read("log.json") ?? []
    for i in log.indices where sent.contains(where: { $0.recordedAt == log[i].at && $0.trigger == log[i].kind }) { log[i].status = status }
    Files.write("log.json", log)
  }
}

private struct LogEntry: Codable {
  var at: Double
  var kind: String
  var accuracyM: Double?
  var status: String
  var radiusM: Double?
}

/// Small JSON files in the app's container, readable after the first unlock (the iOS default).
private enum Files {
  static func url(_ name: String) -> URL {
    let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("presence")
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir.appendingPathComponent(name)
  }
  static func read<T: Decodable>(_ name: String) -> T? {
    (try? Data(contentsOf: url(name))).flatMap { try? JSONDecoder().decode(T.self, from: $0) }
  }
  static func write<T: Encodable>(_ name: String, _ value: T) {
    try? JSONEncoder().encode(value).write(to: url(name), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
  }
  static func remove(_ name: String) { try? FileManager.default.removeItem(at: url(name)) }
}

/// The upload key and site URL, readable while the phone is locked.
private enum Keychain {
  static let query: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: "presence", kSecAttrAccount: "config"]
  static func save(_ config: [String: String]) {
    guard let data = try? JSONEncoder().encode(config) else { return }
    let attributes: [CFString: Any] = [kSecValueData: data, kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlock]
    if SecItemUpdate(query as CFDictionary, attributes as CFDictionary) == errSecItemNotFound {
      SecItemAdd(query.merging(attributes) { $1 } as CFDictionary, nil)
    }
  }
  static func load() -> [String: String]? {
    var item: CFTypeRef?
    let find = query.merging([kSecReturnData: true, kSecMatchLimit: kSecMatchLimitOne]) { $1 }
    guard SecItemCopyMatching(find as CFDictionary, &item) == errSecSuccess, let data = item as? Data else { return nil }
    return try? JSONDecoder().decode([String: String].self, from: data)
  }
  static func delete() { SecItemDelete(query as CFDictionary) }
}
