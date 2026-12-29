import Foundation
import Network

/// Finds the party laptop: either an address typed into the hidden settings, or the server's Bonjour
/// announcement (`_nyescan._tcp`, with its IP and port in the TXT record).
@MainActor
final class ServerFinder: ObservableObject {
    @Published private(set) var url: URL?
    @Published private(set) var discoveredName: String?
    @Published var manualAddress: String = UserDefaults.standard.string(forKey: "manualAddress") ?? "" {
        didSet { UserDefaults.standard.set(manualAddress, forKey: "manualAddress"); update() }
    }

    private var browser: NWBrowser?
    private var discovered: URL?

    init() { start(); update() }

    func start() {
        browser?.cancel()
        let b = NWBrowser(for: .bonjourWithTXTRecord(type: "_nyescan._tcp", domain: nil), using: .tcp)
        b.browseResultsChangedHandler = { [weak self] results, _ in
            Task { @MainActor in self?.handle(results) }
        }
        b.stateUpdateHandler = { [weak self] state in
            if case .failed = state { Task { @MainActor in try? await Task.sleep(nanoseconds: 3_000_000_000); self?.start() } }
        }
        b.start(queue: .main)
        browser = b
    }

    private func handle(_ results: Set<NWBrowser.Result>) {
        for r in results {
            guard case let .bonjour(txt) = r.metadata, let ip = txt["ip"], !ip.isEmpty else { continue }
            let port = txt["port"] ?? "8443", path = txt["path"] ?? "/scan"
            if case let .service(name, _, _, _) = r.endpoint { discoveredName = name }
            discovered = URL(string: "https://\(ip):\(port)\(path)?kiosk=1&camera=front")
            update()
            return
        }
    }

    private func update() {
        url = Self.url(fromManual: manualAddress) ?? discovered
    }

    /// "192.168.1.20", "192.168.1.20:8443" or a full https URL.
    static func url(fromManual text: String) -> URL? {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return nil }
        if t.hasPrefix("http") {
            guard var c = URLComponents(string: t) else { return nil }
            if c.path.isEmpty || c.path == "/" { c.path = "/scan" }
            if c.query == nil { c.query = "kiosk=1&camera=front" }
            return c.url
        }
        let hostPort = t.contains(":") ? t : "\(t):8443"
        return URL(string: "https://\(hostPort)/scan?kiosk=1&camera=front")
    }
}
