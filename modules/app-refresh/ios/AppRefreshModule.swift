import ExpoModulesCore
import UIKit

// expo-background-task's getStatusAsync() is "available" on every real iPhone; this is the actual system setting.
public class AppRefreshModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AppRefresh")

    // false when switched off in Settings (for the app or altogether), restricted, or in Low Power Mode.
    AsyncFunction("isAvailableAsync") { () -> Bool in
      UIApplication.shared.backgroundRefreshStatus == .available
    }.runOnQueue(.main)
  }
}
