package app.dsh.eva

import android.app.Application
import android.os.SystemClock
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.json.*
import okhttp3.*
import java.net.URI
import java.net.URLDecoder

class ConnectionModel(app: Application) : AndroidViewModel(app) {
    private val crypto = DeviceCrypto()
    private val vault = PairVault(app)
    private val mutable = MutableStateFlow("扫描电脑上的二维码")
    val status = mutable.asStateFlow()
    private val phaseMutable = MutableStateFlow<String?>(null)
    val pairingPhase = phaseMutable.asStateFlow()
    private var record: JsonObject? = null
    private var job: Job? = null
    private var api: RelayApi? = null
    private var socket: WebSocket? = null
    private var commandSender: ((String, JsonObject, CompletableDeferred<JsonObject>) -> Unit)? = null
    private var peer: VoicePeer? = null
    private var companionJob: Job? = null
    private var voiceJob: Job? = null
    private val companionMutable = MutableStateFlow(CompanionState())
    val companion = companionMutable.asStateFlow()
    private var generation = ""
    private suspend fun command(operation: String, payload: JsonObject = obj()): JsonObject {
        val result = CompletableDeferred<JsonObject>()
        (commandSender ?: error("电脑尚未连接"))(operation, payload, result)
        return try { withTimeout(20000) { result.await() } }
        finally { if (!result.isCompleted) result.cancel() }
    }
    private fun attachCompanion() {
        companionJob?.cancel()
        companionJob = viewModelScope.launch {
            try {
                suspend fun configuration() = api!!.call("media", obj("grantId" to record!!.text("grantId"))).jsonObject
                var ice = configuration()
                var renewAt = SystemClock.elapsedRealtime() + ice.number("ttlSeconds") * 500
                val media = VoicePeer(getApplication(), ice) { viewModelScope.launch { socket?.cancel() } }; peer = media
                lateinit var attached: JsonObject
                media.negotiate { offer -> command("companion/connect", obj("sdp" to offer)).also { attached = it }.text("sdp") }
                generation = attached.getValue("binding").jsonObject.text("generation")
                companionMutable.value = CompanionState(message = "正在同步 Vora 角色…")
                val character = CharacterFiles(getApplication()).download(media, attached.getValue("character").jsonObject)
                companionMutable.value = CompanionState(connected = true, character = character, message = "可以开始对话")
                while (isActive) {
                    if (SystemClock.elapsedRealtime() >= renewAt) {
                        ice = configuration()
                        media.negotiate(ice = ice) { offer -> command("companion/renew", obj("sdp" to offer)).text("sdp") }
                        renewAt = SystemClock.elapsedRealtime() + ice.number("ttlSeconds") * 500
                    }
                    val snapshot = command("companion/state")
                    val state = snapshot.getValue("state").jsonObject
                    companionMutable.value = companionMutable.value.copy(voice = state, message = state["error"]?.jsonPrimitive?.content?.takeIf { it.isNotEmpty() } ?: "可以开始对话")
                    delay(1000)
                }
            } catch (e: Exception) {
                currentCoroutineContext().ensureActive()
                if (BuildConfig.DEBUG) android.util.Log.w("EvaVoice", "${e.javaClass.simpleName}: ${e.message?.take(180)}")
                peer?.close(); peer = null; CharacterFiles(getApplication()).clear()
                companionMutable.value = CompanionState(message = e.message ?: "Vora 连接失败")
                socket?.cancel()
            }
        }
    }
    fun startVoice() {
        if (voiceJob?.isActive == true || companionMutable.value.voice["phase"]?.jsonPrimitive?.content == "active") return
        voiceJob = viewModelScope.launch {
        try {
            val media = peer ?: error("请等待 Vora 连接")
            companionMutable.value = companionMutable.value.copy(voice = obj("phase" to "preparing"), message = "正在接通语音…")
            lateinit var reply: JsonObject
            media.negotiate(startMicrophone = true) { offer -> command("voice/start", obj("sdp" to offer)).also { reply = it }.text("sdp") }
            companionMutable.value = companionMutable.value.copy(voice = reply.getValue("state").jsonObject)
        } catch (e: Exception) { currentCoroutineContext().ensureActive(); peer?.close(); peer = null; companionMutable.value = companionMutable.value.copy(connected = false, message = e.message ?: "无法开始对话") }
    } }
    fun stopVoice() { viewModelScope.launch {
        peer?.silence()
        try { command("voice/stop") } catch (_: Exception) {} finally { resume() }
    } }
    fun interruptVoice() { viewModelScope.launch {
        val media = peer ?: return@launch
        media.silence()
        try { command("voice/interrupt") }
        catch (e: Exception) { if (e is CancellationException) throw e; companionMutable.value = companionMutable.value.copy(message = e.message ?: "连接已断开") }
        finally { delay(250); media.unmute() }
    } }
    fun playback(): Double = peer?.let { if (SystemClock.elapsedRealtime() - it.playbackAt <= 500) it.playbackLevel else 0.0 } ?: 0.0
    internal suspend fun mediaRoute() = peer?.route()
    private fun detachCompanion() {
        commandSender = null; companionJob?.cancel(); companionJob = null; voiceJob?.cancel(); voiceJob = null
        peer?.close(); peer = null; generation = ""
        companionMutable.value = CompanionState()
        CharacterFiles(getApplication()).clear()
    }
    init {
        try { record = vault.read(); phaseMutable.value = record?.get("phase")?.jsonPrimitive?.content; if (record != null) resume() }
        catch (_: Exception) { mutable.value = "配对记录无法读取，请清除记录后重新扫码" }
    }
    private fun save(next: JsonObject) { vault.write(next); record = next; phaseMutable.value = next.text("phase") }
    fun scan(link: String) {
        try {
            require(record == null || record?.get("phase")?.jsonPrimitive?.content == "revoked") { "ALREADY_PAIRED" }
            val url = URI(link)
            require(BuildConfig.SERVICE_ORIGIN.isNotEmpty() && "${url.scheme}://${url.rawAuthority}" == BuildConfig.SERVICE_ORIGIN && url.path == "/pair" && url.query == null && url.userInfo == null)
            val pairs = (url.rawFragment ?: error("INVALID_LINK")).split('&').map { part -> part.split('=',limit=2).also { require(it.size==2) } }
            require(pairs.size==2 && pairs.map { it[0] }.toSet()==setOf("invite","secret"))
            val fields = pairs.associate { it[0] to URLDecoder.decode(it[1],"UTF-8") }
            require(Regex("[A-Za-z0-9_-]{16,128}").matches(fields.getValue("invite")) && Regex("[A-Za-z0-9_-]{43}").matches(fields.getValue("secret")))
            crypto.renewIdentity()
            save(obj("origin" to BuildConfig.SERVICE_ORIGIN,"invitationId" to fields.getValue("invite"),"secret" to fields.getValue("secret"),"phase" to "pending"))
            resume()
        } catch (_: Exception) { mutable.value = "无法使用此二维码，请扫描电脑上当前有效的二维码" }
    }
    fun resume() {
        detachCompanion()
        val previous=job;previous?.cancel(); socket?.cancel(); api?.close()
        if (record?.get("phase")?.jsonPrimitive?.content == "revoked") { mutable.value="设备授权已撤销，请重新扫码";return }
        if (record?.get("phase")?.jsonPrimitive?.content == "leaving") { forget(); return }
        job = viewModelScope.launch {
            previous?.join()
            var attempt=0
            while (isActive && record != null) {
                try {
                    establish()
                    attempt=0
                    connect()
                } catch (e: CancellationException) { throw e }
                catch (e: Exception) {
                    if (BuildConfig.DEBUG) android.util.Log.w("EvaConnection", "${e.javaClass.simpleName}:${e.message?.takeIf { Regex("[A-Z_]+").matches(it) } ?: "CONNECTION_FAILED"}")
                    if (e.message == "SERVICE_KEY_CHANGED") { mutable.value="服务身份发生变化，已停止连接";break }
                    if (e.message in setOf("DEVICE_REVOKED","INVITATION_CANCELED","INVITATION_EXPIRED","INVITATION_INVALID")) {
                        save(JsonObject(record!! + ("phase" to JsonPrimitive("revoked"))))
                        mutable.value="配对已失效，请重新扫码"
                        break
                    }
                    mutable.value="连接已断开，正在重连…"
                } finally { socket?.cancel(); socket=null }
                delay((500L shl attempt.coerceAtMost(5)).coerceAtMost(15000) + (0..300).random())
                attempt++
            }
        }
    }
    private suspend fun establish() {
        var saved=record ?: return
        require(saved.text("origin")==BuildConfig.SERVICE_ORIGIN)
        api?.close()
        val discovery=RelayApi(saved.text("origin"),crypto)
        val metadata=try { discovery.metadata() } finally { discovery.close() }
        require(metadata.text("serviceOrigin")==saved.text("origin") && metadata.text("protocol")=="eva-mobile/1")
        val key=trustedServiceKey(saved["serviceKey"]?.jsonObject,metadata,saved.text("origin"))
        saved=JsonObject(saved+("serviceKey" to key));save(saved)
        val client=RelayApi(saved.text("origin"),crypto,key) { next -> record?.let { save(JsonObject(it+("serviceKey" to next))) } };api=client
        if(saved.text("phase") in setOf("paired","leaving")) return
        mutable.value="正在配对电脑…"
        if(!saved.containsKey("invitation")) {
            val invitation=client.call("describe",obj("invitationId" to saved.text("invitationId"),"secret" to saved.text("secret"))).jsonObject
            require(invitation.text("invitationId")==saved.text("invitationId") && invitation.text("serviceOrigin")==saved.text("origin"))
            saved=JsonObject(saved+("invitation" to invitation));save(saved)
        }
        val invitation=saved.getValue("invitation").jsonObject
        val claim=crypto.sign("eva-claim+jws",obj("hostId" to invitation.text("hostId"),"serviceOrigin" to client.origin,"invitationId" to invitation.text("invitationId"),"epoch" to invitation.number("epoch"),"challenge" to invitation.text("challenge")))
        client.call("claim",obj("secret" to saved.text("secret"),"claim" to claim))
        while(currentCoroutineContext().isActive) {
            val result=client.call("result",obj("invitationId" to saved.text("invitationId"))).jsonObject
            if(result.text("state")=="completed") {
                val hostKey=invitation.getValue("hostPublicJwk").jsonObject
                require(DeviceCrypto.thumbprint(result.getValue("hostPublicJwk").jsonObject)==DeviceCrypto.thumbprint(hostKey))
                val grant=DeviceCrypto.verify(result.getValue("grant").jsonObject.text("hostGrant"),hostKey,"eva-grant+jws")
                require(grant.text("hostId")==invitation.text("hostId") && grant.text("serviceOrigin")==client.origin && grant.text("deviceJkt")==DeviceCrypto.thumbprint(crypto.publicJwk) && grant.text("invitationId")==saved.text("invitationId"))
                require(grant.getValue("scope").toString()=="[\"assistant-companion\"]" && grant.number("grantVersion")==1L)
                save(obj("origin" to client.origin,"serviceKey" to key,"hostKey" to hostKey,"hostId" to grant.text("hostId"),"grantId" to grant.text("grantId"),"grantVersion" to grant.number("grantVersion"),"lastEpoch" to 0,"phase" to "paired"))
                return
            }
            delay(2000)
        }
    }
    private suspend fun connect() = coroutineScope {
        val saved=record!!;val client=api!!;val hostKey=saved.getValue("hostKey").jsonObject
        val proof=client.proof("socket",obj("role" to "device","grantId" to saved.text("grantId")))
        val inbox=Channel<JsonObject>(32)
        val listener=object: WebSocketListener() {
            override fun onOpen(webSocket: WebSocket,response: Response) { webSocket.send(obj("proof" to proof,"publicJwk" to crypto.publicJwk).toString()) }
            override fun onMessage(webSocket: WebSocket,text: String) {
                try { require(text.length<=32768);if(!inbox.trySend(Json.parseToJsonElement(text).jsonObject).isSuccess)webSocket.cancel() }
                catch (_:Exception){webSocket.cancel()}
            }
            override fun onFailure(webSocket: WebSocket,t: Throwable,response: Response?) { inbox.close(t) }
            override fun onClosed(webSocket: WebSocket,code:Int,reason:String) { inbox.close(IllegalStateException(if(code==4403)"DEVICE_REVOKED" else "DISCONNECTED")) }
            override fun onClosing(webSocket: WebSocket,code:Int,reason:String) { webSocket.close(code,reason);inbox.close(IllegalStateException(if(code==4403)"DEVICE_REVOKED" else "DISCONNECTED")) }
        }
        val ws=client.http.newWebSocket(Request.Builder().url(client.origin.replace("https:","wss:")+"/v1/socket").build(),listener);socket=ws
        var ready=false;var helloAt=0L;var nonce="";var pendingDeadline=0L;var connectedDeadline=0L
        var epoch=0L;var sequence=0L;var expiresAt=0L
        var renewing = false; var heartbeatSent = 0L
        val outgoing = Channel<Triple<String, JsonObject, CompletableDeferred<JsonObject>>>(4)
        val pending = mutableMapOf<String, CompletableDeferred<JsonObject>>()
        commandSender = { operation, payload, reply ->
            if (!outgoing.trySend(Triple(operation, payload, reply)).isSuccess) reply.completeExceptionally(IllegalStateException("手机请求正在处理中"))
        }
        var lastHeartbeat=SystemClock.elapsedRealtime();var lastHello=0L
        mutable.value="正在连接电脑…"
        fun send(type:String,body:JsonElement?=null) { check(ws.send(obj("type" to type,"body" to body).toString())) }
        fun target(value:JsonObject) { require(value.text("hostId")==saved.text("hostId") && value.text("serviceOrigin")==client.origin && value.text("grantId")==saved.text("grantId") && value.number("grantVersion")==saved.number("grantVersion")) }
        try {
            while(isActive) {
                val frame = inbox.receiveFrameOrTick(100)
                val now=SystemClock.elapsedRealtime()
                if(now-lastHeartbeat>15000) error("DISCONNECTED")
                if(frame!=null) when(frame.text("type")) {
                    "ready" -> {
                        val seat=DeviceCrypto.verify(frame.text("proof"),client.serviceKey!!,"eva-socket+jws")
                        require(seat.text("role")=="device" && seat.text("grantId")==saved.text("grantId") && seat.text("hostId")==saved.text("hostId") && seat.text("serviceOrigin")==client.origin)
                        ready=true
                    }
                    "heartbeat" -> lastHeartbeat=now
                    "challenge" -> {
                        val challenge=DeviceCrypto.verify(frame.text("body"),hostKey,"eva-challenge+jws");target(challenge)
                        require(helloAt>0 && now-helloAt<=30000)
                        nonce=challenge.text("nonce")
                        val qualification=client.call("lease",obj("grantId" to saved.text("grantId"),"challenge" to challenge)).jsonPrimitive.content
                        val lease=DeviceCrypto.verify(qualification,client.serviceKey!!,"eva-lease+jws");target(lease)
                        require(lease.text("nonce")==nonce && lease.text("deviceJkt")==DeviceCrypto.thumbprint(crypto.publicJwk))
                        val duration=lease.number("expiresAt")-lease.number("issuedAt");require(duration in 1..30000)
                        pendingDeadline=helloAt+duration
                        send("connect",obj("proof" to crypto.sign("eva-connect+jws",challenge),"qualification" to qualification))
                    }
                    "connected" -> {
                        val connection=DeviceCrypto.verify(frame.text("body"),hostKey,"eva-connected+jws");target(connection)
                        require(connection.text("nonce")==nonce && SystemClock.elapsedRealtime()<pendingDeadline && connection.number("connectionEpoch")>(record?.number("lastEpoch")?:0))
                        save(JsonObject(record!!+("lastEpoch" to JsonPrimitive(connection.number("connectionEpoch")))))
                        connectedDeadline=pendingDeadline;mutable.value="已连接电脑"
                        epoch = connection.number("connectionEpoch"); sequence = 0; expiresAt = connection.number("expiresAt"); renewing = false
                        if (companionJob == null) attachCompanion()
                    }
                    "reply" -> {
                        val reply = DeviceCrypto.verify(frame.text("body"), hostKey, "eva-reply+jws"); target(reply)
                        require(reply.number("connectionEpoch") == epoch)
                        val waiting = pending.remove(reply.text("requestId")) ?: error("UNEXPECTED_REPLY")
                        if (BuildConfig.DEBUG) android.util.Log.d("EvaVoice", "command reply")
                        if (reply.getValue("ok").jsonPrimitive.boolean) waiting.complete(reply.getValue("value").jsonObject)
                        else waiting.completeExceptionally(IllegalStateException(reply.getValue("error").jsonObject.text("message")))
                    }
                    "error" -> {
                        val code=if(frame.containsKey("body") && frame.getValue("body") is JsonPrimitive) {
                            val failure=DeviceCrypto.verify(frame.text("body"),hostKey,"eva-error+jws")
                            require(failure.text("hostId")==saved.text("hostId") && failure.text("grantId")==saved.text("grantId"));failure.text("code")
                        } else frame.text("code")
                        error(code)
                    }
                }
                if(connectedDeadline>0 && now>=connectedDeadline){mutable.value="连接已断开，正在重连…";error("LEASE_EXPIRED")}
                if (ready && now-heartbeatSent >= 5000) { heartbeatSent=now;send("heartbeat") }
                if(ready && !renewing && now-lastHello>=10000 && pending.isEmpty()) { renewing=true;helloAt=now;lastHello=now;send("hello") }
                if (epoch > 0 && !renewing && pending.isEmpty()) {
                    outgoing.tryReceive().getOrNull()?.let { (operation, payload, reply) ->
                        if (reply.isActive) {
                            val id = java.util.UUID.randomUUID().toString()
                            val body = crypto.sign("eva-command+jws", obj("hostId" to saved.text("hostId"), "serviceOrigin" to client.origin, "grantId" to saved.text("grantId"), "grantVersion" to saved.number("grantVersion"), "connectionEpoch" to epoch, "sequence" to ++sequence, "expiresAt" to expiresAt, "requestId" to id, "mainGeneration" to generation, "operation" to operation, "payload" to payload))
                            pending[id] = reply;send("command", JsonPrimitive(body))
                            if (BuildConfig.DEBUG) android.util.Log.d("EvaVoice", "command sent: $operation")
                        }
                    }
                }
            }
        } finally {
            val failure = IllegalStateException("手机连接已断开")
            pending.values.forEach { it.completeExceptionally(failure) }
            outgoing.close();while (true) { val request=outgoing.tryReceive().getOrNull() ?: break;request.third.completeExceptionally(failure) }
            detachCompanion(); ws.cancel();inbox.close()
        }
    }
    fun forget() {
        detachCompanion()
        val previous=job;previous?.cancel();socket?.cancel();api?.close()
        val saved=record
        if(saved?.get("phase")?.jsonPrimitive?.content in setOf("paired","leaving")) {
            save(JsonObject(saved!!+("phase" to JsonPrimitive("leaving"))))
            job=viewModelScope.launch {
                previous?.join()
                mutable.value="正在解除配对…"
                while(isActive) {
                    try { establish();api!!.call("leave",obj("grantId" to saved!!.text("grantId")));vault.clear();record=null;phaseMutable.value=null;mutable.value="扫描电脑上的二维码";break }
                    catch(e:CancellationException) { throw e }
                    catch (_:Exception) { mutable.value="解除配对等待联网同步";delay(5000) }
                }
            }
        } else { vault.clear();record=null;phaseMutable.value=null;mutable.value="扫描电脑上的二维码" }
    }
    override fun onCleared() { detachCompanion();job?.cancel();socket?.cancel();api?.close() }
}
