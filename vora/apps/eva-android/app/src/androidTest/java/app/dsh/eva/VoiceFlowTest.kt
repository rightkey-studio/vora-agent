package app.dsh.eva

import android.app.Application
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import kotlinx.coroutines.*
import kotlinx.serialization.json.*
import okhttp3.Request
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class VoiceFlowTest {
    @Test fun characterAudioMainReconnectAndRevoke() = runBlocking {
        val app = ApplicationProvider.getApplicationContext<Application>()
        PairVault(app).clear()
        val client = RelayApi(BuildConfig.SERVICE_ORIGIN, DeviceCrypto())
        suspend fun request(path: String) = withContext(Dispatchers.IO) {
            client.http.newCall(Request.Builder().url(BuildConfig.SERVICE_ORIGIN + "/_test/" + path).header("X-Eva-Test", "integration").build()).execute().use {
                check(it.isSuccessful) { "fixture HTTP ${it.code}" }; Json.parseToJsonElement(it.body!!.string()).jsonObject
            }
        }
        val scenario = ActivityScenario.launch(MainActivity::class.java)
        lateinit var model: ConnectionModel
        scenario.onActivity { model = it.model }
        suspend fun until(label: String, predicate: suspend () -> Boolean) {
            try { withTimeout(60000) { while (!predicate()) delay(100) } }
            catch (e: TimeoutCancellationException) { throw AssertionError("$label: ${model.status.value}; ${model.companion.value.message}; ${model.companion.value.voice}", e) }
        }
        fun web(view: View): WebView? {
            if (view is WebView) return view
            if (view is ViewGroup) for (i in 0 until view.childCount) web(view.getChildAt(i))?.let { return it }
            return null
        }
        suspend fun metrics(): JsonObject {
            val result = CompletableDeferred<String>()
            withContext(Dispatchers.Main) { scenario.onActivity { activity ->
                val renderer = web(activity.window.decorView)
                if (renderer == null) result.complete("{}")
                else renderer.evaluateJavascript("JSON.stringify({metrics:window.evaMetrics,status:document.querySelector('#status')?.textContent})") { result.complete(it) }
            } }
            val raw = result.await()
            return if (raw == "{}" || raw == "null") obj() else Json.parseToJsonElement(Json.parseToJsonElement(raw).jsonPrimitive.content).jsonObject
        }
        try {
            val turn = InstrumentationRegistry.getArguments().getString("turn") == "true"
            val link = request("invite").text("url")
            val oldDeviceKey = DeviceCrypto.thumbprint(client.crypto.publicJwk)
            withContext(Dispatchers.Main) { model.scan(link) }
            assertNotEquals(oldDeviceKey, DeviceCrypto.thumbprint(client.crypto.publicJwk))
            until("角色同步") { model.companion.value.connected }
            assertTrue(model.companion.value.character!!.directory!!.walk().count() > 10)
            until("真实 WebView 渲染") { metrics()["metrics"]?.jsonObject?.get("renderedFrames")?.jsonPrimitive?.int?.let { it > 30 } == true }
            assertEquals("", metrics().text("status"))
            assertTrue(metrics().getValue("metrics").jsonObject.number("width") > 200)
            assertTrue(metrics().getValue("metrics").jsonObject.number("height") > 200)
            assertEquals("paired", model.pairingPhase.value)
            if (turn) {
                assertEquals(Pair("relay", "relay"), model.mediaRoute())
                val old = PairVault(app).read()!!.getValue("serviceKey").jsonObject
                request("rotate")
                until("服务密钥轮换后恢复角色") {
                    val current = PairVault(app).read()!!.getValue("serviceKey").jsonObject
                    DeviceCrypto.thumbprint(old) != DeviceCrypto.thumbprint(current) && model.companion.value.connected
                }
            }
            val baseline = request("media")
            withContext(Dispatchers.Main) { model.startVoice() }
            until("手机麦克风进入 Call") { request("media").number("inputFrames") > baseline.number("inputFrames") + 20 }
            until("安卓实际播放音量") { model.playback() > .01 }
            if (!turn) until("实际播放驱动嘴型") { metrics()["metrics"]?.jsonObject?.get("mouth")?.jsonPrimitive?.double?.let { it > .01 } == true }
            until("语音任务进入真实 Main") { request("media").number("mainReceipts") > baseline.number("mainReceipts") }
            until("任务收据同步到手机") { model.companion.value.voice["tasks"]?.jsonArray?.isNotEmpty() == true }
            if (turn) {
                val starts = request("media").number("starts")
                val renewals = request("media").number("mediaRenewals")
                until("TURN 凭据续期保持通话") { request("media").number("mediaRenewals") > renewals }
                val frames = request("media").number("inputFrames")
                until("续期后音频继续输入") { request("media").number("inputFrames") > frames + 20 }
                assertEquals(starts, request("media").number("starts"))
                assertEquals(Pair("relay", "relay"), model.mediaRoute())
            }
            val interrupts = request("media").number("interrupts")
            withContext(Dispatchers.Main) { model.interruptVoice() }
            until("Call 执行打断") { request("media").number("interrupts") > interrupts }
            until("打断停止播放") { model.playback() == 0.0 }
            withContext(Dispatchers.Main) { model.stopVoice() }
            until("停止对话释放音频") { !request("media").getValue("active").jsonPrimitive.boolean }
            until("停止后恢复角色") { model.companion.value.connected && model.companion.value.voice["phase"]?.jsonPrimitive?.content == "idle" }
            val startsBeforeStop = request("media").number("starts")
            withContext(Dispatchers.Main) { model.startVoice() }
            until("停止后重新开始") { request("media").number("starts") > startsBeforeStop && request("media").getValue("active").jsonPrimitive.boolean }
            request("disconnect")
            until("断线立即结束通话") { !request("media").getValue("active").jsonPrimitive.boolean }
            until("自动重连及角色恢复") { model.companion.value.connected && model.companion.value.voice["phase"]?.jsonPrimitive?.content == "idle" }
            assertEquals(0.0, model.playback(), .0001)
            val startsBeforeReconnect = request("media").number("starts")
            withContext(Dispatchers.Main) { model.startVoice() }
            until("重新开始对话") { request("media").number("starts") > startsBeforeReconnect && request("media").getValue("active").jsonPrimitive.boolean }
            request("revoke")
            until("撤销清理通话") { !request("media").getValue("active").jsonPrimitive.boolean && !model.companion.value.connected }
            until("撤销清理配对") { PairVault(app).read()?.text("phase") == "revoked" }
            assertEquals("revoked", model.pairingPhase.value)
            assertNull(model.companion.value.character)
            assertEquals(0.0, model.playback(), .0001)
            assertFalse(java.io.File(app.cacheDir, "eva-character").exists())
            withContext(Dispatchers.Main) { model.resume() }
            delay(1200)
            assertFalse(model.companion.value.connected)
        } finally {
            withContext(Dispatchers.Main) { model.forget() }
            scenario.close(); client.close()
        }
    }
}
