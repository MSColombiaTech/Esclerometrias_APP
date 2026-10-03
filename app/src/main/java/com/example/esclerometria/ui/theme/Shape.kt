package com.example.esclerometria.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Shapes
import androidx.compose.ui.unit.dp

// Radios "continuos" grandes y consistentes, al estilo iOS:
//  extraSmall 10dp  -> campos de texto (OutlinedTextField), menús
//  small      12dp  -> chips, insignias
//  medium     16dp  -> tarjetas internas / celdas agrupadas
//  large      22dp  -> tarjetas principales
//  extraLarge 28dp  -> hojas (sheets) y diálogos
val AppShapes = Shapes(
    extraSmall = RoundedCornerShape(10.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(22.dp),
    extraLarge = RoundedCornerShape(28.dp)
)
