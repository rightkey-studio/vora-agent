package app.dsh.eva

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothDevice
import android.bluetooth.le.ScanResult
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.espressif.provisioning.*
import com.espressif.provisioning.listeners.*
import org.greenrobot.eventbus.EventBus
import org.greenrobot.eventbus.Subscribe
import org.greenrobot.eventbus.ThreadMode
import org.json.JSONObject

/** A foreground-only provisioning window. Credentials are kept only in memory. */
class PassportSetupActivity : ComponentActivity() {
    private lateinit var manager: ESPProvisionManager
    private var device: ESPDevice? = null
    private var status by mutableStateOf("打开板子的无线配网，然后搜索设备。")
    private var devices = mutableStateListOf<Pair<BluetoothDevice, String>>()
    private var selected by mutableStateOf("")
    private var pop by mutableStateOf("")
    private var ssid by mutableStateOf("")
    private var password by mutableStateOf("")
    private var networks = mutableStateListOf<String>()
    private var connected by mutableStateOf(false)
    private var secured by mutableStateOf(false)
    private var busy by mutableStateOf(false)
    private var active = false
    private var revision = 0
    private val permissions = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
        if (result.values.all { it }) scan() else status = "需要附近设备权限。你可以重新授权后搜索。"
    }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        manager = ESPProvisionManager.getInstance(applicationContext)
        EventBus.getDefault().register(this)
        setContent { EvaTheme { Surface(Modifier.fillMaxSize()) {
            Column(Modifier.fillMaxSize().systemBarsPadding().verticalScroll(rememberScrollState()).padding(24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("连接 AI Passport", style = MaterialTheme.typography.headlineSmall)
                Text(status)
                if (selected.isNotEmpty()) Text(selected)
                Button(enabled = !busy, onClick = { permissions.launch(if (Build.VERSION.SDK_INT >= 31) arrayOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT) else arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)) }) { Text("搜索附近设备") }
                devices.forEach { (d, name) -> OutlinedButton(enabled = !busy, onClick = { connect(d, name) }) { Text(name) } }
                if (connected && !secured) {
                    OutlinedTextField(value = pop, onValueChange = { pop = it.uppercase().replace(" ", "").take(12) }, label = { Text("板子显示的 12 位配网密码") }, singleLine = true, visualTransformation = PasswordVisualTransformation())
                    Button(enabled = !busy && pop.length == 12, onClick = ::authenticate) { Text("验证设备") }
                }
                if (secured) {
                    Text("选择或输入 2.4 GHz Wi-Fi")
                    networks.forEach { name -> TextButton(onClick = { ssid = name }) { Text(name) } }
                    OutlinedTextField(ssid, { ssid = it }, label = { Text("Wi-Fi 名称") }, singleLine = true)
                    OutlinedTextField(password, { password = it }, label = { Text("Wi-Fi 密码") }, singleLine = true, visualTransformation = PasswordVisualTransformation())
                    Button(enabled = !busy && ssid.isNotBlank(), onClick = ::provision) { Text("连接 Wi-Fi") }
                }
                Text("联网后，在电脑 DSH Remote 输入板子上的 8 位配对码。核对两端校验码，再按板子 OK。")
                TextButton(onClick = { finish() }) { Text("关闭") }
            }
        } } }
    }
    override fun onStart() { super.onStart(); active = true }
    override fun onStop() { active = false; disconnect(); super.onStop() }
    override fun onDestroy() { EventBus.getDefault().unregister(this); super.onDestroy() }
    private fun ui(expected: Int = revision, action: () -> Unit) { runOnUiThread { if (active && expected == revision) action() } }
    private fun fail(message: String) { busy = false; status = message }
    private fun disconnect() {
        revision++; runCatching { manager.stopBleScan() }; runCatching { device?.disconnectDevice() }
        device = null; busy = false; connected = false; secured = false; devices.clear(); networks.clear(); pop = ""; password = ""
    }
    @SuppressLint("MissingPermission")
    private fun scan() {
        disconnect(); busy = true; status = "正在搜索，请保持板子屏幕亮起。"
        val version = revision
        try { manager.searchBleEspDevices("EVA_", object : BleScanListener {
            override fun scanStartFailed() = ui(version) { fail("请开启蓝牙，然后重新搜索。") }
            override fun scanCompleted() = ui(version) { busy = false; if (devices.isEmpty()) status = "没有找到设备。请在板子上重新打开配网。" }
            override fun onFailure(e: Exception) = ui(version) { fail("搜索失败，请检查蓝牙和权限。") }
            override fun onPeripheralFound(d: BluetoothDevice, result: ScanResult) = ui(version) {
                val name = result.scanRecord?.deviceName ?: d.name.orEmpty()
                if (name.matches(Regex("EVA_[0-9A-F]{6}")) && devices.none { it.first.address == d.address }) devices.add(d to name)
            }
        }) } catch (_: Exception) { fail("无法搜索，请检查附近设备权限和蓝牙。") }
    }
    private fun connect(d: BluetoothDevice, name: String) {
        runCatching { manager.stopBleScan() }; revision++; selected = name; busy = true; connected = false; secured = false
        status = "正在连接设备…"
        device?.disconnectDevice()
        device = manager.createESPDevice(ESPConstants.TransportType.TRANSPORT_BLE, ESPConstants.SecurityType.SECURITY_2)
        device!!.connectBLEDevice(d, "021a9004-0382-4aea-bff4-6b3f1c5adfb4")
    }
    @Subscribe(threadMode = ThreadMode.MAIN)
    fun connection(event: DeviceConnectionEvent) {
        if (!active || device == null) return
        when (event.eventType.toInt()) {
            1 -> {
                // Reject any advertised downgrade before initSession sends a credential.
                val version = runCatching { JSONObject(device!!.versionInfo).getJSONObject("prov").getInt("sec_ver") }.getOrDefault(-1)
                if (version != 2) { disconnect(); fail("设备没有启用 Security 2，请检查板子固件。") }
                else { connected = true; busy = false; status = "请输入板子显示的配网密码。" }
            }
            2, 3 -> { connected = false; secured = false; busy = false; status = "蓝牙连接已结束。联网成功后，请查看板子的配对码。" }
        }
    }
    private fun authenticate() {
        val target = device ?: return; val version = revision; busy = true
        target.setUserName(selected); target.setProofOfPossession(pop)
        target.initSession(object : ResponseListener {
            override fun onSuccess(data: ByteArray) = ui(version) {
                pop = ""; secured = true; status = "设备验证成功，正在读取 Wi-Fi。"
                target.scanNetworks(object : WiFiScanListener {
                    override fun onWifiListReceived(list: java.util.ArrayList<WiFiAccessPoint>) = ui(version) { networks.clear(); networks.addAll(list.map { it.wifiName }.distinct()); busy = false; status = "选择 Wi-Fi 并输入密码。" }
                    override fun onWiFiScanFailed(e: Exception) = ui(version) { busy = false; status = "无法扫描网络，请手动输入 Wi-Fi 名称。" }
                })
            }
            override fun onFailure(e: Exception) = ui(version) { disconnect(); fail("设备验证失败，请重新连接并检查配网密码。") }
        })
    }
    private fun provision() {
        val target = device ?: return; val version = revision
        if (!BuildConfig.SERVICE_ORIGIN.startsWith("https://")) { fail("这个安装包尚未配置 DSH Remote 服务地址。请使用配置好的安装包。"); return }
        if (ssid.toByteArray().size > 32 || password.toByteArray().size > 63) { fail("Wi-Fi 名称或密码过长。"); return }
        busy = true; status = "正在连接 Wi-Fi…"
        val config = JSONObject().put("type", "passport-config/1").put("serviceOrigin", BuildConfig.SERVICE_ORIGIN).toString().toByteArray()
        target.sendDataToCustomEndPoint("custom-data", config, object : ResponseListener {
            override fun onFailure(e: Exception) = ui(version) { fail("服务地址未确认，请重新连接设备。") }
            override fun onSuccess(data: ByteArray) = ui(version) {
                if (!runCatching { JSONObject(String(data)).getBoolean("accepted") }.getOrDefault(false)) { fail("设备拒绝了服务地址，请检查安装包配置。"); return@ui }
                target.provision(ssid, password, object : ProvisionListener {
                    override fun createSessionFailed(e: Exception) = failed()
                    override fun wifiConfigSent() = ui(version) { password = "" }
                    override fun wifiConfigFailed(e: Exception) = failed()
                    override fun wifiConfigApplied() = ui(version) { status = "正在确认设备联网…" }
                    override fun wifiConfigApplyFailed(e: Exception) = failed()
                    override fun provisioningFailedFromDevice(reason: ESPConstants.ProvisionFailureReason) = failed()
                    override fun onProvisioningFailed(e: Exception) = failed()
                    override fun deviceProvisioningSuccess() = ui(version) { password = ""; busy = false; status = "设备已联网。请在电脑输入板子显示的配对码。" }
                    private fun failed() = ui(version) { password = ""; fail("连接 Wi-Fi 失败，请检查密码和 2.4 GHz 网络后重试。") }
                })
            }
        })
    }
}
