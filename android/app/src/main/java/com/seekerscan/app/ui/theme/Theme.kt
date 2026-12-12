package com.seekerscan.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val SeekerBg = Color(0xFF060B0E)
val SeekerSurface = Color(0xFF0D171D)
val SeekerSurfaceAlt = Color(0xFF13222A)
val SeekerEmerald = Color(0xFF14F195)
val SeekerCyan = Color(0xFF00C2FF)
val SeekerAmber = Color(0xFFFBBF24)
val SeekerRose = Color(0xFFFB7185)
val SeekerText = Color(0xFFF1F7F6)
val SeekerMuted = Color(0xFF94A3B8)

private val SeekerDarkScheme = darkColorScheme(
    primary = SeekerEmerald,
    onPrimary = Color(0xFF04130D),
    secondary = SeekerCyan,
    onSecondary = Color(0xFF04130D),
    background = SeekerBg,
    onBackground = SeekerText,
    surface = SeekerSurface,
    onSurface = SeekerText,
    surfaceVariant = SeekerSurfaceAlt,
    onSurfaceVariant = SeekerMuted,
    error = SeekerRose
)

@Composable
fun SeekerScanTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = SeekerDarkScheme,
        content = content
    )
}
