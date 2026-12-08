import AppKit
import WebKit

let wireProtocol = "companion/1"
func emit(_ body: [String: Any]) {
    var value = body
    value["protocol"] = wireProtocol
    if let data = try? JSONSerialization.data(withJSONObject: value), var line = String(data: data, encoding: .utf8) {
        line += "\n"
        FileHandle.standardOutput.write(Data(line.utf8))
    }
}
// The panel is larger than the character: the room above and beside it holds the bubble,
// tooltips and menus the page draws. That room is transparent and passes clicks through,
// and only the character's box (the panel without the room) is kept on the screen, with
// enough of the room above it for the bubble, which would otherwise cover the face.
let roomTop = 130.0
let roomSide = 420.0
let bubbleRoom = 90.0
final class FloatingPanel: NSPanel {
    var openMenu: (() -> Void)?
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
    // A right click on the character opens the page's own menu, the one its capsule opens.
    override func sendEvent(_ event: NSEvent) {
        if event.type == .rightMouseDown || (event.type == .leftMouseDown && event.modifierFlags.contains(.control)) {
            openMenu?()
            return
        }
        super.sendEvent(event)
    }
}
final class Companion: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    var panel: FloatingPanel!
    var web: WKWebView!
    var status: NSStatusItem!
    var timer: Timer?
    var input: DispatchSourceRead?
    var outsideClicks: Any?
    var allowedURL: URL?
    var rectangles: [CGRect] = []
    var dragOrigin: (mouse: NSPoint, frame: NSPoint)?
    var captured = false
    var fitPending = false
    var lastPointerSignature = ""
    var lastViewportSignature = ""
    var visible = false
    let passiveTesting = ProcessInfo.processInfo.environment["DSH_COMPANION_TEST_PASSIVE"] == "1"
    var snapshot: [String: Any] = [:]

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.accessory)
        panel = FloatingPanel(contentRect: NSRect(origin: .zero, size: panelSize(scale: 1)), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = false
        panel.level = .floating
        panel.isFloatingPanel = true
        panel.hidesOnDeactivate = false
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
        panel.ignoresMouseEvents = true
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.userContentController.add(self, name: "companion")
        web = WKWebView(frame: panel.contentView!.bounds, configuration: configuration)
        web.autoresizingMask = [.width, .height]
        web.setValue(false, forKey: "drawsBackground")
        web.navigationDelegate = self
        panel.contentView!.addSubview(web)
        status = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        status.button?.image = NSImage(systemSymbolName: "waveform.circle", accessibilityDescription: passiveTesting ? "DSH 语音助手（隔离测试）" : "DSH 语音助手")
        status.menu = assistantMenu()
        panel.openMenu = { [weak self] in self?.web.evaluateJavaScript("window.DSHCompanion?.menu()", completionHandler: nil) }
        // The panel is never key, so a click that lands in another application is the only word that the user
        // has turned away; the page closes what it had open.
        outsideClicks = NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown]) { [weak self] _ in
            self?.web.evaluateJavaScript("window.DSHCompanion?.dismiss()", completionHandler: nil)
        }
        NotificationCenter.default.addObserver(self, selector: #selector(screensChanged), name: NSApplication.didChangeScreenParametersNotification, object: nil)
        timer = Timer.scheduledTimer(withTimeInterval: 1.0 / 60.0, repeats: true) { [weak self] _ in self?.hitTest() }
        emit(["type": "hello"])
        listen()
    }
    // Each readable event is a short main-queue work item whose autoreleased buffers and decoded JSON objects are
    // drained by the run loop. A blocking loop inside a never-returning background block would retain them forever.
    func listen() {
        var pending = Data()
        var chunk = [UInt8](repeating: 0, count: 65536)
        let source = DispatchSource.makeReadSource(fileDescriptor: STDIN_FILENO, queue: .main)
        source.setEventHandler { [weak self] in
            guard let self else { return }
            let count = read(STDIN_FILENO, &chunk, chunk.count)
            if count == 0 { NSApp.terminate(nil); return }
            if count < 0 { if errno != EINTR { failure("Host 管道读取失败") }; return }
            pending.append(contentsOf: chunk[..<count])
            while let newline = pending.firstIndex(of: 10) {
                let line = pending.prefix(upTo: newline)
                pending.removeSubrange(...newline)
                guard line.count <= 1048576, let value = try? JSONSerialization.jsonObject(with: line) as? [String: Any], value["protocol"] as? String == wireProtocol else {
                    failure("Host 管道协议不匹配"); return
                }
                receive(value)
            }
            if pending.count > 1048576 { failure("Host 消息超过限制") }
        }
        source.resume()
        input = source
    }
    func receive(_ value: [String: Any]) {
        switch value["type"] as? String {
        case "initialize":
            guard let text = value["pageURL"] as? String, let url = URL(string: text), url.scheme == "http", url.host == "127.0.0.1", url.path == "/dsh-call-visual/assets/companion.html" else { failure("原生页面地址无效"); return }
            allowedURL = url
            lastPointerSignature = ""
            lastViewportSignature = ""
            restore(value["position"] as? [String: Any])
            var request = URLRequest(url: url)
            request.cachePolicy = .reloadIgnoringLocalCacheData
            web.load(request)
        case "snapshot":
            snapshot = value
            if let presentation = value["presentation"] as? [String: Any], let scale = presentation["appScale"] as? Double {
                let size = panelSize(scale: scale)
                // Content-size resizing keeps the toolbar center and bottom edge fixed. Defer the screen clamp until the
                // pointer is released so the toolbar-anchored scale slider stays still on screen while it is being dragged.
                if panel.frame.size != size {
                    let centerX = panel.frame.midX
                    panel.setFrame(NSRect(origin: NSPoint(x: centerX - size.width / 2, y: panel.frame.minY), size: size), display: true)
                    if NSEvent.pressedMouseButtons & 1 != 0 { fitPending = true } else { fitToScreen() }
                }
            }
            let next = value["visible"] as? Bool == true
            if visible != next {
                visible = next
                if next { panel.orderFrontRegardless() } else { panel.orderOut(nil); dragOrigin = nil; captured = false }
            }
            deliver(value)
        case "receipt": deliver(value)
        case "test":
            // The fixture capability is granted only by this process's owning input pipe.
            if value["action"] as? String == "terminate-page" { failure("隔离测试：WebKit 页面终止") }
            else if value["action"] as? String == "snapshot", let path = value["path"] as? String {
                let configuration = WKSnapshotConfiguration()
                web.takeSnapshot(with: configuration) { image, error in
                    if let image, let tiff = image.tiffRepresentation, let bitmap = NSBitmapImageRep(data: tiff), let data = bitmap.representation(using: .png, properties: [:]) {
                        do { try data.write(to: URL(fileURLWithPath: path)); emit(["type": "metrics", "value": ["screenshot": true]]) } catch { self.failure("截图写入失败") }
                    } else { self.failure(error?.localizedDescription ?? "截图失败") }
                }
            } else if let script = value["script"] as? String {
                web.evaluateJavaScript(script) { result, error in
                    emit(["type": "metrics", "value": ["testResult": result ?? NSNull(), "error": error?.localizedDescription ?? ""]])
                }
            }
        default: failure("Host 消息类型无效")
        }
    }
    func panelSize(scale: Double) -> NSSize {
        NSSize(width: max(260, 240 * scale + 20) + roomSide * 2, height: 300 * scale + 120 + roomTop)
    }
    // The character's box in screen coordinates.
    var body: NSRect {
        NSRect(x: panel.frame.minX + roomSide, y: panel.frame.minY, width: panel.frame.width - roomSide * 2, height: panel.frame.height - roomTop)
    }
    var homeScreen: NSScreen? {
        NSScreen.screens.max(by: { body.intersection($0.visibleFrame).width * body.intersection($0.visibleFrame).height < body.intersection($1.visibleFrame).width * body.intersection($1.visibleFrame).height })
    }
    // Tells the page its room and how much of the panel hangs over each edge of the screen,
    // so that what it floats there stays where it can be seen.
    func reportViewport() {
        guard let screen = homeScreen?.visibleFrame else { return }
        let frame = panel.frame
        let hidden = [frame.maxY - screen.maxY, frame.maxX - screen.maxX, screen.minY - frame.minY, screen.minX - frame.minX].map { Int(max(0, $0).rounded()) }
        let signature = "\(hidden)"
        if signature == lastViewportSignature { return }
        lastViewportSignature = signature
        web.evaluateJavaScript("window.DSHCompanion?.viewport(\(Int(roomTop)),\(Int(roomSide)),\(hidden[0]),\(hidden[1]),\(hidden[2]),\(hidden[3]))", completionHandler: nil)
    }
    func deliver(_ value: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: value), let text = String(data: data, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.DSHCompanion?.receive(" + text + ")", completionHandler: nil)
    }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let url = message.frameInfo.request.url, url.host == allowedURL?.host, url.port == allowedURL?.port, url.path == allowedURL?.path, let body = message.body as? [String: Any] else { return }
        switch body["type"] as? String {
        case "hit-region":
            guard let rows = body["rectangles"] as? [[Double]], rows.count <= 100000 else { return }
            rectangles = rows.compactMap { row in
                guard row.count == 4, row.allSatisfy({ $0.isFinite }), row[2] >= 0, row[3] >= 0 else { return nil }
                // DOM rectangles use a top-left origin; AppKit panel coordinates
                // use a bottom-left origin. Convert before hit testing so the
                // browser hover state and button clicks land on the same control.
                return CGRect(x: row[0], y: panel.frame.height - row[1] - row[3], width: row[2], height: row[3])
            }
            hitTest()
        case "drag":
            if body["active"] as? Bool == true, NSEvent.pressedMouseButtons & 1 != 0 {
                dragOrigin = (NSEvent.mouseLocation, panel.frame.origin); panel.ignoresMouseEvents = false
            } else { finishDrag() }
        case "control", "ui", "main", "ready", "metrics", "view": emit(body)
        case "visibility": if body["hidden"] as? Bool == true { hide() }
        default: break
        }
    }
    func hitTest() {
        if fitPending && NSEvent.pressedMouseButtons & 1 == 0 { fitPending = false; fitToScreen() }
        reportViewport()
        if passiveTesting { panel.ignoresMouseEvents = true; return }
        if let origin = dragOrigin {
            if NSEvent.pressedMouseButtons & 1 == 0 { finishDrag(); return }
            let mouse = NSEvent.mouseLocation
            panel.setFrameOrigin(NSPoint(x: origin.frame.x + mouse.x - origin.mouse.x, y: origin.frame.y + mouse.y - origin.mouse.y))
            return
        }
        if NSEvent.pressedMouseButtons & 1 == 0 { captured = false }
        else if !panel.ignoresMouseEvents { captured = true }
        if captured { panel.ignoresMouseEvents = false; return }
        let point = NSEvent.mouseLocation
        // The DOM rectangles were converted to the panel's bottom-left origin
        // when they arrived from WebKit. Keep the hit test in that same space.
        let local = CGPoint(x: point.x - panel.frame.minX, y: point.y - panel.frame.minY)
        // The pointer is on the companion when it is over the character's box or over anything the page made clickable.
        let inside = visible && (body.contains(point) || rectangles.contains(where: { $0.contains(local) }))
        let domPoint = CGPoint(x: local.x, y: panel.frame.height - local.y)
        let signature = "\(Int(domPoint.x.rounded())):\(Int(domPoint.y.rounded())):\(inside)"
        if signature != lastPointerSignature {
            lastPointerSignature = signature
            let locale = Locale(identifier: "en_US_POSIX")
            let x = String(format: "%.2f", locale: locale, domPoint.x)
            let y = String(format: "%.2f", locale: locale, domPoint.y)
            let active = inside ? "true" : "false"
            web.evaluateJavaScript("window.DSHCompanion?.pointer(\(x),\(y),\(active))", completionHandler: nil)
        }
        panel.ignoresMouseEvents = !visible || !rectangles.contains(where: { $0.contains(local) })
    }
    func finishDrag() {
        if dragOrigin != nil { dragOrigin = nil; fitToScreen(); savePosition() }
        hitTest()
    }
    func screenID(_ screen: NSScreen) -> String { String(describing: screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] ?? "") }
    func restore(_ position: [String: Any]?) {
        let screen = NSScreen.screens.first(where: { screenID($0) == position?["display"] as? String }) ?? NSScreen.main ?? NSScreen.screens.first!
        let frame = screen.visibleFrame
        // A stored position is the origin of the character's box.
        let point = NSPoint(x: position?["x"] as? Double ?? frame.maxX - body.width - 24, y: position?["y"] as? Double ?? frame.minY + 40)
        panel.setFrameOrigin(NSPoint(x: point.x - roomSide, y: point.y)); fitToScreen()
    }
    func fitToScreen() {
        guard let frame = homeScreen?.visibleFrame else { return }
        let box = body
        panel.setFrameOrigin(NSPoint(x: max(frame.minX, min(box.minX, frame.maxX - box.width)) - roomSide, y: max(frame.minY, min(box.minY, frame.maxY - box.height - bubbleRoom))))
    }
    func savePosition() {
        emit(["type": "position", "position": ["x": body.minX, "y": body.minY, "display": homeScreen.map(screenID) ?? ""]])
    }
    func assistantMenu() -> NSMenu {
        let menu = NSMenu()
        for (title, selector) in [("隐藏(可通过主会话恢复显示)", #selector(hide)), ("打开沉浸界面", #selector(openUI)), ("关闭语音", #selector(stopVoice))] {
            let item = NSMenuItem(title: title, action: selector, keyEquivalent: "")
            item.target = self; menu.addItem(item)
        }
        return menu
    }
    @objc func screensChanged() { fitToScreen(); savePosition() }
    @objc func hide() { emit(["type": "visibility", "hidden": true]) }
    @objc func openUI() { emit(["type": "ui"]) }
    @objc func stopVoice() {
        // Keep menu commands in the page's monotonic command sequence.
        web.evaluateJavaScript("window.DSHCompanion?.stop()", completionHandler: nil)
    }
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(navigationAction.request.url == allowedURL ? .allow : .cancel)
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { lastPointerSignature = ""; lastViewportSignature = "" }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { failure("原生页面加载失败：" + error.localizedDescription) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { failure("原生页面资源不可用：" + error.localizedDescription) }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { failure("WebKit 页面进程已终止") }
    func failure(_ reason: String) { emit(["type": "failed", "reason": reason]); NSApp.terminate(nil) }
    func applicationWillTerminate(_ notification: Notification) {
        timer?.invalidate(); input?.cancel(); NotificationCenter.default.removeObserver(self)
        if let outsideClicks { NSEvent.removeMonitor(outsideClicks) }
        web?.configuration.userContentController.removeScriptMessageHandler(forName: "companion")
        if let status { NSStatusBar.system.removeStatusItem(status) }
        panel?.close()
    }
}
let application = NSApplication.shared
let companion = Companion()
application.delegate = companion
application.run()
