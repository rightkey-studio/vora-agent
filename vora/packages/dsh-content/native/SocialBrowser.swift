import AppKit
import WebKit

// One platform's connection window for 内容运营: a persistent system WebView that keeps the official site
// loaded so its own scripts sign requests. It stays off screen and out of the Dock; it is shown only to
// sign in or pass a security check. The Host drives it with one JSON object per line on stdin and reads
// replies and events on stdout. When stdin closes (the Host is gone) the process exits.
let wireProtocol = "dsh-social-browser/1"

func emit(_ body: [String: Any]) {
    var value = body
    value["protocol"] = wireProtocol
    guard let data = try? JSONSerialization.data(withJSONObject: value), var line = String(data: data, encoding: .utf8) else { return }
    line += "\n"
    FileHandle.standardOutput.write(Data(line.utf8))
}

func reply(_ id: Any?, value: Any = NSNull()) { emit(["id": id ?? NSNull(), "ok": true, "value": value]) }
func fail(_ id: Any?, _ message: String) { emit(["id": id ?? NSNull(), "ok": false, "error": message]) }

final class ConnectionWindow: NSWindow {
    var hidden = true
    // Closing only hides the window: the signed-in page has to stay alive for later reads.
    override func performClose(_ sender: Any?) { (delegate as? Browser)?.hide(reportClosed: true) }
    // macOS pulls a titled window back onto a screen whenever it is ordered in. While hidden the window must stay
    // where it was put, off every screen; once shown it behaves like any window.
    override func constrainFrameRect(_ frameRect: NSRect, to screen: NSScreen?) -> NSRect {
        hidden ? frameRect : super.constrainFrameRect(frameRect, to: screen)
    }
}

final class Browser: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate {
    let passiveTesting = ProcessInfo.processInfo.environment["DSH_SOCIAL_BROWSER_TEST_PASSIVE"] == "1"
    var window: ConnectionWindow?
    var web: WKWebView?
    var input: DispatchSourceRead?
    var buffered = Data()
    var pendingNavigation: Any?
    var shown = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.accessory)
        emit(["type": "hello", "pid": ProcessInfo.processInfo.processIdentifier])
        let source = DispatchSource.makeReadSource(fileDescriptor: FileHandle.standardInput.fileDescriptor, queue: .main)
        source.setEventHandler { [weak self] in self?.readInput() }
        source.resume()
        input = source
    }

    func readInput() {
        let chunk = FileHandle.standardInput.availableData
        if chunk.isEmpty { NSApp.terminate(nil); return }
        buffered.append(chunk)
        if buffered.count > 8 * 1024 * 1024 { NSApp.terminate(nil); return }
        while let newline = buffered.firstIndex(of: 0x0a) {
            let line = buffered[buffered.startIndex..<newline]
            buffered.removeSubrange(buffered.startIndex...newline)
            guard let object = try? JSONSerialization.jsonObject(with: line) as? [String: Any] else { continue }
            if !passiveTesting { handle(object) }
        }
    }

    func handle(_ command: [String: Any]) {
        let id = command["id"]
        switch command["op"] as? String {
        case "open": open(id, command)
        case "goto":
            guard let web, let text = command["url"] as? String, let url = URL(string: text), url.scheme == "https" else { fail(id, "invalid url"); return }
            pendingNavigation = id
            web.load(URLRequest(url: url))
        case "evaluate": evaluate(id, command)
        case "visible":
            setVisible(command["visible"] as? Bool == true)
            // Whether any part of the window is on a screen, so the Host can tell a hidden window is truly hidden.
            reply(id, value: ["onScreen": window.map { frame in NSScreen.screens.contains { $0.frame.intersects(frame.frame) } } ?? false])
        case "cookies": importCookies(id, command["cookies"] as? [[String: Any]] ?? [])
        case "clear": clear(id, command["store"] as? String)
        case "close": NSApp.terminate(nil)
        default: fail(id, "unknown operation")
        }
    }

    func store(_ text: String?) -> UUID? { text.flatMap(UUID.init(uuidString:)) }

    func open(_ id: Any?, _ command: [String: Any]) {
        guard web == nil else { fail(id, "already open"); return }
        guard let identifier = store(command["store"] as? String) else { fail(id, "invalid open"); return }
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = WKWebsiteDataStore(forIdentifier: identifier)
        // The default WebKit agent carries no Safari token; sites treat that as an unknown browser.
        configuration.applicationNameForUserAgent = command["userAgentSuffix"] as? String ?? ""
        let frame = NSRect(x: 0, y: 0, width: 480, height: 720)
        let window = ConnectionWindow(contentRect: frame.offsetBy(dx: -20000, dy: -20000), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = command["title"] as? String ?? ""
        window.isReleasedWhenClosed = false
        window.delegate = self
        let web = WKWebView(frame: frame, configuration: configuration)
        web.autoresizingMask = [.width, .height]
        web.navigationDelegate = self
        window.contentView = web
        self.window = window; self.web = web
        hide(reportClosed: false)
        // Nothing loads yet: saved cookies go in before the first request to the site.
        reply(id)
    }

    // Off screen but ordered in, so the page keeps running at full speed while nobody sees it.
    func hide(reportClosed: Bool) {
        guard let window else { return }
        window.hidden = true
        window.setFrameOrigin(NSPoint(x: -20000, y: -20000))
        window.orderFrontRegardless()
        if shown && reportClosed { emit(["type": "hidden"]) }
        shown = false
    }

    func setVisible(_ visible: Bool) {
        guard let window else { return }
        if !visible { hide(reportClosed: false); return }
        window.hidden = false
        window.center()
        NSApp.activate(ignoringOtherApps: true)
        window.makeKeyAndOrderFront(nil)
        shown = true
    }

    func evaluate(_ id: Any?, _ command: [String: Any]) {
        guard let web, let source = command["source"] as? String, let argument = command["argument"] as? String else { fail(id, "invalid evaluate"); return }
        let body = "const __value = await (" + source + ")(JSON.parse(__argument)); return JSON.stringify(__value === undefined ? null : __value)"
        web.callAsyncJavaScript(body, arguments: ["__argument": argument], in: nil, in: .page) { result in
            switch result {
            case .success(let value): reply(id, value: value as? String ?? "null")
            case .failure(let error):
                // The page's own exception text says what failed; the generic description does not.
                let info = (error as NSError).userInfo
                fail(id, info["WKJavaScriptExceptionMessage"] as? String ?? error.localizedDescription)
            }
        }
    }

    func importCookies(_ id: Any?, _ rows: [[String: Any]]) {
        guard let store = web?.configuration.websiteDataStore.httpCookieStore else { fail(id, "not open"); return }
        let group = DispatchGroup()
        var imported = 0
        for row in rows {
            guard let name = row["name"] as? String, let value = row["value"] as? String, let domain = row["domain"] as? String else { continue }
            var properties: [HTTPCookiePropertyKey: Any] = [.name: name, .value: value, .domain: domain, .path: row["path"] as? String ?? "/"]
            if row["secure"] as? Bool == true { properties[.secure] = "TRUE" }
            if row["httpOnly"] as? Bool == true { properties[HTTPCookiePropertyKey("HttpOnly")] = "TRUE" }
            if let expires = row["expires"] as? Double, expires > 0 { properties[.expires] = Date(timeIntervalSince1970: expires) }
            guard let cookie = HTTPCookie(properties: properties) else { continue }
            imported += 1
            group.enter()
            store.setCookie(cookie) { group.leave() }
        }
        group.notify(queue: .main) { reply(id, value: imported) }
    }

    // Empties the store of every kind of website data. The Host deletes its directory after this process
    // exits: WKWebsiteDataStore.remove(forIdentifier:) never completes in a process that opened no web view.
    func clear(_ id: Any?, _ text: String?) {
        guard let identifier = store(text) else { fail(id, "invalid store"); return }
        web?.removeFromSuperview(); web = nil
        window?.orderOut(nil); window = nil
        let target = WKWebsiteDataStore(forIdentifier: identifier)
        target.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast) { reply(id) }
    }

    func finishNavigation(error: Error?) {
        guard let id = pendingNavigation else { return }
        pendingNavigation = nil
        if let error { fail(id, error.localizedDescription) } else { reply(id, value: web?.url?.absoluteString ?? "") }
    }

    // Sites probe for other apps with custom schemes (bitbrowser:// and the like). Handing those to the
    // system makes macOS ask which app should open them, so anything but web content stops here.
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let scheme = navigationAction.request.url?.scheme?.lowercased() ?? ""
        if ["https", "http", "about", "data", "blob"].contains(scheme) { decisionHandler(.allow); return }
        emit(["type": "blocked", "scheme": scheme])
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) { emit(["type": "url", "url": webView.url?.absoluteString ?? ""]) }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        emit(["type": "url", "url": webView.url?.absoluteString ?? ""])
        finishNavigation(error: nil)
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { finishNavigation(error: error) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { finishNavigation(error: error) }
    // A crashed page cannot sign requests any more; the Host treats this connection as closed.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { emit(["type": "terminated"]); NSApp.terminate(nil) }
}

let application = NSApplication.shared
let browser = Browser()
application.delegate = browser
application.run()
