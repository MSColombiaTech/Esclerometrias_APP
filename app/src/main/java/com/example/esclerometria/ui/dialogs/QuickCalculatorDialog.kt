package com.example.esclerometria.ui.dialogs

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.example.esclerometria.R
import com.example.esclerometria.ui.components.IosBottomSheet
import com.example.esclerometria.ui.components.IosSheetFooter
import com.example.esclerometria.ui.components.IosSheetHeader
import com.example.esclerometria.model.ImpactAngle
import com.example.esclerometria.ui.theme.*
import com.example.esclerometria.utils.SclerometryNorms

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun QuickCalculatorDialog(onDismiss: () -> Unit) {
    var impactAngle by remember { mutableStateOf(ImpactAngle.HORIZONTAL) }
    var fcDesignMpa by remember { mutableDoubleStateOf(28.0) }
    val readings = remember { mutableStateListOf(36, 37, 35, 38, 36, 37, 39, 36, 37, 36) }

    val evaluation = remember(readings.toList(), impactAngle, fcDesignMpa) {
        SclerometryNorms.evaluateSclerometryTest(
            readings = readings.toList(),
            angle = impactAngle,
            fcDesignMpa = fcDesignMpa
        )
    }

    val focusManager = LocalFocusManager.current

    IosBottomSheet(onDismissRequest = onDismiss) { close ->
                IosSheetHeader(
                    title = stringResource(R.string.calc_title),
                    subtitle = stringResource(R.string.calc_subtitle),
                    icon = Icons.Default.Calculate,
                    iconTint = MaterialTheme.colorScheme.secondary,
                    onClose = close,
                    closeContentDescription = stringResource(R.string.action_close)
                )

              Column(
                  modifier = Modifier
                      .weight(1f, fill = false)
                      .verticalScroll(rememberScrollState())
                      .imePadding()
              ) {
                // Body
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    // Result Card
                    LiveCalculationCard(evaluation = evaluation, fcDesignMpa = fcDesignMpa)

                    // Angle Selector
                    Text(stringResource(R.string.calc_angle), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        ImpactAngle.entries.forEach { angle ->
                            FilterChip(
                                selected = impactAngle == angle,
                                onClick = { impactAngle = angle },
                                label = { Text("${angle.icon} ${angle.label}", fontSize = 13.sp) },
                                shape = RoundedCornerShape(50),
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = MaterialTheme.colorScheme.primary,
                                    selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                                )
                            )
                        }
                    }

                    // f'c Design input
                    OutlinedTextField(
                        value = "$fcDesignMpa",
                        onValueChange = { fcDesignMpa = it.toDoubleOrNull() ?: fcDesignMpa },
                        label = { Text(stringResource(R.string.calc_fc_design)) },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = ImeAction.Next),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    // 10 Readings
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(stringResource(R.string.calc_readings), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        TextButton(
                            onClick = {
                                for (i in readings.indices) readings[i] = (33..40).random()
                            }
                        ) {
                            Text(stringResource(R.string.calc_random), fontSize = 13.sp, color = MaterialTheme.colorScheme.primary)
                        }
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        for (row in 0..1) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                for (col in 0..4) {
                                    val index = row * 5 + col
                                    if (index < readings.size) {
                                        val isExcluded = evaluation.excludedIndices.contains(index)
                                        val isLast = index == readings.size - 1
                                        val readingDescription = if (isExcluded) {
                                            stringResource(R.string.cd_reading_input_excluded, index + 1, readings.size)
                                        } else {
                                            stringResource(R.string.cd_reading_input, index + 1, readings.size)
                                        }
                                        OutlinedTextField(
                                            value = if (readings[index] == 0) "" else "${readings[index]}",
                                            onValueChange = { newVal ->
                                                val digits = newVal.filter { it.isDigit() }.take(2)
                                                readings[index] = digits.toIntOrNull() ?: 0
                                                if (digits.length == 2) {
                                                    if (isLast) focusManager.clearFocus()
                                                    else focusManager.moveFocus(FocusDirection.Next)
                                                }
                                            },
                                            keyboardOptions = KeyboardOptions(
                                                keyboardType = KeyboardType.Number,
                                                imeAction = if (isLast) ImeAction.Done else ImeAction.Next
                                            ),
                                            singleLine = true,
                                            colors = OutlinedTextFieldDefaults.colors(
                                                focusedBorderColor = if (isExcluded) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary,
                                                unfocusedBorderColor = if (isExcluded) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.outlineVariant,
                                                focusedTextColor = if (isExcluded) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface,
                                                unfocusedTextColor = if (isExcluded) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface
                                            ),
                                            modifier = Modifier
                                                .weight(1f)
                                                .semantics { contentDescription = readingDescription }
                                        )
                                    }
                                }
                            }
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
                        modifier = Modifier.testTag("btn_close_calc")
                    ) {
                        Text(stringResource(R.string.action_done), fontWeight = FontWeight.SemiBold)
                    }
                }
    }
}
