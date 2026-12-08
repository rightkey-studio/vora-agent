package app.dsh.eva

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

object EvaColors {
    val Paper = Color(0xFFF7F8F2)
    val Ink = Color(0xFF29332D)
    val Green = Color(0xFF4C6953)
    val Muted = Color(0xFF687363)
    val Line = Color(0xFFDDE3D6)
    val Soft = Color(0xFFEDF1E6)
    val Error = Color(0xFFA3503D)
}

@Composable
fun EvaTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = lightColorScheme(
            primary = EvaColors.Green, onPrimary = Color.White,
            background = EvaColors.Paper, onBackground = EvaColors.Ink,
            surface = EvaColors.Paper, onSurface = EvaColors.Ink,
            surfaceContainerLow = EvaColors.Paper,
            surfaceVariant = EvaColors.Soft, onSurfaceVariant = EvaColors.Muted,
            outline = EvaColors.Line, error = EvaColors.Error,
        ),
        content = content,
    )
}
