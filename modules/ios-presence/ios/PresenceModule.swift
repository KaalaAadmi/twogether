import ExpoModulesCore
import UIKit

// Creates the location manager at launch, so it is monitoring again before iOS hands over the event that relaunched the app.
public class PresenceAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  public func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    Presence.shared.launched(forLocation: launchOptions?[.location] != nil)
    return true
  }
}

public class PresenceModule: Module {
  public func definition() -> ModuleDefinition {
    Name("Presence")
    Events("onUpload")

    OnStartObserving {
      DispatchQueue.main.async {
        Presence.shared.onUpload = { [weak self] body in self?.sendEvent("onUpload", body) }
      }
    }
    OnStopObserving {
      DispatchQueue.main.async { Presence.shared.onUpload = nil }
    }

    AsyncFunction("configure") { (siteUrl: String, uploadKey: String) in
      Presence.shared.configure(siteUrl: siteUrl, uploadKey: uploadKey)
    }.runOnQueue(.main)

    AsyncFunction("requestFixAndUpload") { (trigger: String, promise: Promise) in
      Presence.shared.requestFixAndUpload(trigger) { promise.resolve($0) }
    }.runOnQueue(.main)

    AsyncFunction("startNormal") { Presence.shared.startNormal() }.runOnQueue(.main)
    AsyncFunction("stop") { Presence.shared.stop() }.runOnQueue(.main)
    AsyncFunction("holdStill") { (lat: Double, lng: Double, accuracyM: Double) in
      Presence.shared.holdStill(lat: lat, lng: lng, accuracyM: accuracyM)
    }.runOnQueue(.main)
    AsyncFunction("rearm") { Presence.shared.rearm() }.runOnQueue(.main)
    AsyncFunction("status") { () -> [String: Any] in Presence.shared.status() }.runOnQueue(.main)
    AsyncFunction("recentLog") { () -> [[String: Any]] in Presence.shared.recentLog() }.runOnQueue(.main)
  }
}
