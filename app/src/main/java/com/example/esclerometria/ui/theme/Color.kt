package com.example.esclerometria.ui.theme

import androidx.compose.ui.graphics.Color

// Paleta estilo iOS (Human Interface Guidelines).
// Se conservan los nombres históricos de los tokens para no romper referencias,
// pero sus valores son ahora los grises neutros del sistema iOS y sus colores de acento.

// Grises del sistema (systemGray / systemGroupedBackground, claro -> oscuro)
val Slate950 = Color(0xFF000000) // systemBackground (oscuro)
val Slate900 = Color(0xFF1C1C1E) // secondarySystemBackground (oscuro): tarjetas
val Slate850 = Color(0xFF242426) // contenedores intermedios (oscuro)
val Slate800 = Color(0xFF2C2C2E) // tertiarySystemBackground (oscuro): campos, chips
val Slate700 = Color(0xFF3A3A3C) // separadores opacos (oscuro)
val Slate600 = Color(0xFF545458) // ejes / bordes fuertes; texto secundario en claro (>= 7:1)
val Slate500 = Color(0xFF8E8E93) // systemGray
val Slate400 = Color(0xFFAEAEB2) // systemGray2: texto secundario en oscuro
val Slate300 = Color(0xFFC7C7CC) // systemGray3 / separador opaco (claro)
val Slate200 = Color(0xFFE5E5EA) // systemGray5
val Slate100 = Color(0xFFF2F2F7) // systemGroupedBackground (claro)
val Slate50 = Color(0xFFF9F9FB)

// systemBlue (tinte principal). La variante "Dark" está oscurecida para 4.5:1 con texto blanco.
val BrandSky = Color(0xFF007AFF)
val BrandSkyLight = Color(0xFF0A84FF)
val BrandSkyDark = Color(0xFF0066D6)

// systemOrange
val AmberGold = Color(0xFFFF9F0A)
val AmberGoldLight = Color(0xFFFFD60A)
val AmberGoldDark = Color(0xFFB25000)

// systemGreen
val EmeraldSuccess = Color(0xFF30D158)
val EmeraldSuccessBg = Color(0xFF0D3B1E)

// systemRed
val RoseAlert = Color(0xFFFF453A)
val RoseAlertBg = Color(0xFF4A1310)

// systemYellow
val WarningYellow = Color(0xFFFFCC00)
val WarningYellowBg = Color(0xFF4A3B00)
