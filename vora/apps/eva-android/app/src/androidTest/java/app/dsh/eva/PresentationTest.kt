package app.dsh.eva

import android.app.Application
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.*
import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class PresentationTest {
    @Test fun offlineCharacterRendersWithoutPairingOrMicrophone() = runBlocking {
        val app = ApplicationProvider.getApplicationContext<Application>()
        PairVault(app).clear()
        val scenario = ActivityScenario.launch(MainActivity::class.java)
        fun findWeb(view: View): WebView? {
            if (view is WebView) return view
            if (view is ViewGroup) for (i in 0 until view.childCount) findWeb(view.getChildAt(i))?.let { return it }
            return null
        }
        var snapshot = ""
        try {
            withTimeout(30000) {
                while (true) {
                    val result = CompletableDeferred<String>()
                    scenario.onActivity { activity ->
                        assertNull(activity.model.pairingPhase.value)
                        assertFalse(activity.model.companion.value.connected)
                        assertEquals(0.0, activity.model.playback(), 0.0)
                        val web = findWeb(activity.window.decorView)
                        if (web == null) result.complete("{}")
                        else web.evaluateJavascript("JSON.stringify({frames:window.evaMetrics?.renderedFrames||0,status:document.querySelector('#status')?.textContent,width:innerWidth,height:innerHeight,canvasWidth:document.querySelector('#stage')?.getBoundingClientRect().width,canvasHeight:document.querySelector('#stage')?.getBoundingClientRect().height,renderWidth:window.evaMetrics?.width,renderHeight:window.evaMetrics?.height,style:document.querySelector('#stage')?.getAttribute('style'),computed:getComputedStyle(document.querySelector('#stage')).height,bodyHeight:getComputedStyle(document.body).height,htmlHeight:getComputedStyle(document.documentElement).height})") { result.complete(it) }
                    }
                    val value = result.await()
                    snapshot = value
                    if (value != "{}" && value != "null") {
                        val state = Json.parseToJsonElement(Json.parseToJsonElement(value).jsonPrimitive.content).jsonObject
                        if (state.number("frames") > 30) { assertEquals("", state.text("status")); assertTrue(state.toString(), state.number("renderWidth") > 200 && state.number("renderHeight") > 200); break }
                    }
                    delay(200)
                }
            }
        } catch (error: TimeoutCancellationException) { throw AssertionError("Offline character: $snapshot", error) }
        finally { scenario.close() }
    }
    @Test fun reconnectAndRevocationNeverAppearReadyForVoice() {
        for (phase in listOf(null, "pending", "paired", "revoked", "leaving")) {
            val state = EvaScreenState("连接已断开，正在重连…", phase, CompanionState())
            assertFalse(state.active)
            assertFalse(state.speaking)
            assertNotEquals("已连接电脑", state.connectionLabel)
        }
        val ready = CompanionState(connected = true, voice = obj("phase" to "active", "activity" to "listening"))
        assertEquals("我在听，你说。", EvaScreenState("已连接电脑", "paired", ready).headline)
        assertEquals("有结果了，说给你听。", EvaScreenState("已连接电脑", "paired", ready, .1).headline)
        val failure = ready.copy(voice = obj("phase" to "idle", "error" to "语音连接失败"))
        assertEquals("语音连接失败", EvaScreenState("已连接电脑", "paired", failure).hint)
    }
}
