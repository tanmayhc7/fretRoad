// fretRoad. Copyright (C) 2026 Tanmay Chandavarkar. GNU AGPL-3.0.
import SwiftUI

@main
struct FretRoadApp: App {
    var body: some Scene {
        WindowGroup {
            ZStack {
                Color("LaunchBackground").ignoresSafeArea()
                // The page handles the side and bottom safe areas itself (env(safe-area-inset-*)).
                // The top stays inside the safe area so the sticky header clears the Dynamic Island.
                WebView().ignoresSafeArea(.container, edges: [.horizontal, .bottom])
            }
            .preferredColorScheme(.dark)
        }
    }
}

struct WebView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> WebViewController { WebViewController() }
    func updateUIViewController(_ controller: WebViewController, context: Context) {}
}
