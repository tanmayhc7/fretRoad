// fretRoad. Copyright (C) 2026 Tanmay Chandavarkar. GNU AGPL-3.0.
import AuthenticationServices
import CryptoKit
import WebKit

/// Runs Google and Apple sign-in for the page (js/cloud/cloud.js), which passes the result to Firebase.
/// Google refuses to run its sign-in inside a web view, so it opens in the system's sign-in window instead.
/// The page calls `webkit.messageHandlers.signIn.postMessage({provider, clientId})` and gets a promise back.
@MainActor
final class SignIn: NSObject, WKScriptMessageHandlerWithReply {
    static let name = "signIn"
    private weak var window: UIWindow?
    private var session: ASWebAuthenticationSession?
    private var appleReply: CheckedContinuation<ASAuthorizationAppleIDCredential, any Error>?

    enum Failure: Error { case badRequest, badAnswer }

    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) async -> (Any?, String?) {
        // Only the game itself may ask, never a frame inside it.
        let origin = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, origin.protocol == BundleSchemeHandler.scheme,
              origin.host == BundleSchemeHandler.host,
              let request = message.body as? [String: Any] else { return (nil, "Not allowed") }
        window = message.webView?.window
        do {
            if request["provider"] as? String == "apple" { return (try await apple(), nil) }
            return (try await google(clientID: request["clientId"] as? String ?? ""), nil)
        } catch let error as ASWebAuthenticationSessionError where error.code == .canceledLogin {
            return (["cancelled": true], nil)
        } catch let error as ASAuthorizationError where error.code == .canceled {
            return (["cancelled": true], nil)
        } catch {
            return (nil, "Sign-in failed")
        }
    }

    // MARK: Google: OAuth for installed apps, with PKCE and no client secret

    private func google(clientID: String) async throws -> [String: Any] {
        let suffix = ".apps.googleusercontent.com"
        guard clientID.hasSuffix(suffix) else { throw Failure.badRequest }
        let scheme = "com.googleusercontent.apps." + clientID.dropLast(suffix.count)
        let redirect = scheme + ":/oauth2redirect"
        let verifier = Self.random(), state = Self.random()

        var ask = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
        ask.queryItems = [
            .init(name: "client_id", value: clientID),
            .init(name: "redirect_uri", value: redirect),
            .init(name: "response_type", value: "code"),
            .init(name: "scope", value: "openid email"),
            .init(name: "code_challenge", value: Self.base64URL(Data(SHA256.hash(data: Data(verifier.utf8))))),
            .init(name: "code_challenge_method", value: "S256"),
            .init(name: "state", value: state),
            .init(name: "prompt", value: "select_account"),
        ]
        let answer = try await openWindow(ask.url!, scheme: scheme)
        let items = URLComponents(url: answer, resolvingAgainstBaseURL: false)?.queryItems ?? []
        func item(_ name: String) -> String? { items.first { $0.name == name }?.value }
        if item("error") == "access_denied" { return ["cancelled": true] }
        guard item("state") == state, let code = item("code") else { throw Failure.badAnswer }

        var form = URLComponents()
        form.queryItems = [
            .init(name: "client_id", value: clientID),
            .init(name: "code", value: code),
            .init(name: "code_verifier", value: verifier),
            .init(name: "grant_type", value: "authorization_code"),
            .init(name: "redirect_uri", value: redirect),
        ]
        var swap = URLRequest(url: URL(string: "https://oauth2.googleapis.com/token")!)
        swap.httpMethod = "POST"
        swap.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        // "+" means a space in a form body, and URLComponents leaves it alone.
        swap.httpBody = Data((form.percentEncodedQuery ?? "").replacingOccurrences(of: "+", with: "%2B").utf8)
        let (data, response) = try await URLSession.shared.data(for: swap)
        guard (response as? HTTPURLResponse)?.statusCode == 200,
              let tokens = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let idToken = tokens["id_token"] as? String else { throw Failure.badAnswer }
        return ["idToken": idToken, "accessToken": tokens["access_token"] as? String ?? ""]
    }

    private func openWindow(_ url: URL, scheme: String) async throws -> URL {
        defer { session = nil }
        return try await withCheckedThrowingContinuation { done in
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: scheme) { answer, error in
                if let answer { done.resume(returning: answer) } else { done.resume(throwing: error ?? Failure.badAnswer) }
            }
            session.presentationContextProvider = self
            self.session = session
            // When it cannot start, the completion handler above still reports the error.
            session.start()
        }
    }

    // MARK: Apple: needs the "Sign in with Apple" capability, so the page keeps its button hidden until then

    private func apple() async throws -> [String: Any] {
        guard appleReply == nil else { throw Failure.badRequest }
        let nonce = Self.random()
        let request = ASAuthorizationAppleIDProvider().createRequest()
        request.requestedScopes = [.email]
        request.nonce = SHA256.hash(data: Data(nonce.utf8)).map { String(format: "%02x", $0) }.joined()
        let controller = ASAuthorizationController(authorizationRequests: [request])
        controller.delegate = self
        controller.presentationContextProvider = self
        let credential = try await withCheckedThrowingContinuation { done in
            appleReply = done
            controller.performRequests()
        }
        guard let token = credential.identityToken.flatMap({ String(data: $0, encoding: .utf8) }) else { throw Failure.badAnswer }
        let code = credential.authorizationCode.flatMap { String(data: $0, encoding: .utf8) } ?? ""
        return ["idToken": token, "nonce": nonce, "code": code]
    }

    // MARK: Helpers

    private static func random() -> String {
        base64URL(SymmetricKey(size: .bits256).withUnsafeBytes { Data($0) })
    }

    private static func base64URL(_ data: Data) -> String {
        data.base64EncodedString().replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}

extension SignIn: ASAuthorizationControllerDelegate {
    func authorizationController(controller: ASAuthorizationController,
                                 didCompleteWithAuthorization authorization: ASAuthorization) {
        if let credential = authorization.credential as? ASAuthorizationAppleIDCredential {
            appleReply?.resume(returning: credential)
        } else {
            appleReply?.resume(throwing: Failure.badAnswer)
        }
        appleReply = nil
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: any Error) {
        appleReply?.resume(throwing: error)
        appleReply = nil
    }
}

extension SignIn: ASWebAuthenticationPresentationContextProviding, ASAuthorizationControllerPresentationContextProviding {
    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { window ?? ASPresentationAnchor() }
    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor { window ?? ASPresentationAnchor() }
}
