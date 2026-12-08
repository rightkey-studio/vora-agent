package app.dsh.eva

import android.annotation.SuppressLint
import android.webkit.*
import android.view.ViewGroup
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.delay
import kotlinx.serialization.json.*
import java.io.ByteArrayInputStream
import java.io.File

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun CharacterView(character: Character, voice: JsonObject, playback: () -> Double, modifier: Modifier = Modifier) {
    var web by remember(character) { mutableStateOf<WebView?>(null) }
    val currentVoice by rememberUpdatedState(voice)
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    DisposableEffect(character) { onDispose { web?.stopLoading(); web?.destroy(); web = null } }
    DisposableEffect(lifecycle, web) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) { Lifecycle.Event.ON_START -> web?.onResume(); Lifecycle.Event.ON_STOP -> web?.onPause(); else -> Unit }
        }
        lifecycle.addObserver(observer)
        onDispose { lifecycle.removeObserver(observer) }
    }
    LaunchedEffect(character, lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { while (true) {
            val level = playback()
            val state = JsonObject(currentVoice + mapOf("playbackLevel" to JsonPrimitive(level), "playbackMeterSupported" to JsonPrimitive(true)) +
                (if (level > .002) mapOf("activity" to JsonPrimitive("answering")) else emptyMap()))
            web?.evaluateJavascript("window.evaState=Object.assign($state,{playbackReceivedAt:Date.now()})", null)
            delay(100)
        } }
    }
    AndroidView(modifier = modifier, factory = { context ->
        WebView(context).apply {
            layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            settings.javaScriptEnabled = true
            settings.allowFileAccess = false; settings.allowContentAccess = false
            settings.domStorageEnabled = false; settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setBackgroundColor(android.graphics.Color.TRANSPARENT)
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
                    val url = request.url
                    fun missing() = WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(byteArrayOf()))
                    if (url.scheme != "https" || url.host != "eva.local" || request.method != "GET" || url.query != null) return missing()
                    val path = url.path?.removePrefix("/") ?: return missing()
                    if (path.split('/').any { it.isEmpty() || it.startsWith('.') || it.contains('\\') }) return missing()
                    val headers = mapOf("Content-Security-Policy" to "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob:; object-src 'none'; frame-src 'none'", "X-Content-Type-Options" to "nosniff")
                    try {
                        val extension = path.substringAfterLast('.')
                        val mime = when (extension) { "js" -> "text/javascript"; "html" -> "text/html"; "json" -> "application/json"; "png" -> "image/png"; "jpg" -> "image/jpeg"; "webp" -> "image/webp"; else -> "application/octet-stream" }
                        val stream = if (path == "character.json") ByteArrayInputStream(character.manifest.toString().toByteArray())
                        else if (path == "index.html" || path == "mobile.js" || path == "renderer.js") context.assets.open(path)
                        else {
                            val allowed = character.manifest.getValue("resources").jsonArray.any { it.jsonObject.text("path") == path }
                            if (!allowed) return missing()
                            character.directory?.let { File(it, path).inputStream() } ?: context.assets.open(path)
                        }
                        return WebResourceResponse(mime, "utf-8", 200, "OK", headers, stream)
                    } catch (_: Exception) { return missing() }
                }
            }
            web = this; loadUrl("https://eva.local/index.html")
        }
    })
}
