// fretRoad. Copyright (C) 2026 Tanmay Chandavarkar. GNU AGPL-3.0.
import UIKit
import WebKit

/// Hosts the game and supplies what Safari would normally provide:
/// dialogs, mic permission, file downloads and external links.
final class WebViewController: UIViewController {
    private var webView: WKWebView!
    private var downloads: [ObjectIdentifier: URL] = [:]
    /// Lets the opening animation know the game is ready to show. Called once.
    var onFirstLoad: (() -> Void)?

    override func viewDidLoad() {
        super.viewDidLoad()

        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(BundleSchemeHandler(), forURLScheme: BundleSchemeHandler.scheme)
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        configuration.userContentController.addUserScript(
            WKUserScript(source: PageScript.source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        configuration.userContentController.addScriptMessageHandler(SignIn(), contentWorld: .page, name: SignIn.name)
        configuration.userContentController.addScriptMessageHandler(Reminder.shared, contentWorld: .page, name: Reminder.name)

        configuration.userContentController.add(self, name: "awake")

        webView = WKWebView(frame: view.bounds, configuration: configuration)
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.isOpaque = false
        let night = UIColor(named: "LaunchBackground")
        webView.backgroundColor = night
        webView.scrollView.backgroundColor = night
        webView.underPageBackgroundColor = night
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        #if DEBUG
        webView.isInspectable = true  // Safari > Develop menu on the Mac
        #endif
        view.addSubview(webView)
        webView.load(URLRequest(url: BundleSchemeHandler.startURL))
        keepAwake()
    }

    /// Both hands are on the guitar, so the screen stays on for ten minutes after the last touch.
    private func keepAwake() {
        UIApplication.shared.isIdleTimerDisabled = true
        NSObject.cancelPreviousPerformRequests(withTarget: self, selector: #selector(letSleep), object: nil)
        perform(#selector(letSleep), with: nil, afterDelay: 600)
    }

    @objc private func letSleep() {
        UIApplication.shared.isIdleTimerDisabled = false
    }

    private func openOutside(_ url: URL) {
        guard ["http", "https", "mailto"].contains(url.scheme?.lowercased() ?? "") else { return }
        UIApplication.shared.open(url)
    }

    /// The controller that can present right now (a sheet may already be up).
    private var presenter: UIViewController {
        var top: UIViewController = self
        while let next = top.presentedViewController, !next.isBeingDismissed { top = next }
        return top
    }
}

// MARK: - Navigation

extension WebViewController: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
        // <a download> links: "Save progress to file" and the practice calendar event.
        if navigationAction.shouldPerformDownload { return .download }
        guard let url = navigationAction.request.url else { return .cancel }
        if navigationAction.targetFrame?.isMainFrame == true,
           url.scheme != BundleSchemeHandler.scheme {
            openOutside(url)
            return .cancel
        }
        return .allow
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        Reminder.shared.openPractice = { [weak webView] in webView?.evaluateJavaScript("location.hash='warmup'") }
        // Give the page a moment to lay out its first frame before the intro fades.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { [weak self] in
            self?.onFirstLoad?()
            self?.onFirstLoad = nil
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: any Error) {
        onFirstLoad?()
        onFirstLoad = nil
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: any Error) {
        onFirstLoad?()
        onFirstLoad = nil
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        Reminder.shared.openPractice = nil  // until the page is back
        // iOS can end the page's process, often while the app is in the background.
        // Reload the same URL so the player comes back to the screen they were on.
        if webView.url != nil {
            webView.reload()
        } else {
            webView.load(URLRequest(url: BundleSchemeHandler.startURL))
        }
    }
}

// MARK: - Messages from the page

extension WebViewController: WKScriptMessageHandler {
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "awake" { keepAwake() }
    }
}

// MARK: - Downloads

extension WebViewController: WKDownloadDelegate {
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String) async -> URL? {
        let folder = FileManager.default.temporaryDirectory
            .appendingPathComponent(UUID().uuidString, isDirectory: true)
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        } catch {
            return nil
        }
        let file = folder.appendingPathComponent(suggestedFilename)
        downloads[ObjectIdentifier(download)] = file
        return file
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let file = downloads.removeValue(forKey: ObjectIdentifier(download)) else { return }
        // The share sheet lets the player pick "Save to Files", AirDrop, and so on.
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        // The share sheet has made its copy by the time it closes, so remove ours from tmp.
        sheet.completionWithItemsHandler = { _, _, _, _ in
            try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
        }
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        sheet.popoverPresentationController?.permittedArrowDirections = []
        presenter.present(sheet, animated: true)
    }

    func download(_ download: WKDownload, didFailWithError error: any Error, resumeData: Data?) {
        guard let file = downloads.removeValue(forKey: ObjectIdentifier(download)) else { return }
        try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
    }
}

// MARK: - Dialogs, mic permission, new windows

extension WebViewController: WKUIDelegate {
    /// target="_blank" links and window.open (source code, feedback) open in Safari.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url { openOutside(url) }
        return nil
    }

    /// iOS still shows its own microphone prompt once. This skips a second prompt from the web view.
    func webView(_ webView: WKWebView, decideMediaCapturePermissionsFor origin: WKSecurityOrigin,
                 initiatedBy frame: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision {
        let isGame = origin.protocol == BundleSchemeHandler.scheme && origin.host == BundleSchemeHandler.host
        return isGame && type == .microphone ? .grant : .deny
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo) async {
        await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
            let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in done.resume() })
            presenter.present(alert, animated: true)
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo) async -> Bool {
        await withCheckedContinuation { (done: CheckedContinuation<Bool, Never>) in
            let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in done.resume(returning: false) })
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in done.resume(returning: true) })
            presenter.present(alert, animated: true)
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String,
                 defaultText: String?, initiatedByFrame frame: WKFrameInfo) async -> String? {
        await withCheckedContinuation { (done: CheckedContinuation<String?, Never>) in
            let alert = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
            alert.addTextField { $0.text = defaultText }
            alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in done.resume(returning: nil) })
            alert.addAction(UIAlertAction(title: "OK", style: .default) { [weak alert] _ in
                done.resume(returning: alert?.textFields?.first?.text ?? "")
            })
            presenter.present(alert, animated: true)
        }
    }
}
