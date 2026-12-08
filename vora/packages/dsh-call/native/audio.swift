import Foundation
import AVFoundation
import CoreAudio
import AudioToolbox

let output = DispatchQueue(label: "dsh.audio.output")
let outputLock = NSLock()
var pendingFrames = 0
func emit(_ value: [String: Any], frame: Bool = false) {
    if frame {
        outputLock.lock()
        if pendingFrames >= 25 { outputLock.unlock(); return }
        pendingFrames += 1
        outputLock.unlock()
    }
    output.async {
        defer { if frame { outputLock.lock(); pendingFrames -= 1; outputLock.unlock() } }
        if let data = try? JSONSerialization.data(withJSONObject: value) {
            do { try FileHandle.standardOutput.write(contentsOf: data + Data([10])) }
            catch { exit(0) }
        }
    }
}
func property(_ device: AudioObjectID, _ selector: AudioObjectPropertySelector, scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> String {
    var address = AudioObjectPropertyAddress(mSelector: selector, mScope: scope, mElement: kAudioObjectPropertyElementMain)
    var value: Unmanaged<CFString>?
    var size = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
    guard AudioObjectGetPropertyData(device, &address, 0, nil, &size, &value) == noErr else { return "" }
    return value?.takeRetainedValue() as String? ?? ""
}
func nominalSampleRate(_ device: AudioObjectID) -> Double {
    var address = AudioObjectPropertyAddress(mSelector: kAudioDevicePropertyNominalSampleRate, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
    var value: Float64 = 0
    var size = UInt32(MemoryLayout<Float64>.size)
    guard AudioObjectGetPropertyData(device, &address, 0, nil, &size, &value) == noErr, value.isFinite else { return 0 }
    return value
}
func inputDevices() -> [(AudioObjectID, String, String)] {
    var address = AudioObjectPropertyAddress(mSelector: kAudioHardwarePropertyDevices, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
    var size: UInt32 = 0
    guard AudioObjectGetPropertyDataSize(AudioObjectID(kAudioObjectSystemObject), &address, 0, nil, &size) == noErr else { return [] }
    var ids = [AudioObjectID](repeating: 0, count: Int(size) / MemoryLayout<AudioObjectID>.size)
    guard AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &address, 0, nil, &size, &ids) == noErr else { return [] }
    return ids.compactMap { id in
        var streams = AudioObjectPropertyAddress(mSelector: kAudioDevicePropertyStreams, mScope: kAudioDevicePropertyScopeInput, mElement: kAudioObjectPropertyElementMain)
        var bytes: UInt32 = 0
        guard AudioObjectGetPropertyDataSize(id, &streams, 0, nil, &bytes) == noErr, bytes > 0 else { return nil }
        return (id, property(id, kAudioDevicePropertyDeviceUID), property(id, kAudioObjectPropertyName))
    }
}
func defaultInput() -> AudioObjectID {
    var address = AudioObjectPropertyAddress(mSelector: kAudioHardwarePropertyDefaultInputDevice, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
    var id: AudioObjectID = 0, size = UInt32(MemoryLayout<AudioObjectID>.size)
    AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &address, 0, nil, &size, &id)
    return id
}

final class PlaybackMeter {
    private let lock = NSLock()
    private var epoch = 0
    private var resetAt: UInt64 = 0
    private var level = 0.0
    private var sampledAt = 0.0
    private var pending = false

    func reset(_ epoch: Int) {
        lock.lock(); defer { lock.unlock() }
        self.epoch = epoch; resetAt = mach_absolute_time(); level = 0; sampledAt = 0
    }
    func observe(_ buffer: AVAudioPCMBuffer, _ time: AVAudioTime) {
        guard time.isHostTimeValid, buffer.frameLength > 0, let channels = buffer.floatChannelData else { return }
        let count = Int(buffer.frameLength), channelCount = Int(buffer.format.channelCount)
        guard channelCount > 0, buffer.format.sampleRate > 0 else { return }
        var energy = 0.0
        for channel in 0..<channelCount {
            for index in 0..<count {
                let value = Double(channels[channel][index * buffer.stride])
                if value.isFinite { energy += value * value }
            }
        }
        // A visual sample may be dropped; the audio render thread must never wait for it.
        guard lock.try() else { return }
        defer { lock.unlock() }
        guard time.hostTime >= resetAt else { return }
        level = min(1, sqrt(energy / Double(count * channelCount)))
        let age = AVAudioTime.seconds(forHostTime: mach_absolute_time()) - AVAudioTime.seconds(forHostTime: time.hostTime) - Double(count) / buffer.format.sampleRate
        sampledAt = (Date().timeIntervalSince1970 - age) * 1000
    }
    func publish() {
        lock.lock()
        guard !pending else { lock.unlock(); return }
        let value: [String: Any] = ["type": "playback-meter", "epoch": epoch, "level": level, "time": sampledAt]
        pending = true; lock.unlock()
        // At most one meter record shares the existing serialized pipe; no PCM is copied.
        output.async { [self] in
            defer { lock.lock(); pending = false; lock.unlock() }
            if let data = try? JSONSerialization.data(withJSONObject: value) {
                try? FileHandle.standardOutput.write(contentsOf: data + Data([10]))
            }
        }
    }
}

final class AudioBridge {
    final class EchoProcessor {
        let state: OpaquePointer
        init() throws {
            guard let state = dsh_echo_create() else { throw NSError(domain: "无法启动回声消除", code: 1) }
            self.state = state
        }
        deinit { dsh_echo_destroy(state) }
    }
    var engine: AVAudioEngine?
    var player: AVAudioPlayerNode?
    var playbackGeneration = 0
    var captureGeneration = 0
    let captureLock = NSLock()
    var muted = false
    var inputMuted = false
    var requestedAudioPriority = "idle"
    var pendingPlaybackBuffers = 0
    var appliedAudioPriority: String?
    var inputUID = ""
    var sequence = 0
    var observer: NSObjectProtocol?
    let playbackMeter = PlaybackMeter()
    var meterEpoch = 0
    var meterTimer: DispatchSourceTimer?
    var meterInstalled = false
    var playbackFormat = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 24000, channels: 1, interleaved: false)!

    var audioPriorityMode: String {
        guard engine != nil else { return "idle" }
        if !muted && pendingPlaybackBuffers > 0 { return "speaking" }
        return requestedAudioPriority == "listening" && !inputMuted ? "listening" : "idle"
    }
    func audioPriorityState() -> [String: Any] {
        let mode = audioPriorityMode
        var state: [String: Any] = ["mode": mode, "supported": false, "applied": false]
        if let input = engine?.inputNode, !input.isVoiceProcessingEnabled {
            return ["mode": mode, "supported": true, "applied": mode == "idle" && engine?.isRunning == true,
                    "voiceProcessing": false, "advanced": false, "duckingLevel": 0]
        }
        if #available(macOS 14.0, *), let input = engine?.inputNode, input.isVoiceProcessingEnabled {
            let configuration = input.voiceProcessingOtherAudioDuckingConfiguration
            let advanced = configuration.enableAdvancedDucking.boolValue
            state["supported"] = true
            state["voiceProcessing"] = true
            state["advanced"] = advanced
            state["duckingLevel"] = configuration.duckingLevel.rawValue
            state["applied"] = mode != "idle" && advanced == (mode == "listening") && configuration.duckingLevel == .max
        }
        return state
    }
    func applyAudioPriority(force: Bool = false, publish: Bool = true) {
        let mode = audioPriorityMode
        guard force || mode != appliedAudioPriority else { return }
        if #available(macOS 14.0, *), let input = engine?.inputNode, input.isVoiceProcessingEnabled {
            input.voiceProcessingOtherAudioDuckingConfiguration = .init(enableAdvancedDucking: ObjCBool(mode == "listening"), duckingLevel: mode == "idle" ? .min : .max)
        }
        let state = audioPriorityState()
        appliedAudioPriority = state["applied"] as? Bool == true ? mode : nil
        if publish { emit(["type": "audio-priority", "priority": state]) }
    }
    func configureProcessing(_ enabled: Bool) throws {
        // A local strong engine reference keeps the old VPIO alive until after
        // start() creates its replacement; its delayed teardown can stop USB capture.
        guard engine != nil, engine?.inputNode.isVoiceProcessingEnabled != enabled else { return }
        guard pendingPlaybackBuffers == 0 else { throw NSError(domain: "播放尚未结束，不能切换音频采集方式", code: 1) }
        try start(inputUID, processing: enabled, event: "capture-configured")
    }
    func reconcileAudioPriority() throws {
        if pendingPlaybackBuffers == 0 { try configureProcessing(audioPriorityMode != "idle") }
        applyAudioPriority(force: true)
    }
    func start(_ uid: String, processing: Bool, event: String = "ready") throws {
        stop()
        let devices = inputDevices()
        let device = uid.isEmpty ? defaultInput() : devices.first(where: { $0.1 == uid })?.0 ?? 0
        guard device != 0 else { throw NSError(domain: "所选麦克风不可用", code: 1) }
        let e = AVAudioEngine(), p = AVAudioPlayerNode()
        let input = e.inputNode
        let echo = try EchoProcessor()
        if processing {
            try input.setVoiceProcessingEnabled(true)
            // Keep native routing/ducking; one AEC owns capture to avoid two adaptive filters.
            input.isVoiceProcessingBypassed = true
            input.isVoiceProcessingAGCEnabled = false
        }
        if #available(macOS 14.0, *), processing {
            input.voiceProcessingOtherAudioDuckingConfiguration = .init(enableAdvancedDucking: false, duckingLevel: .min)
        }
        guard let unit = input.audioUnit else { throw NSError(domain: "麦克风音频单元不可用", code: 1) }
        // Resolve and bind even the system-default preference. After VPIO teardown,
        // AVAudioEngine can otherwise inherit its temporary aggregate device.
        var selected = device
        let selectionResult = AudioUnitSetProperty(unit, kAudioOutputUnitProperty_CurrentDevice, kAudioUnitScope_Global, processing ? 1 : 0, &selected, UInt32(MemoryLayout.size(ofValue: selected)))
        guard selectionResult == noErr else { throw NSError(domain: "无法选择麦克风", code: Int(selectionResult)) }
        if processing { input.isVoiceProcessingInputMuted = inputMuted }
        if processing {
            e.attach(p)
            e.connect(p, to: e.mainMixerNode, format: playbackFormat)
            p.volume = muted ? 0 : 1
        }
        // VPIO exposes a valid client format before its hardware scope is ready.
        // Raw AUHAL is the reverse after device selection: its client format can
        // still describe the old aggregate device, so use the hardware input.
        let sourceFormat = processing ? input.outputFormat(forBus: 0) : input.inputFormat(forBus: 0)
        guard sourceFormat.sampleRate > 0, sourceFormat.channelCount > 0,
              let format = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: sourceFormat.sampleRate, channels: processing ? 1 : sourceFormat.channelCount, interleaved: false) else { throw NSError(domain: "麦克风音频格式不可用", code: 1) }
        if processing { e.connect(e.mainMixerNode, to: e.outputNode, format: format) }
        guard let target = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 16000, channels: 1, interleaved: false),
              let converter = AVAudioConverter(from: format, to: target) else { throw NSError(domain: "麦克风音频格式不可用", code: 1) }
        if processing {
            guard let renderConverter = AVAudioConverter(from: format, to: target) else { throw NSError(domain: "无法建立回声参考", code: 1) }
            renderConverter.primeMethod = .none
            e.mainMixerNode.installTap(onBus: 0, bufferSize: AVAudioFrameCount(ceil(format.sampleRate * 0.01)), format: nil) { [weak self] buffer, time in
                self?.playbackMeter.observe(buffer, time)
                guard time.isHostTimeValid else { return }
                let capacity = AVAudioFrameCount(ceil(Double(buffer.frameLength) * 16000 / format.sampleRate) + 64)
                guard let converted = AVAudioPCMBuffer(pcmFormat: target, frameCapacity: capacity) else { return }
                var supplied = false, error: NSError?
                renderConverter.convert(to: converted, error: &error) { _, status in
                    if supplied { status.pointee = .noDataNow; return nil }
                    supplied = true; status.pointee = .haveData; return buffer
                }
                if error == nil, let values = converted.floatChannelData?[0] {
                    dsh_echo_render(echo.state, values, Int(converted.frameLength))
                }
            }
            meterInstalled = true
        }
        captureLock.lock(); captureGeneration += 1
        let generation = captureGeneration
        captureLock.unlock()
        converter.primeMethod = .none
        var samples = [Int16](); samples.reserveCapacity(320)
        var capture = [Float](); capture.reserveCapacity(160)
        var captureTime = 0.0
        // Converter output spans callback boundaries; advance its sample clock by
        // produced samples instead of relabeling every block with the next callback.
        var captureNextTime: Double?
        var sourceNextTime: Double?
        var captureDiscontinuous = false
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, time in
            guard let self = self else { return }
            self.captureLock.lock(); let current = generation == self.captureGeneration; self.captureLock.unlock()
            guard current, time.isHostTimeValid else { return }
            guard !captureDiscontinuous else { return }
            let sourceTime = AVAudioTime.seconds(forHostTime: time.hostTime)
            if let expected = sourceNextTime, abs(sourceTime - expected) > 0.1 {
                captureDiscontinuous = true
                emit(["type": "device-changed"]); return
            }
            sourceNextTime = sourceTime + Double(buffer.frameLength) / format.sampleRate
            let hostStart = captureNextTime ?? sourceTime
            let capacity = AVAudioFrameCount(ceil(Double(buffer.frameLength) * 16000 / format.sampleRate) + 64)
            guard let converted = AVAudioPCMBuffer(pcmFormat: target, frameCapacity: capacity) else { return }
            var supplied = false, error: NSError?
            converter.convert(to: converted, error: &error) { _, status in
                if supplied { status.pointee = .noDataNow; return nil }
                supplied = true; status.pointee = .haveData; return buffer
            }
            guard error == nil, let values = converted.floatChannelData?[0] else { return }
            captureNextTime = hostStart + Double(converted.frameLength) / 16000
            for i in 0..<Int(converted.frameLength) {
                let value = values[i].isFinite ? max(-1, min(1, values[i])) : 0
                if capture.isEmpty { captureTime = hostStart + Double(i) / 16000 }
                capture.append(value)
                if capture.count < 160 { continue }
                if processing { dsh_echo_capture(echo.state, &capture) }
                samples.append(contentsOf: capture.map { Int16(max(-1, min(1, $0)) * 32767) })
                capture.removeAll(keepingCapacity: true)
                if samples.count == 320 {
                    self.sequence += 1
                    let data = samples.withUnsafeBytes { Data($0) }
                    let level = sqrt(samples.reduce(0.0) { $0 + pow(Double($1) / 32768, 2) } / 320)
                    let capturedAt = Date().timeIntervalSince1970 - AVAudioTime.seconds(forHostTime: mach_absolute_time()) + captureTime + 0.01
                    emit(["type": "frame", "sequence": self.sequence, "time": capturedAt * 1000, "level": level, "audio": data.base64EncodedString()], frame: true)
                    samples.removeAll(keepingCapacity: true)
                }
            }
        }
        engine = e; player = processing ? p : nil
        var started = false
        defer { if !started { stop() } }
        applyAudioPriority(force: true, publish: false)
        try e.start(); player?.play()
        let captureFormat = input.outputFormat(forBus: 0)
        guard captureFormat.channelCount == format.channelCount, captureFormat.sampleRate == format.sampleRate else { throw NSError(domain: "麦克风未能建立请求的采集格式", code: 1) }
        var actualDevice: AudioObjectID = 0
        var deviceSize = UInt32(MemoryLayout.size(ofValue: actualDevice))
        let deviceResult = AudioUnitGetProperty(unit, kAudioOutputUnitProperty_CurrentDevice, kAudioUnitScope_Global, processing ? 1 : 0, &actualDevice, &deviceSize)
        guard deviceResult == noErr, actualDevice != 0, actualDevice == device else { throw NSError(domain: "实际输入设备与所选麦克风不一致", code: Int(deviceResult)) }
        let timer = DispatchSource.makeTimerSource(queue: .main)
        timer.schedule(deadline: .now(), repeating: .milliseconds(100), leeway: .milliseconds(10))
        var meterTicks = 0
        timer.setEventHandler { [weak self] in
            self?.playbackMeter.publish()
            meterTicks += 1
            if processing && meterTicks % 10 == 0 {
                var erle = 0.0, delay: Int32 = 0
                dsh_echo_metrics(echo.state, &erle, &delay)
                emit(["type": "echo-metrics", "engine": "webrtc-aec3", "delayMs": delay, "returnLossEnhancement": erle])
            }
        }
        meterTimer = timer; timer.resume()
        observer = NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: e, queue: .main) { [weak self, weak e] _ in
            guard let self, let e, self.engine === e else { return }
            // VPIO teardown also notifies the replacement engine while it is
            // already running. Restart only if capture stopped or its route changed.
            let preferred = self.inputUID.isEmpty ? defaultInput() : device
            if !e.isRunning || preferred != device { emit(["type": "device-changed"]) }
        }
        started = true
        inputUID = uid
        applyAudioPriority(force: true, publish: false)
        emit(["type": event, "microphone": property(actualDevice, kAudioObjectPropertyName), "deviceId": property(actualDevice, kAudioDevicePropertyDeviceUID), "hardwareSampleRate": nominalSampleRate(actualDevice), "captureSampleRate": captureFormat.sampleRate, "captureChannels": captureFormat.channelCount, "echoCancellation": processing, "echoCancellationEngine": processing ? "webrtc-aec3" : "none", "playbackMeterSupported": true, "audioPriority": audioPriorityState()])
    }
    func play(_ command: [String: Any]) throws {
        guard let id = command["id"] as? Int, let encoded = command["audio"] as? String,
              let data = Data(base64Encoded: encoded), !data.isEmpty, data.count % 4 == 0, data.count <= 960000,
              let buffer = AVAudioPCMBuffer(pcmFormat: playbackFormat, frameCapacity: AVAudioFrameCount(data.count / 4)) else { throw NSError(domain: "播放音频格式错误", code: 1) }
        buffer.frameLength = buffer.frameCapacity
        let count = Int(buffer.frameLength)
        for i in 0..<count {
            let value = data.withUnsafeBytes { $0.loadUnaligned(fromByteOffset: i * 4, as: Float.self) }
            guard value.isFinite else { throw NSError(domain: "播放音频采样无效", code: 1) }
            buffer.floatChannelData![0][i] = max(-1, min(1, value))
        }
        try configureProcessing(true)
        guard let p = player else { throw NSError(domain: "播放引擎不可用", code: 1) }
        let generation = playbackGeneration
        pendingPlaybackBuffers += 1
        applyAudioPriority()
        p.scheduleBuffer(buffer, completionCallbackType: .dataPlayedBack) { [weak self] _ in
            DispatchQueue.main.async {
                guard let self = self, generation == self.playbackGeneration else { return }
                self.pendingPlaybackBuffers -= 1
                do { try self.reconcileAudioPriority() }
                catch { emit(["type": "error", "message": error.localizedDescription]); return }
                emit(["type": "played", "id": id])
            }
        }
    }
    func clear() throws {
        playbackGeneration += 1; pendingPlaybackBuffers = 0
        playbackMeter.reset(meterEpoch); player?.stop()
        if engine?.isRunning == true { player?.play() }
        try reconcileAudioPriority()
    }
    func stop() {
        captureLock.lock(); captureGeneration += 1; captureLock.unlock()
        playbackGeneration += 1
        pendingPlaybackBuffers = 0; appliedAudioPriority = nil
        playbackMeter.reset(meterEpoch); meterTimer?.cancel(); meterTimer = nil
        if let observer = observer { NotificationCenter.default.removeObserver(observer) }; observer = nil
        player?.stop(); engine?.inputNode.removeTap(onBus: 0)
        if meterInstalled { engine?.mainMixerNode.removeTap(onBus: 0); meterInstalled = false }
        engine?.stop()
        player = nil; engine = nil
    }
    func command(_ value: [String: Any]) {
        do {
            if let epoch = value["meterEpoch"] as? Int, epoch >= meterEpoch {
                meterEpoch = epoch; playbackMeter.reset(epoch)
            }
            switch value["type"] as? String {
            case "start":
                let outputRate = value["outputSampleRate"] as? Int ?? 24000
                guard [24000, 48000].contains(outputRate) else { throw NSError(domain: "播放采样率无效", code: 1) }
                playbackFormat = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: Double(outputRate), channels: 1, interleaved: false)!
                if let mode = value["audioPriority"] as? String {
                    guard ["idle", "listening", "speaking"].contains(mode) else { throw NSError(domain: "无效音频优先级", code: 1) }
                    requestedAudioPriority = mode
                }
                inputMuted = value["microphoneOff"] as? Bool ?? inputMuted
                muted = value["outputMuted"] as? Bool ?? muted
                try start(value["deviceId"] as? String ?? "", processing: requestedAudioPriority == "listening" && !inputMuted)
            case "audio-priority":
                guard let mode = value["mode"] as? String, ["idle", "listening", "speaking"].contains(mode) else { throw NSError(domain: "无效音频优先级", code: 1) }
                requestedAudioPriority = mode; try reconcileAudioPriority()
            case "play": try play(value)
            case "clear": try clear()
            case "mute": muted = value["muted"] as? Bool ?? false; player?.volume = muted ? 0 : 1; applyAudioPriority()
            case "microphone":
                inputMuted = value["off"] as? Bool ?? false
                if engine?.inputNode.isVoiceProcessingEnabled == true { engine?.inputNode.isVoiceProcessingInputMuted = inputMuted }
                try reconcileAudioPriority(); emit(["type": "microphone", "off": inputMuted])
            case "stop": stop(); exit(0)
            default: throw NSError(domain: "未知音频操作", code: 1)
            }
        } catch { emit(["type": "error", "message": error.localizedDescription]) }
    }
}
if CommandLine.arguments.contains("--devices") {
    let devices = inputDevices().map { ["deviceId": $0.1, "label": $0.2] }
    let data = try JSONSerialization.data(withJSONObject: devices)
    FileHandle.standardOutput.write(data + Data([10])); exit(0)
}
let bridge = AudioBridge()
func readCommands() {
    DispatchQueue.global().async {
        while let line = readLine() {
            guard line.utf8.count <= 1400000, let data = line.data(using: .utf8), let value = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { emit(["type": "error", "message": "音频指令格式错误"]); continue }
            DispatchQueue.main.async { bridge.command(value) }
        }
        DispatchQueue.main.async { bridge.stop(); exit(0) }
    }
}
switch AVCaptureDevice.authorizationStatus(for: .audio) {
case .authorized: readCommands()
case .notDetermined:
    AVCaptureDevice.requestAccess(for: .audio) { allowed in
        if allowed { readCommands() } else { emit(["type": "error", "message": "系统未授权麦克风，请在系统设置中允许运行 DSH 的应用使用麦克风"]); output.sync {}; exit(1) }
    }
default:
    emit(["type": "error", "message": "系统未授权麦克风，请在系统设置中允许运行 DSH 的应用使用麦克风"]); output.sync {}; exit(1)
}
RunLoop.main.run()
