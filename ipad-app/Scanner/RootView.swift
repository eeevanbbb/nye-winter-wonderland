import SwiftUI

struct RootView: View {
    @StateObject private var finder = ServerFinder()
    @State private var connected = false
    @State private var reloadToken = 0
    @State private var showSettings = false

    var body: some View {
        ZStack(alignment: .topLeading) {
            Color(red: 0.03, green: 0.04, blue: 0.12).ignoresSafeArea()

            if let url = finder.url {
                ScanWebView(url: url, connected: $connected, reloadToken: reloadToken)
                    .ignoresSafeArea()
            }
            if finder.url == nil || !connected {
                waiting
            }

            // Hidden settings: press and hold the top-left corner for three seconds.
            Color.clear
                .frame(width: 90, height: 90)
                .contentShape(Rectangle())
                .onLongPressGesture(minimumDuration: 3) { showSettings = true }
        }
        .statusBarHidden(true)
        .persistentSystemOverlays(.hidden)
        .sheet(isPresented: $showSettings) { settings }
    }

    private var waiting: some View {
        VStack(spacing: 18) {
            Text("❄️").font(.system(size: 64))
            Text(finder.url == nil ? "Looking for the party laptop…" : "Connecting to the party laptop…")
                .font(.system(size: 30, weight: .medium, design: .rounded))
            Text("Make sure this iPad is on the same wifi as the laptop, and that the laptop is running npm start.")
                .font(.system(size: 17))
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .frame(maxWidth: 520)
            ProgressView().padding(.top, 6)
        }
        .foregroundStyle(.white)
        .padding(40)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(red: 0.03, green: 0.04, blue: 0.12))
        .ignoresSafeArea()
    }

    private var settings: some View {
        NavigationStack {
            Form {
                Section {
                    LabeledContent("Found on wifi", value: finder.discoveredName ?? "nothing yet")
                    LabeledContent("Showing", value: finder.url?.absoluteString ?? "—")
                }
                Section {
                    TextField("e.g. 192.168.1.20", text: $finder.manualAddress)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                } header: {
                    Text("Laptop address (optional)")
                } footer: {
                    Text("Leave this empty to find the laptop automatically. Otherwise type the address that npm start prints for the scan station.")
                }
                Section {
                    Button("Reload the scan page") { reloadToken += 1; showSettings = false }
                    Button("Search the wifi again") { finder.start() }
                }
                Section {
                    Text("To lock the iPad to this app for the party: Settings → Accessibility → Guided Access → on. Then open this app and triple-click the side (or Home) button.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("NYE Scanner")
            .toolbar { Button("Done") { showSettings = false } }
        }
    }
}
