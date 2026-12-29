import SwiftUI
import WebKit

/// The laptop's scan page, full screen. Grants it the camera, accepts the laptop's own (self-signed) HTTPS
/// certificate, and keeps retrying if the laptop can't be reached.
struct ScanWebView: UIViewRepresentable {
    let url: URL
    @Binding var connected: Bool
    var reloadToken: Int

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = context.coordinator
        web.uiDelegate = context.coordinator
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.isOpaque = false
        web.backgroundColor = UIColor(red: 0.03, green: 0.04, blue: 0.12, alpha: 1)
        context.coordinator.web = web
        context.coordinator.load(url)
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {
        let c = context.coordinator
        c.parent = self
        if c.currentURL != url || c.reloadToken != reloadToken {
            c.reloadToken = reloadToken
            c.load(url)
        }
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        var parent: ScanWebView
        weak var web: WKWebView?
        var currentURL: URL?
        var reloadToken = 0
        private var retry: Timer?

        init(_ parent: ScanWebView) { self.parent = parent; self.reloadToken = parent.reloadToken }

        func load(_ url: URL) {
            retry?.invalidate()
            currentURL = url
            web?.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 8))
        }

        private func scheduleRetry() {
            DispatchQueue.main.async { self.parent.connected = false }
            retry?.invalidate()
            retry = Timer.scheduledTimer(withTimeInterval: 3, repeats: false) { [weak self] _ in
                guard let self, let url = self.currentURL else { return }
                self.load(url)
            }
        }

        // The laptop makes its own certificate; trust it, but only for hosts on the local network.
        func webView(_ webView: WKWebView, didReceive challenge: URLAuthenticationChallenge,
                     completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) {
            let space = challenge.protectionSpace
            if space.authenticationMethod == NSURLAuthenticationMethodServerTrust, let trust = space.serverTrust,
               Self.isLocal(space.host) {
                completionHandler(.useCredential, URLCredential(trust: trust))
            } else {
                completionHandler(.performDefaultHandling, nil)
            }
        }

        static func isLocal(_ host: String) -> Bool {
            if host == "localhost" || host.hasSuffix(".local") { return true }
            let p = host.split(separator: ".").compactMap { Int($0) }
            guard p.count == 4 else { return false }
            return p[0] == 10 || p[0] == 127 || (p[0] == 192 && p[1] == 168) || (p[0] == 172 && (16...31).contains(p[1])) || (p[0] == 169 && p[1] == 254)
        }

        // Camera access for the page (the app itself asks the iPad's permission once).
        @available(iOS 15.0, *)
        func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                     initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                     decisionHandler: @escaping (WKPermissionDecision) -> Void) {
            decisionHandler(Self.isLocal(origin.host) ? .grant : .deny)
        }

        // Stay on the scan page: no wandering off to other links.
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            if let host = action.request.url?.host, !Self.isLocal(host) { decisionHandler(.cancel); return }
            decisionHandler(.allow)
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            DispatchQueue.main.async { self.parent.connected = true }
        }
        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { scheduleRetry() }
        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { scheduleRetry() }
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { scheduleRetry() }
    }
}
