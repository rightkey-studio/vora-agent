package app.dsh.eva

import android.app.Application
import android.os.SystemClock
import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import kotlinx.coroutines.*
import kotlinx.serialization.json.*
import okhttp3.Request
import java.net.Socket
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith
import com.google.zxing.*
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.common.HybridBinarizer

@RunWith(AndroidJUnit4::class)
class LiveVoiceFlowTest {
    @Test fun realSpeechTaskResultAndPlayback() = runBlocking {
        assumeTrue(InstrumentationRegistry.getArguments().getString("live") == "true")
        val app = ApplicationProvider.getApplicationContext<Application>()
        PairVault(app).clear()
        val client = RelayApi(BuildConfig.SERVICE_ORIGIN, DeviceCrypto())
        suspend fun request(path: String) = withContext(Dispatchers.IO) {
            val bridgeToken = InstrumentationRegistry.getArguments().getString("bridgeToken")
            if (bridgeToken != null) {
                // Only the test APK uses the ADB loopback bridge; app traffic keeps public TLS.
                require(Regex("[a-f0-9]{48}").matches(bridgeToken))
                Socket("127.0.0.1", 18946).use { socket ->
                    socket.soTimeout = 15000
                    socket.getOutputStream().write("GET /_test/$path HTTP/1.0\r\nHost: 127.0.0.1\r\nX-Eva-Test: $bridgeToken\r\n\r\n".toByteArray())
                    val response = socket.getInputStream().bufferedReader().readText()
                    check(response.startsWith("HTTP/1.1 200")) { response.substringBefore("\r\n") }
                    return@withContext Json.parseToJsonElement(response.substringAfter("\r\n\r\n")).jsonObject
                }
            }
            client.http.newCall(Request.Builder().url(BuildConfig.SERVICE_ORIGIN + "/_test/" + path).header("X-Eva-Test", "integration").build()).execute().use {
                check(it.isSuccessful); Json.parseToJsonElement(it.body!!.string()).jsonObject
            }
        }
        check(request("media").getValue("live").jsonPrimitive.boolean) { "Live provider fixture required" }
        val scenario = ActivityScenario.launch(MainActivity::class.java)
        lateinit var model: ConnectionModel
        scenario.onActivity { model = it.model }
        suspend fun until(label: String, predicate: suspend () -> Boolean) {
            try { withTimeout(180000) { while (!predicate()) delay(100) } }
            catch (e: TimeoutCancellationException) { throw AssertionError("$label: ${model.status.value}; ${model.companion.value.message}; route=${model.mediaRoute()}; ${model.companion.value.voice}", e) }
        }
        try {
            val link = request("invite").text("url")
            val matrix = QRCodeWriter().encode(link, BarcodeFormat.QR_CODE, 512, 512)
            val pixels = IntArray(512 * 512) { index -> if (matrix[index % 512, index / 512]) android.graphics.Color.BLACK else android.graphics.Color.WHITE }
            val decoded = MultiFormatReader().decode(BinaryBitmap(HybridBinarizer(RGBLuminanceSource(512, 512, pixels)))).text
            assertEquals(link, decoded)
            withContext(Dispatchers.Main) { model.scan(decoded) }
            until("角色连接") { model.companion.value.connected }
            if (InstrumentationRegistry.getArguments().getString("public") == "true") {
                assertEquals("https://eva.bananai.work", BuildConfig.SERVICE_ORIGIN)
                until("公网 TURN 双端中转") { model.mediaRoute() == ("relay" to "relay") }
            }
            withContext(Dispatchers.Main) { model.startVoice() }
            until("真实 Call 接通") { model.companion.value.voice["phase"]?.jsonPrimitive?.content == "active" }
            until("虚拟麦克风语音进入真实服务") { request("media").number("nonzeroInputFrames") > 100 }
            until("真实语音识别") { request("media").getValue("transcripts").jsonArray.any { it.toString().contains("主会话") } }
            until("主会话实际写入文件") { request("media").getValue("files").jsonArray.any { it.jsonObject.text("text").trim().matches(Regex("(?:137\\s*[×*x]\\s*29\\s*=\\s*)?3973")) } }
            until("主会话结果返回手机") { model.companion.value.voice["tasks"]?.jsonArray?.any { it.jsonObject.text("status") == "completed" && it.jsonObject.text("result").contains("3973") } == true }
            until("真实结果播报文本") {
                request("media").getValue("outputTexts").jsonArray.any { it.toString().contains("3973") || it.toString().contains("三千九百七十三") }
            }
            until("安卓收到结果音频播放") { model.playback() > .01 }
            var lastAudible = SystemClock.elapsedRealtime()
            until("结果播报完整结束") {
                if (model.playback() > .002) lastAudible = SystemClock.elapsedRealtime()
                val events = request("media").getValue("providerEvents").jsonObject
                events.number("response.output_audio.done") >= events.number("response.output_audio.started") &&
                    SystemClock.elapsedRealtime() - lastAudible > 1500
            }
            assertTrue(request("media").number("mainReceipts") > 0)
            withContext(Dispatchers.Main) { model.stopVoice() }
            until("真实通话释放") { !request("media").getValue("active").jsonPrimitive.boolean }
            if (InstrumentationRegistry.getArguments().getString("public") == "true") {
                val epoch = PairVault(app).read()!!.number("lastEpoch")
                request("disconnect")
                until("公网重新连接") { model.companion.value.connected && (PairVault(app).read()?.number("lastEpoch") ?: 0) > epoch }
                request("revoke")
                until("电脑撤销设备") { PairVault(app).read()?.text("phase") == "revoked" }
                withContext(Dispatchers.Main) { model.resume() }
                delay(1500)
                assertFalse(model.companion.value.connected)
                assertNotEquals("已连接电脑", model.status.value)
            }
        } finally {
            withContext(Dispatchers.Main) { model.forget() }
            withTimeout(20000) { while (PairVault(app).read() != null) delay(100) }
            scenario.close(); client.close()
        }
    }
}
