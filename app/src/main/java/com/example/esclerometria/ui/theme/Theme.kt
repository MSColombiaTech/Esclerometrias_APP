package com.example.esclerometria.ui.theme

import android.app.Activity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat

// Paleta semántica de la app.
//
// Toda la UI debe consumir colores vía MaterialTheme.colorScheme.* para que el
// modo claro / oscuro del sistema se respete. Equivalencias con los antiguos
// tokens fijos (Slate / BrandSky / AmberGold / Emerald / Rose):
//   background            <- Slate950 (fondo de pantalla)
//   surface               <- Slate900 (tarjetas, diálogos)
//   surfaceContainer      <- Slate850 (cabeceras / pies de diálogo, sub-tarjetas)
//   surfaceContainerHigh  <- Slate800 (chips, campos, pistas de progreso)
//   outlineVariant        <- Slate700 (bordes y divisores)
//   outline               <- Slate600 (ejes de gráfico, bordes fuertes)
//   onSurfaceVariant      <- Slate300..500 (texto secundario)
//   onSurface             <- Slate50..200 / blanco (texto principal)
//   primary               <- BrandSky / BrandSkyLight
//   secondary             <- AmberGold
//   tertiary              <- EmeraldSuccess (estado "Cumple")
//   error                 <- RoseAlert (estado "No cumple")

// Esquemas estilo iOS: fondo agrupado (systemGroupedBackground) + tarjetas elevadas
// (secondarySystemGroupedBackground), tinte systemBlue, separadores finos.
private val DarkColorScheme = darkColorScheme(
    primary = BrandSkyLight,
    onPrimary = Color.White,
    primaryContainer = Color(0xFF0A2A4D),
    onPrimaryContainer = Color(0xFFBBDCFF),
    inversePrimary = BrandSkyDark,
    secondary = AmberGold,
    onSecondary = Color.Black,
    secondaryContainer = Color(0xFF4A2E00),
    onSecondaryContainer = AmberGoldLight,
    tertiary = EmeraldSuccess,
    onTertiary = Color.Black,
    tertiaryContainer = EmeraldSuccessBg,
    onTertiaryContainer = Color(0xFFB4F5C4),
    background = Slate950,
    onBackground = Color.White,
    surface = Slate900,
    onSurface = Color.White,
    surfaceVariant = Slate800,
    onSurfaceVariant = Slate400,
    surfaceTint = Color.Transparent,
    inverseSurface = Slate100,
    inverseOnSurface = Slate900,
    surfaceDim = Slate950,
    surfaceBright = Slate800,
    surfaceContainerLowest = Slate950,
    surfaceContainerLow = Slate900,
    surfaceContainer = Slate850,
    surfaceContainerHigh = Slate800,
    surfaceContainerHighest = Slate700,
    outline = Slate600,
    outlineVariant = Color(0xFF38383A),
    error = RoseAlert,
    onError = Color.White,
    errorContainer = RoseAlertBg,
    onErrorContainer = Color(0xFFFFC9C5),
    scrim = Color.Black
)

private val LightColorScheme = lightColorScheme(
    primary = BrandSkyDark,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFD9EBFF),
    onPrimaryContainer = Color(0xFF002E5C),
    inversePrimary = BrandSkyLight,
    secondary = AmberGoldDark,
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFFFE9C7),
    onSecondaryContainer = Color(0xFF4A2600),
    tertiary = Color(0xFF248A3D),
    onTertiary = Color.White,
    tertiaryContainer = Color(0xFFD5F5DC),
    onTertiaryContainer = Color(0xFF0B3D19),
    background = Slate100,
    onBackground = Color.Black,
    surface = Color.White,
    onSurface = Color.Black,
    surfaceVariant = Slate100,
    onSurfaceVariant = Slate600,
    surfaceTint = Color.Transparent,
    inverseSurface = Slate800,
    inverseOnSurface = Slate50,
    surfaceDim = Slate200,
    surfaceBright = Color.White,
    surfaceContainerLowest = Color.White,
    surfaceContainerLow = Slate50,
    surfaceContainer = Slate100,
    surfaceContainerHigh = Slate200,
    surfaceContainerHighest = Slate300,
    outline = Slate500,
    outlineVariant = Color(0xFFD8D8DC),
    error = Color(0xFFD70015),
    onError = Color.White,
    errorContainer = Color(0xFFFFE5E3),
    onErrorContainer = Color(0xFF5C0A06),
    scrim = Color.Black
)

/** Color del estado "Inválido" (violeta): no tiene rol equivalente en Material 3. */
val InvalidStatusColor = Color(0xFFAF52DE) // systemPurple

@Composable
fun EsclerometriaProTheme(
    // Respeta la preferencia del sistema (antes se forzaba siempre el tema oscuro).
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    val colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme
    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as Activity).window
            val insetsController = WindowCompat.getInsetsController(window, view)
            insetsController.isAppearanceLightStatusBars = !darkTheme
            insetsController.isAppearanceLightNavigationBars = !darkTheme
        }
    }

    MaterialTheme(
        colorScheme = colorScheme,
        typography = Typography,
        shapes = AppShapes,
        content = content
    )
}
