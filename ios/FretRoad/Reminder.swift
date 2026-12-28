// fretRoad. Copyright (C) 2026 Tanmay Chandavarkar. GNU AGPL-3.0.
import UIKit
import UserNotifications
import WebKit

/// The daily practice reminder, as real iPhone notifications that arrive while the app is closed.
/// The page (js/ios-app.js) calls `webkit.messageHandlers.reminder.postMessage({on, time, done, ask})` and gets
/// "allowed", "denied" or "unasked" back. Everything stays on the device; no server is involved.
@MainActor
final class Reminder: NSObject, WKScriptMessageHandlerWithReply {
    static let name = "reminder"
    static let shared = Reminder()
    /// One notification for each coming day, so a day already practised can be left out. iOS keeps at most 64 per app.
    /// Each time the app is opened the list starts again from today.
    private static let days = 60
    private let center = UNUserNotificationCenter.current()
    /// Goes up with every change, so an older one that is still being worked out is dropped.
    private var change = 0
    private var tapped = false
    /// Opens the daily practice. Set once the page is ready; a tap that started the app waits for it.
    var openPractice: (() -> Void)? { didSet { openIfTapped() } }

    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) async -> (Any?, String?) {
        // Only the game itself may ask, never a frame inside it.
        let origin = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, origin.protocol == BundleSchemeHandler.scheme,
              origin.host == BundleSchemeHandler.host,
              let request = message.body as? [String: Any] else { return (nil, "Not allowed") }
        if request["settings"] as? Bool == true {
            if let url = URL(string: UIApplication.openNotificationSettingsURLString) { _ = await UIApplication.shared.open(url) }
            return ("opened", nil)
        }
        if request["ask"] as? Bool == true {
            _ = try? await center.requestAuthorization(options: [.alert, .sound])
        }
        let status = await center.notificationSettings().authorizationStatus
        let parts = (request["time"] as? String ?? "").split(separator: ":").compactMap { Int($0) }
        change += 1
        if request["on"] as? Bool == true, parts.count == 2, (0..<24).contains(parts[0]), (0..<60).contains(parts[1]),
           status != .denied, status != .notDetermined {
            await plan(hour: parts[0], minute: parts[1], skipToday: request["done"] as? Bool == true, change: change)
        } else {
            center.removeAllPendingNotificationRequests()
        }
        center.removeAllDeliveredNotifications()
        return (status == .denied ? "denied" : status == .notDetermined ? "unasked" : "allowed", nil)
    }

    private func plan(hour: Int, minute: Int, skipToday: Bool, change mine: Int) async {
        let calendar = Calendar(identifier: .gregorian), now = Date()
        let content = UNMutableNotificationContent()
        content.title = "Time to practise"
        content.body = "Today's 5-minute practice is ready."
        content.sound = .default
        content.threadIdentifier = "practice"
        var requests: [UNNotificationRequest] = []
        for offset in 0..<Self.days {
            guard let day = calendar.date(byAdding: .day, value: offset, to: now) else { continue }
            var when = calendar.dateComponents([.year, .month, .day], from: day)
            when.hour = hour
            when.minute = minute
            if offset == 0, skipToday || (calendar.date(from: when) ?? now) <= now { continue }
            // No time zone in the components, so it stays at this clock time when the player travels.
            requests.append(UNNotificationRequest(
                identifier: "practice-\(when.year!)-\(when.month!)-\(when.day!)", content: content,
                trigger: UNCalendarNotificationTrigger(dateMatching: when, repeats: false)))
        }
        // The same identifier replaces that day's notification, so only days no longer wanted are removed.
        let keep = Set(requests.map(\.identifier))
        let old = await center.pendingNotificationRequests().map(\.identifier).filter { !keep.contains($0) }
        guard mine == change else { return }
        center.removePendingNotificationRequests(withIdentifiers: old)
        add(requests)
    }

    /// Hands all of them to iOS at once. Waiting for each took seconds, and leaving the app could cut that short.
    private func add(_ requests: [UNNotificationRequest]) {
        for request in requests { center.add(request, withCompletionHandler: nil) }
    }

    private func openIfTapped() {
        guard tapped, let openPractice else { return }
        tapped = false
        openPractice()
    }
}

extension Reminder: UNUserNotificationCenterDelegate {
    /// Without this, iOS shows nothing while the app is open.
    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                            withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        done([.banner, .list, .sound])
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                            withCompletionHandler done: @escaping () -> Void) {
        let opened = response.actionIdentifier == UNNotificationDefaultActionIdentifier
        Task { @MainActor in
            if opened {
                self.tapped = true
                self.openIfTapped()
            }
        }
        done()
    }
}
