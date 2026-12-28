// fretRoad. Copyright (C) 2026 Tanmay Chandavarkar. GNU AGPL-3.0.
import SwiftUI
import UserNotifications

@main
struct FretRoadApp: App {
    @State private var pageReady = false
    @State private var showIntro = true

    init() {
        // Set before the app finishes launching, or a tap on a reminder that starts the app is lost.
        UNUserNotificationCenter.current().delegate = Reminder.shared
    }

    var body: some Scene {
        WindowGroup {
            ZStack {
                Color("LaunchBackground").ignoresSafeArea()
                // The page handles the side and bottom safe areas itself (env(safe-area-inset-*)).
                // The top stays inside the safe area so the sticky header clears the Dynamic Island.
                WebView(onLoaded: { pageReady = true })
                    .ignoresSafeArea(.container, edges: [.horizontal, .bottom])
                // The game loads underneath while the intro plays, then the intro fades away.
                if showIntro {
                    OpeningAnimation(pageReady: pageReady) { showIntro = false }
                        .zIndex(1)
                }
            }
            .preferredColorScheme(.dark)
        }
    }
}

struct WebView: UIViewControllerRepresentable {
    /// Called once, when the game's first page has finished loading.
    var onLoaded: () -> Void

    func makeUIViewController(context: Context) -> WebViewController {
        let controller = WebViewController()
        controller.onFirstLoad = onLoaded
        return controller
    }
    func updateUIViewController(_ controller: WebViewController, context: Context) {}
}
