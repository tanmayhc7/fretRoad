// fretRoad. Copyright (C) 2026 Tanmay Chandavarkar. GNU AGPL-3.0.
import UniformTypeIdentifiers
import WebKit

/// Serves the bundled web files from `fretroad://app/...`.
/// A custom scheme gives the game one stable origin, so localStorage and IndexedDB persist.
/// Do not change the scheme or host after release: players would lose their saved progress.
final class BundleSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "fretroad"
    static let host = "app"
    static let startURL = URL(string: "\(scheme)://\(host)/index.html")!

    private let root = Bundle.main.resourceURL!
        .appendingPathComponent("web", isDirectory: true)
        .standardizedFileURL

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        guard let url = task.request.url else {
            task.didFailWithError(URLError(.badURL))
            return
        }
        let path = url.path.isEmpty || url.path == "/" ? "/index.html" : url.path
        let file = root.appendingPathComponent(path).standardizedFileURL

        // Never serve anything outside the web folder.
        guard url.host == Self.host,
              file.path.hasPrefix(root.path + "/"),
              let data = try? Data(contentsOf: file) else {
            respond(task, url: url, status: 404, type: "text/plain", data: Data())
            return
        }
        let type = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType
            ?? "application/octet-stream"
        respond(task, url: url, status: 200, type: type, data: data)
    }

    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {
        // Responses are sent synchronously in `start`, so there is nothing to cancel.
    }

    private func respond(_ task: any WKURLSchemeTask, url: URL, status: Int, type: String, data: Data) {
        let text = type.hasPrefix("text/") || type.contains("javascript") || type.contains("svg")
        let headers = [
            "Content-Type": text ? "\(type); charset=utf-8" : type,
            "Content-Length": String(data.count),
        ]
        let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers)!
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }
}
