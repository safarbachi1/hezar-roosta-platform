package ir.hezarroosta.field.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection

private val HezarRoostaLightColors = lightColorScheme(
    primary = Color(0xFF0F6B4F),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFC8F0E0),
    onPrimaryContainer = Color(0xFF002116),
    secondary = Color(0xFF1F4E78),
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFD6E6F7),
    onSecondaryContainer = Color(0xFF0B2239),
    tertiary = Color(0xFFB45309),
    onTertiary = Color.White,
    tertiaryContainer = Color(0xFFFEF3C7),
    onTertiaryContainer = Color(0xFF451A03),
    error = Color(0xFFB91C1C),
    errorContainer = Color(0xFFFEE2E2),
    background = Color(0xFFF6F8F7),
    onBackground = Color(0xFF111827),
    surface = Color.White,
    onSurface = Color(0xFF111827),
    surfaceVariant = Color(0xFFE7ECEA),
    onSurfaceVariant = Color(0xFF374151)
)

@Composable
fun HezarRoostaTheme(content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
        MaterialTheme(
            colorScheme = HezarRoostaLightColors,
            content = content
        )
    }
}
