package app.dsh.eva

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions
import kotlinx.coroutines.delay

class MainActivity : ComponentActivity() {
    internal val model: ConnectionModel by viewModels()
    private var microphoneDenied by mutableStateOf(false)
    private val scanner = registerForActivityResult(ScanContract()) { result -> result.contents?.let(model::scan) }
    private val microphone = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        microphoneDenied = !granted
        if (granted) model.startVoice()
    }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(statusBarStyle = SystemBarStyle.light(0, 0), navigationBarStyle = SystemBarStyle.light(0, 0))
        if (android.os.Build.VERSION.SDK_INT >= 29) window.isNavigationBarContrastEnforced = false
        setContent {
            EvaTheme {
                val status by model.status.collectAsStateWithLifecycle()
                val phase by model.pairingPhase.collectAsStateWithLifecycle()
                val companion by model.companion.collectAsStateWithLifecycle()
                val preview by produceState<Character?>(null) { value = CharacterFiles(applicationContext).bundled() }
                var playback by remember { mutableDoubleStateOf(0.0) }
                LaunchedEffect(Unit) {
                    lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
                        while (true) { playback = model.playback(); delay(100) }
                    }
                }
                EvaScreen(
                    state = EvaScreenState(status, phase, companion, playback),
                    character = { modifier ->
                        val character = companion.character ?: preview
                        if (character != null) key(character) { CharacterView(character, companion.voice, model::playback, modifier) }
                    },
                    onScan = { scanner.launch(ScanOptions().setDesiredBarcodeFormats(ScanOptions.QR_CODE).setPrompt("扫描 DSH 的连接手机二维码").setBeepEnabled(false).setOrientationLocked(false)) },
                    onStart = {
                        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) model.startVoice()
                        else microphone.launch(Manifest.permission.RECORD_AUDIO)
                    },
                    onStop = model::stopVoice, onInterrupt = model::interruptVoice,
                    onReconnect = model::resume, onForget = model::forget,
                    onProvision = { startActivity(Intent(this, PassportSetupActivity::class.java)) },
                )
                if (microphoneDenied) AlertDialog(
                    onDismissRequest = { microphoneDenied = false },
                    title = { Text("允许 Vora 听到你的声音") },
                    text = { Text("语音对话需要麦克风权限。你可以授权后开始，也可以稍后再说。") },
                    confirmButton = { TextButton(onClick = {
                        microphoneDenied = false
                        if (shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO)) microphone.launch(Manifest.permission.RECORD_AUDIO)
                        else startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
                    }) { Text("允许麦克风") } },
                    dismissButton = { TextButton(onClick = { microphoneDenied = false }) { Text("稍后再说") } },
                )
            }
        }
        if (savedInstanceState == null) intent.dataString?.let(model::scan)
    }
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); intent.dataString?.let(model::scan) }
}
