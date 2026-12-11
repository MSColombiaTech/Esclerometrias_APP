package com.example.esclerometria.ui.dialogs

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import com.example.esclerometria.R
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.esclerometria.ui.theme.*
import com.example.esclerometria.ui.components.IosBottomSheet
import com.example.esclerometria.ui.components.IosSheetFooter
import com.example.esclerometria.ui.components.IosSheetHeader

@Composable
fun NormativeInfoDialog(onDismiss: () -> Unit) {
    IosBottomSheet(onDismissRequest = onDismiss) { close ->
                IosSheetHeader(
                    title = stringResource(R.string.norms_title),
                    subtitle = "NTC 3692 / NSR-10 Título C / ASTM C805",
                    subtitleColor = MaterialTheme.colorScheme.secondary,
                    icon = Icons.Default.MenuBook,
                    iconTint = MaterialTheme.colorScheme.primary,
                    onClose = close,
                    closeContentDescription = stringResource(R.string.action_close)
                )

                // Scrollable Body
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .verticalScroll(rememberScrollState())
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    // Card 1: NTC 3692 / ASTM C805
                    Card(
                        shape = RoundedCornerShape(18.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(
                                "🛡️ NTC 3692 (ASTM C805) - Método del Número de Rebote",
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.primary,
                                fontSize = 14.sp
                            )
                            Text(
                                "Establece el procedimiento técnico para determinar el número de rebote en concreto endurecido mediante el esclerómetro Schmidt (Tipo N, 2.207 N·m):",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )

                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                NormBullet("Preparación Superficial: Pulir con piedra de carburo de silicio (carborundum) en un diámetro mínimo de 150 mm para remover la lechada.")
                                NormBullet("Malla de Ensayo: Tomar al menos 10 lecturas espaciadas al menos 25 mm (1 pulgada) entre sí y a más de 25 mm de los bordes.")
                                NormBullet("Criterio de Descarte: Descartar lecturas individuales que difieran en más de 6 unidades del promedio preliminar.")
                                NormBullet("Anulación del Ensayo: Si se descartan más de 2 lecturas de 10 (>20%), el ensayo se anula y debe repetirse en zona contigua.")
                                NormBullet("Yunque de Calibración: El equipo debe verificarse periódicamente en yunque templado con rebote 80 ± 2.")
                            }
                        }
                    }

                    // Card 2: NSR-10 Título C
                    Card(
                        shape = RoundedCornerShape(18.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(
                                "⚖️ NSR-10 Título C (Concreto Estructural) - Capítulo C.5",
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.secondary,
                                fontSize = 14.sp
                            )
                            Text(
                                "La NSR-10 define los criterios de aceptación y evaluación de uniformidad en estructuras:",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.tertiary.copy(alpha = 0.5f)),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Column(modifier = Modifier.padding(10.dp)) {
                                        Text("Zona Conforme (≥95%)", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.tertiary, fontSize = 12.sp)
                                        Text("Cumple con la resistencia de diseño especificada.", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }

                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.secondary.copy(alpha = 0.5f)),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Column(modifier = Modifier.padding(10.dp)) {
                                        Text("Zona Dudosa (80-95%)", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.secondary, fontSize = 12.sp)
                                        Text("Requiere verificar con testigos diamantados (NTC 3658).", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }
                            }
                        }
                    }

                    // Card 3: NTC 3658 Correlación Núcleos
                    Card(
                        shape = RoundedCornerShape(18.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(
                                "📄 Correlación con Núcleos Diamantados (NTC 3658 / ASTM C42)",
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.tertiary,
                                fontSize = 14.sp
                            )
                            Text(
                                "Para curvas in-situ calibradas, la NSR-10 recomienda extraer mínimo 3 núcleos diamantados por tipología y ajustar los coeficientes de la curva potencial:",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = MaterialTheme.colorScheme.surface,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(
                                    "f'c (MPa) = a · (R corregido)^b",
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.primary,
                                    fontSize = 14.sp,
                                    modifier = Modifier.padding(10.dp)
                                )
                            }
                        }
                    }
                }

                // Footer
                IosSheetFooter {
                    Button(
                        onClick = close,
                        shape = RoundedCornerShape(50),
                        colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary, contentColor = MaterialTheme.colorScheme.onPrimary),
                        contentPadding = PaddingValues(horizontal = 24.dp, vertical = 12.dp),
                        modifier = Modifier.testTag("btn_close_normative")
                    ) {
                        Text(stringResource(R.string.action_understood), fontWeight = FontWeight.SemiBold)
                    }
                }
    }
}

@Composable
fun NormBullet(text: String) {
    Row(modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp)) {
        Text("• ", color = MaterialTheme.colorScheme.secondary, fontWeight = FontWeight.Bold)
        Text(text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
    }
}
