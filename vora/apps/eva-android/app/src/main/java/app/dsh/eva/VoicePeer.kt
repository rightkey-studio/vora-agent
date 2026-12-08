package app.dsh.eva

import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.SystemClock
import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.*
import org.webrtc.*
import org.webrtc.audio.JavaAudioDeviceModule
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.math.sqrt

class VoicePeer(private val context: Context, ice: JsonObject, private val lost: () -> Unit) {
    private val negotiation = Mutex()
    private fun configuration(ice: JsonObject): PeerConnection.RTCConfiguration {
        val servers = ice.getValue("iceServers").jsonArray
        require(servers.size <= 4 && ice.number("ttlSeconds") in 1..3600)
        val values = servers.map { value ->
            val server = value.jsonObject
            val urls = server.getValue("urls").jsonArray.map { it.jsonPrimitive.content }
            require(urls.size in 1..4 && urls.all { it.startsWith("turn:") || it.startsWith("turns:") })
            PeerConnection.IceServer.builder(urls).setUsername(server.text("username")).setPassword(server.text("credential")).createIceServer()
        }
        return PeerConnection.RTCConfiguration(values).apply {
            sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
            iceTransportsType = when (ice.text("iceTransportPolicy")) { "relay" -> PeerConnection.IceTransportsType.RELAY; "all" -> PeerConnection.IceTransportsType.ALL; else -> error("INVALID_ICE_POLICY") }
        }
    }
    @Volatile var playbackLevel = 0.0
    @Volatile var playbackAt = 0L
    @Volatile private var recording = false
    @Volatile private var playing = true
    @Volatile private var closed = false
    private val manager = context.getSystemService(AudioManager::class.java)
    private val focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()).setOnAudioFocusChangeListener { if (it < 0 && recording) lost() }.build()
    private val module: JavaAudioDeviceModule
    private val factory: PeerConnectionFactory
    private val pc: PeerConnection
    private val transceiver: RtpTransceiver
    private val channel: DataChannel
    private var source: AudioSource? = null
    private var track: AudioTrack? = null
    private var previousMode: Int? = null
    private val chunks = Channel<JsonObject>(4)
    init {
        PeerConnectionFactory.initialize(PeerConnectionFactory.InitializationOptions.builder(context).createInitializationOptions())
        module = JavaAudioDeviceModule.builder(context).setUseHardwareAcousticEchoCanceler(true).setUseHardwareNoiseSuppressor(true).setPlaybackSamplesReadyCallback { audio ->
            if (!recording || !playing || closed || audio.audioFormat != android.media.AudioFormat.ENCODING_PCM_16BIT) { playbackLevel = 0.0; return@setPlaybackSamplesReadyCallback }
            val samples = ByteBuffer.wrap(audio.data).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
            var energy = 0.0; val count = samples.remaining()
            while (samples.hasRemaining()) { val value = samples.get() / 32768.0; energy += value * value }
            playbackLevel = sqrt(energy / count.coerceAtLeast(1)); playbackAt = SystemClock.elapsedRealtime()
        }.createAudioDeviceModule()
        factory = PeerConnectionFactory.builder().setAudioDeviceModule(module).createPeerConnectionFactory()
        pc = factory.createPeerConnection(configuration(ice), object : PeerConnection.Observer {
            override fun onSignalingChange(s: PeerConnection.SignalingState) {}
            override fun onIceConnectionChange(s: PeerConnection.IceConnectionState) {
                if (BuildConfig.DEBUG) android.util.Log.d("EvaVoice", "ICE $s")
                if (!closed && s in setOf(PeerConnection.IceConnectionState.FAILED, PeerConnection.IceConnectionState.DISCONNECTED)) lost()
            }
            override fun onIceConnectionReceivingChange(v: Boolean) {}
            override fun onIceGatheringChange(s: PeerConnection.IceGatheringState) {}
            override fun onIceCandidate(c: IceCandidate) {}
            override fun onIceCandidatesRemoved(c: Array<out IceCandidate>) {}
            override fun onAddStream(s: MediaStream) {}
            override fun onRemoveStream(s: MediaStream) {}
            override fun onDataChannel(c: DataChannel) { c.close() }
            override fun onRenegotiationNeeded() {}
            override fun onAddTrack(r: RtpReceiver, s: Array<out MediaStream>) {}
        }) ?: error("无法创建手机音频连接")
        pc.setAudioRecording(false)
        transceiver = pc.addTransceiver(MediaStreamTrack.MediaType.MEDIA_TYPE_AUDIO, RtpTransceiver.RtpTransceiverInit(RtpTransceiver.RtpTransceiverDirection.RECV_ONLY))
        channel = pc.createDataChannel("eva", DataChannel.Init())
        channel.registerObserver(object : DataChannel.Observer {
            override fun onBufferedAmountChange(previous: Long) {}
            override fun onStateChange() { if (!closed && channel.state() == DataChannel.State.CLOSED) chunks.close() }
            override fun onMessage(buffer: DataChannel.Buffer) {
                try {
                    require(!buffer.binary && buffer.data.remaining() <= 48000)
                    val bytes = ByteArray(buffer.data.remaining()); buffer.data.get(bytes)
                    check(chunks.trySend(Json.parseToJsonElement(bytes.toString(Charsets.UTF_8)).jsonObject).isSuccess)
                } catch (_: Exception) { lost() }
            }
        })
    }
    private open class Observer : SdpObserver {
        override fun onCreateSuccess(s: SessionDescription) {}
        override fun onSetSuccess() {}
        override fun onCreateFailure(s: String) {}
        override fun onSetFailure(s: String) {}
    }
    suspend fun negotiate(ice: JsonObject? = null, startMicrophone: Boolean = false, exchange: suspend (String) -> String) = negotiation.withLock {
        if (ice != null) { check(pc.setConfiguration(configuration(ice))); pc.restartIce() }
        if (startMicrophone) startMicrophone()
        answer(exchange(offer()))
    }
    internal suspend fun route(): Pair<String?, String?> = suspendCancellableCoroutine { result ->
        pc.getStats { report ->
            val transport = report.statsMap.values.firstOrNull { it.type == "transport" && it.members.containsKey("selectedCandidatePairId") }
            val pair = report.statsMap[transport?.members?.get("selectedCandidatePairId") as? String]
            val local = report.statsMap[pair?.members?.get("localCandidateId") as? String]
            val remote = report.statsMap[pair?.members?.get("remoteCandidateId") as? String]
            if (result.isActive) result.resume(Pair(local?.members?.get("candidateType") as? String, remote?.members?.get("candidateType") as? String))
        }
    }
    suspend fun offer(): String = withTimeout(10000) {
        val offer = suspendCancellableCoroutine<SessionDescription> { c -> pc.createOffer(object : Observer() {
            override fun onCreateSuccess(s: SessionDescription) { if (c.isActive) c.resume(s) }
            override fun onCreateFailure(s: String) { if (c.isActive) c.resumeWithException(IllegalStateException("无法创建音频连接")) }
        }, MediaConstraints()) }
        suspendCancellableCoroutine<Unit> { c -> pc.setLocalDescription(object : Observer() {
            override fun onSetSuccess() { if (c.isActive) c.resume(Unit) }
            override fun onSetFailure(s: String) { if (c.isActive) c.resumeWithException(IllegalStateException("无法配置音频连接")) }
        }, offer) }
        val gatherUntil = SystemClock.elapsedRealtime() + 5000
        while (SystemClock.elapsedRealtime() < gatherUntil && (pc.iceGatheringState() != PeerConnection.IceGatheringState.COMPLETE || !pc.localDescription.description.contains("a=candidate:"))) delay(25)
        check(!closed && pc.localDescription.description.contains("a=candidate:")) { "无法取得媒体连接地址" }
        pc.localDescription.description
    }
    suspend fun answer(sdp: String) = withTimeout(10000) {
        suspendCancellableCoroutine<Unit> { c -> pc.setRemoteDescription(object : Observer() {
            override fun onSetSuccess() { if (c.isActive) c.resume(Unit) }
            override fun onSetFailure(s: String) { if (c.isActive) c.resumeWithException(IllegalStateException("电脑音频连接无效")) }
        }, SessionDescription(SessionDescription.Type.ANSWER, sdp)) }
    }
    fun startMicrophone() {
        check(!closed && !recording)
        check(manager.requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED) { "音频正在被其他应用使用" }
        context.startForegroundService(Intent(context, VoiceService::class.java))
        previousMode = manager.mode
        manager.mode = AudioManager.MODE_IN_COMMUNICATION
        source = factory.createAudioSource(MediaConstraints())
        track = factory.createAudioTrack("eva-microphone", source)
        transceiver.sender.setTrack(track, false)
        transceiver.direction = RtpTransceiver.RtpTransceiverDirection.SEND_RECV
        recording = true; pc.setAudioRecording(true)
    }
    suspend fun chunk(path: String, offset: Int): ByteArray = withTimeout(15000) {
        while (channel.state() != DataChannel.State.OPEN) { check(!closed); delay(25) }
        check(channel.send(DataChannel.Buffer(ByteBuffer.wrap(obj("type" to "asset", "path" to path, "offset" to offset).toString().toByteArray()), false)))
        val reply = chunks.receive()
        require(reply.text("type") == "asset" && reply.text("path") == path && reply.number("offset") == offset.toLong())
        android.util.Base64.decode(reply.text("data"), android.util.Base64.NO_WRAP).also { require(it.isNotEmpty() && it.size <= 32768) }
    }
    fun silence() { playing = false; playbackLevel = 0.0; if (!closed) pc.setAudioPlayout(false) }
    fun unmute() { if (!closed) { playing = true; pc.setAudioPlayout(true) } }
    fun close() {
        if (closed) return
        closed = true; recording = false; playbackLevel = 0.0; chunks.close()
        pc.setAudioRecording(false); pc.setAudioPlayout(false)
        channel.unregisterObserver(); channel.close(); channel.dispose()
        pc.close(); pc.dispose(); track?.dispose(); source?.dispose(); factory.dispose(); module.release()
        manager.abandonAudioFocusRequest(focus); previousMode?.let { manager.mode = it }; previousMode = null
        context.stopService(Intent(context, VoiceService::class.java))
    }
}
