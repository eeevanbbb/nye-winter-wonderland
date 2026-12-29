// NYE Scanner: a walk-up scan station for the NYE Winter Wonderland projector.
//
// It finds the party laptop on the wifi by itself (the server announces itself with Bonjour), then shows the
// laptop's scan page full screen in kiosk mode, using the front camera, so guests can walk up and hold their
// drawing to the screen. It keeps the screen awake, reconnects if the laptop restarts, and is meant to run
// under Guided Access (Settings → Accessibility → Guided Access) so guests can't leave it.
//
// Hidden settings (to type the laptop's address by hand, or reload): press and hold the top-left corner for
// three seconds.
import SwiftUI

@main
struct ScannerApp: App {
    var body: some Scene {
        WindowGroup {
            RootView()
                .onAppear { UIApplication.shared.isIdleTimerDisabled = true } // never dim or lock
        }
    }
}
