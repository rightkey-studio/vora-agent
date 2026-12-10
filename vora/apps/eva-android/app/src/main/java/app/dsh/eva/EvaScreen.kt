package app.dsh.eva

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.serialization.json.*

internal data class EvaScreenState(
    val status: String,
    val pairingPhase: String?,
    val companion: CompanionState,
    val playback: Double = 0.0,
) {
    val voice get() = companion.voice
    val phase get() = voice["phase"]?.jsonPrimitive?.content.orEmpty()
    val preparing get() = phase in setOf("preparing", "connecting")
    val active get() = phase == "active"
    val canScan get() = pairingPhase == null || pairingPhase == "revoked"
    val paired get() = pairingPhase == "paired"
    val speaking get() = active && playback > .002
    val error get() = voice["error"]?.jsonPrimitive?.content?.takeIf { it.isNotBlank() }
        ?: status.takeIf { it.startsWith("无法使用") || it.contains("无法读取") || it.contains("身份发生变化") }
    val headline get() = when {
        error != null -> "稍等一下，再试试。"
        preparing -> "正在接通，马上就好。"
        speaking -> "有结果了，说给你听。"
        active && voice["activity"]?.jsonPrimitive?.content in setOf("thinking", "llmInput") -> "我在想，稍等一下。"
        active -> "我在听，你说。"
        companion.connected -> "我在这里。"
        canScan -> "你好，我是 Vora。"
        else -> "等你重新连上。"
    }
    val hint get() = when {
        error != null -> error!!
        preparing -> "正在连接电脑上的语音助手"
        active -> "说出你的想法，让我们一起完成"
        companion.connected -> "点击麦克风，开始对话"
        canScan -> "连接电脑，把你的助手带在身边"
        else -> status
    }
    val connectionLabel get() = when {
        companion.connected -> "已连接电脑"
        status == "已连接电脑" -> "正在同步角色"
        pairingPhase == "revoked" -> "需要重新配对"
        pairingPhase == "leaving" -> "正在解除配对"
        pairingPhase == "pending" -> "正在配对"
        paired -> "正在重新连接"
        else -> "连接你的电脑"
    }
}

private enum class Panel { Connection, Conversation }
internal enum class EvaIcon { Microphone, Stop, More, Conversation, Qr, Close }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun EvaScreen(
    state: EvaScreenState,
    character: @Composable (Modifier) -> Unit,
    onScan: () -> Unit,
    onStart: () -> Unit,
    onStop: () -> Unit,
    onInterrupt: () -> Unit,
    onReconnect: () -> Unit,
    onForget: () -> Unit,
    onProvision: () -> Unit = {},
) {
    var panel by remember { mutableStateOf<Panel?>(null) }
    var confirmForget by remember { mutableStateOf(false) }
    // Provisioning is a separate foreground activity, with its own permission lifecycle.
    Surface(Modifier.fillMaxSize(), color = EvaColors.Paper) {
        BoxWithConstraints(Modifier.fillMaxSize().systemBarsPadding()) {
            Column(
                Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).height(maxOf(maxHeight, 620.dp)).padding(horizontal = 28.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Row(Modifier.fillMaxWidth().padding(top = 18.dp, bottom = 12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("eva.", fontSize = 38.sp, fontWeight = FontWeight.SemiBold, letterSpacing = (-2).sp, color = EvaColors.Ink)
                    Surface(onClick = { panel = Panel.Connection }, color = Color.Transparent, shape = CircleShape, modifier = Modifier.testTag("connection-status")) {
                        Row(Modifier.heightIn(min = 48.dp).padding(start = 12.dp, end = 2.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                            Box(Modifier.size(6.dp).background(if (state.companion.connected) EvaColors.Green else EvaColors.Muted, CircleShape))
                            Text(state.connectionLabel, fontSize = 11.sp, color = EvaColors.Muted)
                        }
                    }
                }
                Box(Modifier.fillMaxWidth().weight(1f).testTag("sprite-stage"), contentAlignment = Alignment.Center) {
                    character(Modifier.fillMaxSize())
                }
                Column(Modifier.fillMaxWidth().padding(top = 12.dp, bottom = 22.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(state.headline, fontSize = 25.sp, fontFamily = FontFamily.Serif, color = EvaColors.Ink, textAlign = TextAlign.Center)
                    Text(state.hint, fontSize = 11.sp, lineHeight = 18.sp, color = if (state.error != null) EvaColors.Error else EvaColors.Muted, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 10.dp).heightIn(min = 36.dp))
                    AudioWaveform(if (state.active) maxOf(state.playback, state.voice["localLevel"]?.jsonPrimitive?.doubleOrNull ?: 0.0).toFloat() else 0f)
                }
                Row(Modifier.fillMaxWidth().padding(bottom = 7.dp), horizontalArrangement = Arrangement.spacedBy(34.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically) {
                    RoundControl(EvaIcon.More, "连接与设置", onClick = { panel = Panel.Connection })
                    val label = when { state.preparing -> "正在接通"; state.active -> "结束对话"; state.companion.connected -> "开始对话"; else -> "连接电脑" }
                    Surface(
                        onClick = { if (state.active) onStop() else if (state.companion.connected) onStart() else panel = Panel.Connection },
                        enabled = !state.preparing,
                        modifier = Modifier.size(78.dp).testTag("voice-control").semantics { contentDescription = label },
                        color = EvaColors.Green, contentColor = Color.White, shape = CircleShape,
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            if (state.preparing) CircularProgressIndicator(Modifier.size(27.dp), strokeWidth = 2.dp, color = Color.White)
                            else EvaSymbol(if (state.active) EvaIcon.Stop else if (state.companion.connected) EvaIcon.Microphone else EvaIcon.Qr, Color.White, Modifier.size(30.dp))
                        }
                    }
                    RoundControl(EvaIcon.Conversation, "文字与任务", onClick = { panel = Panel.Conversation })
                }
                Box(Modifier.height(42.dp), contentAlignment = Alignment.Center) {
                    if (state.active) TextButton(onClick = onInterrupt, contentPadding = PaddingValues(horizontal = 14.dp, vertical = 0.dp)) {
                        Text("打断播报", fontSize = 11.sp, color = EvaColors.Muted)
                    } else Text(if (state.companion.connected) "开始对话" else "扫码连接电脑", fontSize = 10.sp, color = EvaColors.Muted)
                }
                Spacer(Modifier.height(8.dp))
            }
        }
    }
    if (panel != null) ModalBottomSheet(
        onDismissRequest = { panel = null },
        containerColor = EvaColors.Paper,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        dragHandle = { BottomSheetDefaults.DragHandle(color = EvaColors.Line) },
    ) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(start = 28.dp, end = 28.dp, bottom = 28.dp)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                Text(if (panel == Panel.Connection) "与你的电脑相连" else "本次对话", fontSize = 24.sp, fontFamily = FontFamily.Serif)
                IconButton(onClick = { panel = null }) { EvaSymbol(EvaIcon.Close, EvaColors.Muted, Modifier.size(20.dp).semantics { contentDescription = "关闭面板" }) }
            }
            Spacer(Modifier.height(18.dp))
            if (panel == Panel.Connection) {
                Text(state.connectionLabel, color = EvaColors.Green, fontSize = 14.sp)
                Text(if (state.error != null) state.error!! else if (state.canScan) "在电脑的 DSH 中点击「连接手机」，然后扫描屏幕上的二维码。" else if (state.companion.connected) "角色与语音连接已就绪。任务由电脑上的 DSH 主会话处理。" else state.status, fontSize = 13.sp, lineHeight = 22.sp, color = EvaColors.Muted, modifier = Modifier.padding(top = 10.dp, bottom = 24.dp))
                if (state.canScan) Button(onClick = { panel = null; onScan() }, modifier = Modifier.fillMaxWidth().height(54.dp), shape = RoundedCornerShape(16.dp)) {
                    EvaSymbol(EvaIcon.Qr, Color.White, Modifier.size(19.dp)); Spacer(Modifier.width(12.dp)); Text("扫描电脑二维码")
                } else if (state.pairingPhase != "leaving") {
                    OutlinedButton(onClick = { panel = null; onReconnect() }, modifier = Modifier.fillMaxWidth().height(52.dp), shape = RoundedCornerShape(16.dp), border = BorderStroke(1.dp, EvaColors.Line)) { Text("重新连接") }
                    TextButton(onClick = { confirmForget = true }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) { Text("解除配对", color = EvaColors.Error, fontSize = 13.sp) }
                }
                OutlinedButton(onClick = { panel = null; onProvision() }, modifier = Modifier.fillMaxWidth().padding(top = 12.dp)) { Text("为 AI Passport 配网") }
                HorizontalDivider(Modifier.padding(vertical = 22.dp), color = EvaColors.Line)
                Text("Vora for Android · ${BuildConfig.VERSION_NAME} Beta", fontSize = 11.sp, color = EvaColors.Muted)
                Text("请保持电脑上的 DSH 在线。麦克风只会在你开始对话后打开。", fontSize = 11.sp, lineHeight = 19.sp, color = EvaColors.Muted, modifier = Modifier.padding(top = 9.dp))
                Text("Vora 像素精灵", fontSize = 9.sp, color = EvaColors.Muted, modifier = Modifier.padding(top = 14.dp))
            } else ConversationContent(state.voice)
        }
    }
    if (confirmForget) AlertDialog(
        onDismissRequest = { confirmForget = false }, title = { Text("解除与电脑的配对？") },
        text = { Text("当前通话会结束。下次连接需要重新扫描电脑上的二维码。") },
        confirmButton = { TextButton(onClick = { confirmForget = false; panel = null; onForget() }) { Text("解除配对", color = EvaColors.Error) } },
        dismissButton = { TextButton(onClick = { confirmForget = false }) { Text("保留连接") } },
    )
}

@Composable
private fun ConversationContent(voice: JsonObject) {
    val transcript = voice["transcript"]?.jsonPrimitive?.content.orEmpty()
    val tasks = voice["tasks"]?.jsonArray.orEmpty()
    if (transcript.isBlank() && tasks.isEmpty()) {
        Text("还没有对话", fontSize = 15.sp, modifier = Modifier.padding(top = 10.dp))
        Text("开始语音对话后，你说的话和电脑处理的结果会显示在这里。", color = EvaColors.Muted, fontSize = 13.sp, lineHeight = 22.sp, modifier = Modifier.padding(top = 10.dp, bottom = 32.dp))
    }
    if (transcript.isNotBlank()) {
        Text("最近一句", fontSize = 10.sp, color = EvaColors.Muted)
        Text(transcript, fontSize = 15.sp, lineHeight = 25.sp, modifier = Modifier.padding(top = 10.dp, bottom = 24.dp))
    }
    for (item in tasks) {
        val task = item.jsonObject
        val status = task["status"]?.jsonPrimitive?.content
        val label = when (status) { "completed" -> "已完成"; "running" -> "电脑正在处理"; "queued", "prepared" -> "电脑已接收"; else -> "请在电脑查看" }
        Surface(color = EvaColors.Soft, shape = RoundedCornerShape(18.dp), modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp)) {
            Column(Modifier.padding(18.dp)) {
                Text(label, fontSize = 11.sp, color = EvaColors.Green)
                val result = task["result"]?.jsonPrimitive?.content.orEmpty()
                Text(result.ifBlank { task["request"]?.jsonPrimitive?.content.orEmpty() }, fontSize = 13.sp, lineHeight = 22.sp, modifier = Modifier.padding(top = 9.dp))
            }
        }
    }
    if (tasks.isNotEmpty()) Text("完整任务记录保存在电脑的主会话中。", fontSize = 11.sp, color = EvaColors.Muted, modifier = Modifier.padding(top = 8.dp))
}

@Composable
private fun RoundControl(icon: EvaIcon, label: String, onClick: () -> Unit) {
    Surface(onClick = onClick, shape = CircleShape, color = Color.Transparent, border = BorderStroke(1.dp, EvaColors.Line), modifier = Modifier.size(48.dp).semantics { contentDescription = label }) {
        Box(contentAlignment = Alignment.Center) { EvaSymbol(icon, EvaColors.Muted, Modifier.size(22.dp)) }
    }
}

@Composable
private fun AudioWaveform(level: Float) {
    val value by animateFloatAsState(level.coerceIn(0f, 1f), tween(140), label = "audio-level")
    Canvas(Modifier.padding(top = 12.dp).size(100.dp, 30.dp).semantics { contentDescription = "语音音量" }) {
        val profile = listOf(.25f, .45f, .8f, 1f, .65f, .9f, .5f, .75f, .3f)
        profile.forEachIndexed { index, weight ->
            val height = 4.dp.toPx() + (size.height - 4.dp.toPx()) * weight * (value * 5).coerceAtMost(1f)
            drawLine(EvaColors.Green.copy(alpha = .65f), Offset(size.width / 2 + (index - 4) * 9.dp.toPx(), (size.height - height) / 2), Offset(size.width / 2 + (index - 4) * 9.dp.toPx(), (size.height + height) / 2), strokeWidth = 3.dp.toPx(), cap = StrokeCap.Round)
        }
    }
}

@Composable
internal fun EvaSymbol(icon: EvaIcon, color: Color, modifier: Modifier = Modifier) {
    Canvas(modifier) {
        val unit = size.minDimension / 24f
        fun p(x: Float, y: Float) = Offset(x * unit, y * unit)
        val stroke = Stroke(1.6f * unit, cap = StrokeCap.Round)
        fun line(x: Float, y: Float, ex: Float, ey: Float) = drawLine(color, p(x, y), p(ex, ey), strokeWidth = stroke.width, cap = StrokeCap.Round)
        when (icon) {
            EvaIcon.Microphone -> {
                drawRoundRect(color, p(8f, 2f), Size(8 * unit, 13 * unit), CornerRadius(4 * unit), style = stroke)
                drawArc(color, 0f, 180f, false, p(5f, 5f), Size(14 * unit, 14 * unit), style = stroke)
                line(5f, 10f, 5f, 12f); line(19f, 10f, 19f, 12f); line(12f, 19f, 12f, 23f); line(8f, 23f, 16f, 23f)
            }
            EvaIcon.Stop -> drawRoundRect(color, p(6f, 6f), Size(12 * unit, 12 * unit), CornerRadius(3 * unit))
            EvaIcon.More -> for (x in listOf(5f, 12f, 19f)) drawCircle(color, 1.15f * unit, p(x, 12f))
            EvaIcon.Conversation -> {
                drawRoundRect(color, p(3f, 3f), Size(18 * unit, 15 * unit), CornerRadius(4 * unit), style = stroke)
                line(7f, 18f, 7f, 22f); line(7f, 22f, 11f, 18f); line(7f, 8f, 17f, 8f); line(7f, 12f, 14f, 12f)
            }
            EvaIcon.Qr -> {
                for ((x, y) in listOf(3f to 3f, 15f to 3f, 3f to 15f)) drawRoundRect(color, p(x, y), Size(6 * unit, 6 * unit), CornerRadius(unit), style = stroke)
                line(15f, 15f, 15f, 19f); line(15f, 21f, 21f, 21f); line(21f, 15f, 21f, 17f)
            }
            EvaIcon.Close -> { line(6f, 6f, 18f, 18f); line(18f, 6f, 6f, 18f) }
        }
    }
}
