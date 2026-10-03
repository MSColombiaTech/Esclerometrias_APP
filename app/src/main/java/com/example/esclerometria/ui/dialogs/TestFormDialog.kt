package com.example.esclerometria.ui.dialogs

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.ContextCompat
import com.example.esclerometria.R
import com.example.esclerometria.model.*
import com.example.esclerometria.ui.components.AppDropdownField
import com.example.esclerometria.ui.components.IosPageSheet
import com.example.esclerometria.ui.components.IosSheetFooter
import com.example.esclerometria.ui.components.IosSheetHeader
import com.example.esclerometria.ui.theme.InvalidStatusColor
import com.example.esclerometria.utils.SclerometryNorms
import java.io.ByteArrayOutputStream

// Rango real de un rebote esclerométrico individual: en la práctica nunca se observan valores
// fuera de 10-99 con un esclerómetro tipo N/L estándar (NTC 3692 / ASTM C805).
private const val MIN_REBOUND_READING = 10
private const val MAX_REBOUND_READING = 99

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun TestFormDialog(
    projectId: String,
    initialTest: SclerometryTest?,
    onDismiss: () -> Unit,
    onSave: (SclerometryTest) -> Unit
) {
    var elementTag by remember { mutableStateOf(initialTest?.elementTag ?: "") }
    var elementType by remember { mutableStateOf(initialTest?.elementType ?: ElementType.COLUMNA) }
    var levelAxis by remember { mutableStateOf(initialTest?.levelAxis ?: "Nivel 1 / Eje A-1") }
    var fcDesignMpa by remember { mutableDoubleStateOf(initialTest?.fcDesignMpa ?: 28.0) }
    var concreteAgeDays by remember { mutableIntStateOf(initialTest?.concreteAgeDays ?: 28) }
    var impactAngle by remember { mutableStateOf(initialTest?.impactAngle ?: ImpactAngle.HORIZONTAL) }
    var surfaceCondition by remember { mutableStateOf(initialTest?.surfaceCondition ?: SurfaceCondition.CARBORUNDUM) }
    var curveModel by remember { mutableStateOf(initialTest?.curveModel ?: CurveModel.PROCEQ_N_STANDARD) }
    var customA by remember { mutableDoubleStateOf(initialTest?.customA ?: 0.0245) }
    var customB by remember { mutableDoubleStateOf(initialTest?.customB ?: 2.052) }
    var customC by remember { mutableDoubleStateOf(initialTest?.customC ?: 0.0) }
    var upvKmS by remember { mutableDoubleStateOf(initialTest?.ultrasonicPulseVelocity ?: 0.0) }
    var carbonationDepthMm by remember { mutableDoubleStateOf(initialTest?.carbonationDepthMm ?: 1.0) }
    var moistureFactor by remember { mutableDoubleStateOf(initialTest?.moistureFactor ?: 1.0) }
    var formworkFactor by remember { mutableDoubleStateOf(initialTest?.formworkFactor ?: 1.0) }
    var coreCalibrationData by remember { mutableStateOf(initialTest?.coreCalibrationData ?: "32:24.5; 36:31.2; 40:38.9") }
    var showCoreFittingDialog by remember { mutableStateOf(false) }
    var operatorName by remember { mutableStateOf(initialTest?.operatorName ?: "Ing. Fredy Piraquive") }
    var notes by remember { mutableStateOf(initialTest?.notes ?: "") }
    var showElementTagRequiredError by remember { mutableStateOf(false) }
    // Registro fotográfico de campo (una o varias fotos por ensayo, distinto de la foto general
    // del proyecto en ProjectFormDialog.kt): mismo patrón de captura/permiso de cámara ya
    // probado ahí, pero acumulando en una lista en vez de reemplazar un único valor.
    val photos = remember { mutableStateListOf<TestPhoto>().apply { addAll(initialTest?.photos ?: emptyList()) } }

    val colors = MaterialTheme.colorScheme
    val context = LocalContext.current

    val cameraLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.TakePicturePreview()
    ) { bitmap: Bitmap? ->
        if (bitmap != null) {
            val stream = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.JPEG, 72, stream)
            val base64 = Base64.encodeToString(stream.toByteArray(), Base64.NO_WRAP)
            photos.add(
                TestPhoto(
                    id = "photo-${System.currentTimeMillis()}-${(100..999).random()}",
                    dataUrl = "data:image/jpeg;base64,$base64",
                    caption = "Ensayo ${elementTag.ifBlank { "Elemento" }}",
                    timestamp = System.currentTimeMillis()
                )
            )
        }
    }

    val cameraPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            cameraLauncher.launch(null)
        } else {
            android.widget.Toast.makeText(
                context,
                "Permiso de cámara denegado. Actívalo en Ajustes > Apps > Esclerometría Pro > Permisos.",
                android.widget.Toast.LENGTH_LONG
            ).show()
        }
    }

    fun captureTestPhoto() {
        val hasPermission = ContextCompat.checkSelfPermission(
            context, Manifest.permission.CAMERA
        ) == PackageManager.PERMISSION_GRANTED
        if (hasPermission) cameraLauncher.launch(null)
        else cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
    }
    val focusManager = LocalFocusManager.current

    // 10-12 readings state
    val initialReadings = remember {
        val list = initialTest?.readings?.toMutableList() ?: mutableListOf(36, 37, 35, 38, 36, 37, 39, 36, 37, 36)
        while (list.size < 10) list.add(35)
        list
    }
    val readings = remember { mutableStateListOf<Int>().apply { addAll(initialReadings) } }
    // Estado de edición de cada recuadro R-# (controla el vaciado del campo al enfocar; ver sección 5 abajo).
    val readingFieldValues = remember {
        initialReadings.map { value ->
            mutableStateOf(TextFieldValue(if (value == 0) "" else "$value"))
        }
    }
    // Vaciado al enfocar un recuadro R-# con valor existente: se defiere con LaunchedEffect
    // DESPUÉS de que la conexión del teclado (IME) se establezca — hacerlo de forma síncrona
    // dentro de onFocusChanged pierde la carrera contra el estado interno del teclado en
    // algunos fabricantes (confirmado con toques reales en Samsung: la limpieza no se aplicaba).
    //
    // OJO — IMPORTANTE: este efecto es UN SOLO LaunchedEffect compartido por los 10 campos
    // (no uno por campo). Una primera versión usaba un LaunchedEffect independiente POR CAMPO,
    // y con toques rápidos y seguidos (como escribe un usuario real, no toques lentos uno a la
    // vez) esos 10 efectos independientes competían entre sí: el vaciado de un campo "viejo"
    // podía aplicarse DESPUÉS del vaciado del campo recién tocado, mostrando visualmente el
    // estado equivocado (confirmado con video "mostrar toques" del usuario: el borde/vaciado
    // mostrado no correspondía al toque más reciente). Con una única key compartida
    // (pendingClearIndex), Compose garantiza que solo hay UN efecto en vuelo a la vez: cada
    // nuevo valor cancela el anterior antes de lanzar el siguiente, sin importar qué tan rápido
    // lleguen los toques.
    var pendingClearIndex by remember { mutableIntStateOf(-1) }
    LaunchedEffect(pendingClearIndex) {
        val i = pendingClearIndex
        if (i in readingFieldValues.indices && readingFieldValues[i].value.text.isNotEmpty()) {
            readingFieldValues[i].value = TextFieldValue("")
        }
    }
    // Avance de foco entre recuadros R-#: también se defiere con LaunchedEffect por la misma
    // razón que el vaciado de arriba — llamar a FocusManager.moveFocus()/FocusRequester.requestFocus()
    // de forma SÍNCRONA dentro de onValueChange (disparado por el teclado del fabricante) perdía la
    // carrera y el foco se quedaba en el campo actual (confirmado con toques reales: al completar un
    // segundo dígito el cursor no saltaba al siguiente recuadro). -2 = cerrar teclado (último campo).
    val readingFocusRequesters = remember { List(10) { FocusRequester() } }
    var pendingReadingFocus by remember { mutableIntStateOf(-1) }
    LaunchedEffect(pendingReadingFocus) {
        when {
            pendingReadingFocus in readingFocusRequesters.indices -> {
                readingFocusRequesters[pendingReadingFocus].requestFocus()
                pendingReadingFocus = -1
            }
            pendingReadingFocus == -2 -> {
                focusManager.clearFocus()
                pendingReadingFocus = -1
            }
        }
    }

    // Live reactive calculation (caja negra: misma llamada y mismos parámetros)
    val evaluation = remember(
        readings.toList(),
        impactAngle,
        fcDesignMpa,
        curveModel,
        customA,
        customB,
        customC,
        upvKmS,
        carbonationDepthMm,
        moistureFactor,
        formworkFactor
    ) {
        SclerometryNorms.evaluateSclerometryTest(
            readings = readings.toList(),
            angle = impactAngle,
            fcDesignMpa = fcDesignMpa,
            model = curveModel,
            customA = customA,
            customB = customB,
            customC = customC,
            upvKmS = upvKmS,
            carbonationDepthMm = carbonationDepthMm,
            moistureFactor = moistureFactor,
            formworkFactor = formworkFactor
        )
    }

    // Hoja de página estilo iOS (sube desde abajo). No se cierra con gestos para no perder lecturas.
    IosPageSheet(onDismissRequest = onDismiss) {
                IosSheetHeader(
                    title = if (initialTest == null) stringResource(R.string.test_form_title_new)
                    else stringResource(R.string.test_form_title_edit, initialTest.elementTag),
                    icon = Icons.Default.Science,
                    iconTint = colors.primary,
                    onClose = onDismiss,
                    closeContentDescription = stringResource(R.string.action_close)
                )

                // Scrollable Form Body
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .verticalScroll(rememberScrollState())
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    // Live Calculation Status Banner
                    LiveCalculationCard(evaluation = evaluation, fcDesignMpa = fcDesignMpa)

                    // 1. Element Identification
                    SectionTitle(stringResource(R.string.test_form_section_element), colors.primary)

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = elementTag,
                            onValueChange = { elementTag = it },
                            label = { Text(stringResource(R.string.test_form_element_code)) },
                            placeholder = { Text(stringResource(R.string.test_form_element_code_hint)) },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                            modifier = Modifier.weight(1f).testTag("input_element_tag")
                        )

                        AppDropdownField(
                            label = stringResource(R.string.test_form_element_type),
                            options = ElementType.entries,
                            selected = elementType,
                            optionLabel = { it.label },
                            onSelected = { elementType = it },
                            modifier = Modifier.weight(1f)
                        )
                    }

                    OutlinedTextField(
                        value = levelAxis,
                        onValueChange = { levelAxis = it },
                        label = { Text(stringResource(R.string.test_form_level_axis)) },
                        placeholder = { Text(stringResource(R.string.test_form_level_axis_hint)) },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                        modifier = Modifier.fillMaxWidth()
                    )

                    // 2. Concrete Design & Age
                    SectionTitle(stringResource(R.string.test_form_section_concrete), colors.secondary)

                    // Preset chips (cuadrícula que envuelve: todas las opciones visibles, sin scroll oculto)
                    Text(stringResource(R.string.test_form_fc_presets), style = MaterialTheme.typography.labelSmall, color = colors.onSurfaceVariant)
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        // Modo diagnóstico: sin f'c de diseño de referencia (patología / estructuras existentes).
                        // El motor de cálculo (SclerometryNorms) ya interpreta fcDesignMpa == 0.0 como "sin diseño"
                        // y reporta TestStatus.DIAGNOSTICO sin calificación de conformidad porcentual.
                        FilterChip(
                            shape = RoundedCornerShape(50),
                            selected = fcDesignMpa == 0.0,
                            onClick = { fcDesignMpa = 0.0 },
                            label = { Text(stringResource(R.string.test_form_fc_diagnostic), fontSize = 12.sp) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = colors.primary,
                                selectedLabelColor = colors.onPrimary
                            )
                        )
                        SclerometryNorms.COLOMBIAN_CONCRETE_PRESETS.forEach { preset ->
                            FilterChip(
                                shape = RoundedCornerShape(50),
                                selected = fcDesignMpa == preset.mpa,
                                onClick = { fcDesignMpa = preset.mpa },
                                label = { Text("${preset.mpa} MPa (${preset.psi} PSI)", fontSize = 12.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = colors.secondary,
                                    selectedLabelColor = colors.onSecondary
                                )
                            )
                        }
                    }

                    if (fcDesignMpa == 0.0) {
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = colors.primary.copy(alpha = 0.1f),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                stringResource(R.string.test_form_fc_diagnostic_notice),
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.onSurface,
                                modifier = Modifier.padding(10.dp)
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = "$fcDesignMpa",
                            onValueChange = { fcDesignMpa = it.toDoubleOrNull() ?: fcDesignMpa },
                            label = { Text(stringResource(R.string.test_form_fc_design)) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = ImeAction.Next),
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )

                        OutlinedTextField(
                            value = "$concreteAgeDays",
                            onValueChange = { concreteAgeDays = it.toIntOrNull() ?: concreteAgeDays },
                            label = { Text(stringResource(R.string.test_form_age_days)) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Next),
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                    }

                    // 3. Impact Angle Selector — cuadrícula fija (FlowRow): las 5 opciones siempre visibles
                    SectionTitle(stringResource(R.string.test_form_section_angle), colors.primary)
                    FlowRow(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        ImpactAngle.entries.forEach { angle ->
                            FilterChip(
                                shape = RoundedCornerShape(50),
                                selected = impactAngle == angle,
                                onClick = { impactAngle = angle },
                                label = { Text("${angle.icon} ${angle.label}", fontSize = 13.sp) },
                                leadingIcon = if (impactAngle == angle) {
                                    { Icon(Icons.Default.Check, contentDescription = null, modifier = Modifier.size(16.dp)) }
                                } else null,
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = colors.primary,
                                    selectedLabelColor = colors.onPrimary,
                                    selectedLeadingIconColor = colors.onPrimary
                                )
                            )
                        }
                    }
                    Text(
                        text = impactAngle.description,
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.onSurfaceVariant
                    )

                    // 4. Per-Element Calibration Curve (NTC 3692 / NSR-10 / ISO 1920-7)
                    Card(
                        shape = RoundedCornerShape(12.dp),
                        colors = CardDefaults.cardColors(containerColor = colors.surfaceContainer),
                        border = BorderStroke(1.dp, colors.primary.copy(alpha = 0.5f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Icon(Icons.Default.Tune, contentDescription = null, tint = colors.primary, modifier = Modifier.size(18.dp))
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(
                                        stringResource(R.string.test_form_section_curve),
                                        fontWeight = FontWeight.Bold,
                                        color = colors.onSurface,
                                        fontSize = 14.sp,
                                        modifier = Modifier.semantics { heading() }
                                    )
                                }
                                Surface(
                                    shape = RoundedCornerShape(4.dp),
                                    color = colors.primary.copy(alpha = 0.15f)
                                ) {
                                    Text(
                                        "NSR-10 / ISO 1920-7",
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = colors.primary,
                                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                    )
                                }
                            }

                            AppDropdownField(
                                label = stringResource(R.string.test_form_curve_model),
                                options = CurveModel.entries,
                                selected = curveModel,
                                optionLabel = { it.label },
                                onSelected = { curveModel = it },
                                modifier = Modifier.fillMaxWidth()
                            )

                            Surface(
                                shape = RoundedCornerShape(6.dp),
                                color = colors.surface,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(
                                    text = stringResource(R.string.test_form_active_equation, evaluation.formulaUsed),
                                    style = MaterialTheme.typography.labelSmall,
                                    fontFamily = FontFamily.Monospace,
                                    color = colors.secondary,
                                    modifier = Modifier.padding(8.dp)
                                )
                            }

                            // Dynamic inputs according to model
                            if (curveModel == CurveModel.CUSTOM_CALIBRATED) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    OutlinedTextField(
                                        value = "$customA",
                                        onValueChange = { customA = it.toDoubleOrNull() ?: customA },
                                        label = { Text(stringResource(R.string.test_form_coef_a)) },
                                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = ImeAction.Next),
                                        singleLine = true,
                                        modifier = Modifier.weight(1f)
                                    )
                                    OutlinedTextField(
                                        value = "$customB",
                                        onValueChange = { customB = it.toDoubleOrNull() ?: customB },
                                        label = { Text(stringResource(R.string.test_form_coef_b)) },
                                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = ImeAction.Next),
                                        singleLine = true,
                                        modifier = Modifier.weight(1f)
                                    )
                                }
                                FilledTonalButton(
                                    onClick = { showCoreFittingDialog = true },
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Icon(Icons.Default.AutoFixHigh, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(stringResource(R.string.test_form_fit_cores), fontSize = 13.sp)
                                }
                            }

                            if (curveModel == CurveModel.SONREB_COMBINED) {
                                OutlinedTextField(
                                    value = if (upvKmS == 0.0) "" else "$upvKmS",
                                    onValueChange = { upvKmS = it.toDoubleOrNull() ?: 0.0 },
                                    label = { Text(stringResource(R.string.test_form_upv)) },
                                    placeholder = { Text(stringResource(R.string.test_form_upv_hint)) },
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = ImeAction.Next),
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }

                            // Environmental & Pathological Factors
                            OutlinedTextField(
                                value = "$carbonationDepthMm",
                                onValueChange = { carbonationDepthMm = it.toDoubleOrNull() ?: carbonationDepthMm },
                                label = { Text(stringResource(R.string.test_form_carbonation)) },
                                placeholder = { Text(stringResource(R.string.test_form_carbonation_hint)) },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = ImeAction.Next),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )

                            val moistureOptions = listOf(1.0, 1.15)
                            val moistureDry = stringResource(R.string.test_form_moisture_dry)
                            val moistureWet = stringResource(R.string.test_form_moisture_wet)
                            AppDropdownField(
                                label = stringResource(R.string.test_form_moisture),
                                options = moistureOptions,
                                selected = if (moistureFactor == 1.0) 1.0 else 1.15,
                                optionLabel = { if (it == 1.0) moistureDry else moistureWet },
                                onSelected = { moistureFactor = it },
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    }

                    // 5. 10 Readings Input Grid
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        SectionTitle(
                            stringResource(R.string.test_form_section_readings),
                            colors.tertiary,
                            modifier = Modifier.weight(1f)
                        )
                        TextButton(
                            onClick = {
                                // Random realistic readings around 36
                                for (i in readings.indices) {
                                    val simulated = (34..39).random()
                                    readings[i] = simulated
                                    readingFieldValues[i].value = TextFieldValue("$simulated")
                                }
                            }
                        ) {
                            Text(stringResource(R.string.test_form_simulate), fontSize = 13.sp, color = colors.secondary)
                        }
                    }
                    Text(
                        stringResource(R.string.test_form_readings_hint),
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.onSurfaceVariant
                    )

                    // 10 reading boxes in 2 rows of 5 — teclado numérico, auto-avance al completar 2 dígitos,
                    // selección automática del contenido al enfocar (para sobrescribir sin borrar primero),
                    // y rango válido de rebote esclerométrico real: 10-99.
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
                                        val fieldValue = readingFieldValues[index]

                                        Column(
                                            modifier = Modifier.weight(1f),
                                            horizontalAlignment = Alignment.CenterHorizontally
                                        ) {
                                            Text(
                                                "R-${index + 1}",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = if (isExcluded) colors.error else colors.onSurfaceVariant
                                            )
                                            OutlinedTextField(
                                                value = fieldValue.value,
                                                onValueChange = { newVal ->
                                                    val digits = newVal.text.filter { it.isDigit() }.take(2)
                                                    // Al completar 2 dígitos el valor queda fijo en el rango real 10-99
                                                    // (los rebotes esclerométricos nunca son < 10 ni > 99 en la práctica).
                                                    val committed = if (digits.length == 2) {
                                                        digits.toInt().coerceIn(MIN_REBOUND_READING, MAX_REBOUND_READING)
                                                    } else {
                                                        digits.toIntOrNull() ?: 0
                                                    }
                                                    readings[index] = committed
                                                    fieldValue.value = TextFieldValue(
                                                        text = if (committed == 0) "" else "$committed",
                                                        selection = TextRange(if (committed == 0) 0 else "$committed".length)
                                                    )
                                                    if (digits.length == 2) {
                                                        // Diferido vía LaunchedEffect (ver declaración de
                                                        // pendingReadingFocus arriba): no se llama al foco
                                                        // directamente acá.
                                                        pendingReadingFocus = if (isLast) -2 else index + 1
                                                    }
                                                },
                                                keyboardOptions = KeyboardOptions(
                                                    keyboardType = KeyboardType.Number,
                                                    imeAction = if (isLast) ImeAction.Done else ImeAction.Next
                                                ),
                                                keyboardActions = KeyboardActions(
                                                    onNext = { pendingReadingFocus = if (isLast) -2 else index + 1 },
                                                    onDone = { pendingReadingFocus = -2 }
                                                ),
                                                singleLine = true,
                                                textStyle = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Bold),
                                                colors = OutlinedTextFieldDefaults.colors(
                                                    focusedBorderColor = if (isExcluded) colors.error else colors.primary,
                                                    unfocusedBorderColor = if (isExcluded) colors.error else colors.outlineVariant,
                                                    focusedContainerColor = if (isExcluded) colors.error.copy(alpha = 0.15f) else colors.surfaceContainerHigh,
                                                    unfocusedContainerColor = if (isExcluded) colors.error.copy(alpha = 0.15f) else colors.surfaceContainerHigh,
                                                    focusedTextColor = if (isExcluded) colors.error else colors.onSurface,
                                                    unfocusedTextColor = if (isExcluded) colors.error else colors.onSurface
                                                ),
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .focusRequester(readingFocusRequesters[index])
                                                    .semantics { contentDescription = readingDescription }
                                                    .testTag("reading_input_${index + 1}")
                                                    .onFocusChanged { state ->
                                                        if (state.isFocused) {
                                                            // Dispara el vaciado vía el ÚNICO LaunchedEffect
                                                            // compartido (pendingClearIndex) — nunca de forma
                                                            // síncrona acá (ver comentario en su declaración).
                                                            pendingClearIndex = index
                                                        } else {
                                                            // Restaurar/ajustar al perder el foco SÍ es seguro
                                                            // hacerlo de forma síncrona: el campo que pierde el
                                                            // foco no está peleando por una sesión de teclado
                                                            // nueva (esa carrera solo existe al GANAR foco).
                                                            when {
                                                                // El usuario entró y salió sin escribir nada: se
                                                                // restaura el valor anterior (no se pierde el dato).
                                                                fieldValue.value.text.isBlank() -> {
                                                                    fieldValue.value = TextFieldValue(
                                                                        if (readings[index] == 0) "" else "${readings[index]}"
                                                                    )
                                                                }
                                                                // Un solo dígito tecleado (< 10): se ajusta al
                                                                // mínimo real de rebote esclerométrico.
                                                                readings[index] in 1 until MIN_REBOUND_READING -> {
                                                                    readings[index] = MIN_REBOUND_READING
                                                                    fieldValue.value = TextFieldValue("$MIN_REBOUND_READING")
                                                                }
                                                            }
                                                        }
                                                    }
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // 6. Registro Fotográfico de Campo (una o varias fotos por ensayo)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        SectionTitle(
                            stringResource(R.string.test_form_section_photos, photos.size),
                            colors.tertiary,
                            modifier = Modifier.weight(1f)
                        )
                        Button(
                            onClick = { captureTestPhoto() },
                            colors = ButtonDefaults.buttonColors(containerColor = colors.primary, contentColor = colors.onPrimary),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                            shape = RoundedCornerShape(50)
                        ) {
                            Icon(Icons.Default.CameraAlt, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(
                                stringResource(R.string.test_form_add_photo),
                                fontSize = 12.sp,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }

                    if (photos.isEmpty()) {
                        Text(
                            stringResource(R.string.test_form_photos_empty),
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.onSurfaceVariant,
                            fontStyle = androidx.compose.ui.text.font.FontStyle.Italic
                        )
                    } else {
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            photos.forEach { photo ->
                                val photoBitmap = remember(photo.id) {
                                    runCatching {
                                        val b64 = photo.dataUrl.substringAfter(",")
                                        val bytes = Base64.decode(b64, Base64.NO_WRAP)
                                        android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                                    }.getOrNull()
                                }
                                Box(
                                    modifier = Modifier
                                        .size(100.dp)
                                        .clip(RoundedCornerShape(14.dp))
                                        .border(1.dp, colors.outlineVariant, RoundedCornerShape(14.dp))
                                ) {
                                    if (photoBitmap != null) {
                                        Image(
                                            bitmap = photoBitmap.asImageBitmap(),
                                            contentDescription = photo.caption,
                                            modifier = Modifier.fillMaxSize()
                                        )
                                    }
                                    IconButton(
                                        onClick = { photos.remove(photo) },
                                        modifier = Modifier
                                            .align(Alignment.TopEnd)
                                            .padding(2.dp)
                                            .size(28.dp)
                                            .background(Color.Black.copy(alpha = 0.5f), RoundedCornerShape(8.dp))
                                    ) {
                                        Icon(
                                            Icons.Default.Delete,
                                            contentDescription = "Eliminar foto",
                                            tint = Color.White,
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }

                    // 7. Operator & Notes
                    OutlinedTextField(
                        value = operatorName,
                        onValueChange = { operatorName = it },
                        label = { Text(stringResource(R.string.test_form_operator)) },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                        modifier = Modifier.fillMaxWidth()
                    )

                    OutlinedTextField(
                        value = notes,
                        onValueChange = { notes = it },
                        label = { Text(stringResource(R.string.test_form_notes)) },
                        placeholder = { Text(stringResource(R.string.test_form_notes_hint)) },
                        maxLines = 3,
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                // Dialog Footer Action Buttons
                IosSheetFooter {
                    TextButton(onClick = onDismiss) {
                        Text(stringResource(R.string.action_cancel), color = colors.primary)
                    }
                    Spacer(modifier = Modifier.width(8.dp))
                    Button(
                        onClick = {
                            if (elementTag.isBlank()) {
                                showElementTagRequiredError = true
                                return@Button
                            }
                            val testId = initialTest?.id ?: "t-${System.currentTimeMillis()}"
                            val newTest = SclerometryTest(
                                id = testId,
                                projectId = projectId,
                                elementTag = elementTag.trim(),
                                elementType = elementType,
                                levelAxis = levelAxis.trim(),
                                fcDesignMpa = fcDesignMpa,
                                fcDesignPsi = SclerometryNorms.mpaToPsi(fcDesignMpa),
                                concreteAgeDays = concreteAgeDays,
                                hammerModel = "Schmidt Original Tipo N (2.207 Nm)",
                                hammerSerial = "SCH-N-88492-COL",
                                impactAngle = impactAngle,
                                surfaceCondition = surfaceCondition,
                                carbonationDepthMm = carbonationDepthMm,
                                curveModel = curveModel,
                                customA = customA,
                                customB = customB,
                                customC = customC,
                                ultrasonicPulseVelocity = upvKmS,
                                moistureFactor = moistureFactor,
                                formworkFactor = formworkFactor,
                                uncertaintyMpa = evaluation.uncertaintyMpa,
                                coreCalibrationData = coreCalibrationData,
                                readings = readings.toList(),
                                excludedIndices = evaluation.excludedIndices,
                                meanRaw = evaluation.meanRaw,
                                correctionAngle = evaluation.correctionAngle,
                                meanCorrected = evaluation.meanCorrected,
                                stdDev = evaluation.stdDev,
                                cov = evaluation.cov,
                                estimatedFcMpa = evaluation.estimatedFcMpa,
                                estimatedFcKgcm2 = evaluation.estimatedFcKgcm2,
                                estimatedFcPsi = evaluation.estimatedFcPsi,
                                complianceRatio = evaluation.complianceRatio,
                                status = evaluation.status,
                                statusNotes = evaluation.statusNotes,
                                photos = photos.toList(),
                                notes = notes.trim(),
                                operatorName = operatorName.trim(),
                                createdAt = initialTest?.createdAt ?: System.currentTimeMillis(),
                                updatedAt = System.currentTimeMillis()
                            )
                            onSave(newTest)
                        },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = colors.primary,
                            contentColor = colors.onPrimary
                        ),
                        shape = RoundedCornerShape(50),
                        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 12.dp),
                        modifier = Modifier.testTag("btn_save_test")
                    ) {
                        Icon(Icons.Default.Save, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(stringResource(R.string.test_form_save), fontWeight = FontWeight.SemiBold)
                    }
                }
    }

    // Modal to fit regression coefficients from Core drilling results
    if (showCoreFittingDialog) {
        var dataInput by remember { mutableStateOf(coreCalibrationData) }
        var regressionResult by remember { mutableStateOf<Triple<Double, Double, Double>?>(null) }

        AlertDialog(
            onDismissRequest = { showCoreFittingDialog = false },
            title = {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.Analytics, contentDescription = null, tint = colors.secondary)
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(stringResource(R.string.core_fit_title), fontSize = 16.sp, fontWeight = FontWeight.Bold)
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        stringResource(R.string.core_fit_body),
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.onSurfaceVariant
                    )
                    OutlinedTextField(
                        value = dataInput,
                        onValueChange = {
                            dataInput = it
                            regressionResult = SclerometryNorms.fitPowerRegressionFromCoreData(it)
                        },
                        label = { Text(stringResource(R.string.core_fit_input_label)) },
                        placeholder = { Text(stringResource(R.string.core_fit_input_hint)) },
                        modifier = Modifier.fillMaxWidth()
                    )

                    val fit = regressionResult ?: SclerometryNorms.fitPowerRegressionFromCoreData(dataInput)
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = colors.surfaceContainer,
                        border = BorderStroke(1.dp, colors.secondary.copy(alpha = 0.5f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(10.dp)) {
                            Text(
                                stringResource(R.string.core_fit_curve, fit.first.toString(), fit.second.toString()),
                                fontWeight = FontWeight.Bold,
                                color = colors.secondary,
                                fontSize = 14.sp
                            )
                            Text(
                                stringResource(R.string.core_fit_r2, fit.third.toString()),
                                style = MaterialTheme.typography.labelSmall,
                                color = colors.onSurfaceVariant
                            )
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val fit = regressionResult ?: SclerometryNorms.fitPowerRegressionFromCoreData(dataInput)
                        customA = fit.first
                        customB = fit.second
                        coreCalibrationData = dataInput
                        showCoreFittingDialog = false
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = colors.secondary,
                        contentColor = colors.onSecondary
                    )
                ) {
                    Text(stringResource(R.string.core_fit_apply), fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showCoreFittingDialog = false }) {
                    Text(stringResource(R.string.action_cancel), color = colors.onSurfaceVariant)
                }
            },
            containerColor = colors.surface
        )
    }

    if (showElementTagRequiredError) {
        AlertDialog(
            onDismissRequest = { showElementTagRequiredError = false },
            title = { Text(stringResource(R.string.test_form_element_tag_required_title)) },
            text = { Text(stringResource(R.string.test_form_element_tag_required_message)) },
            confirmButton = {
                TextButton(onClick = { showElementTagRequiredError = false }) {
                    Text(stringResource(R.string.action_understood))
                }
            }
        )
    }
}

/** Título de sección del formulario, marcado como encabezado para TalkBack. */
@Composable
private fun SectionTitle(text: String, color: androidx.compose.ui.graphics.Color, modifier: Modifier = Modifier) {
    Text(
        text = text,
        fontWeight = FontWeight.Bold,
        color = color,
        fontSize = 14.sp,
        modifier = modifier.semantics { heading() }
    )
}

@Composable
fun LiveCalculationCard(evaluation: EvaluationResult, fcDesignMpa: Double) {
    val colors = MaterialTheme.colorScheme
    val statusColor = when (evaluation.status) {
        TestStatus.CUMPLE -> colors.tertiary
        TestStatus.DUDOSO -> colors.secondary
        TestStatus.NO_CUMPLE -> colors.error
        TestStatus.INVALIDO -> InvalidStatusColor
        TestStatus.DIAGNOSTICO -> colors.primary
    }

    Card(
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = colors.surfaceContainer),
        border = BorderStroke(1.dp, statusColor),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = stringResource(R.string.live_card_title),
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = colors.onSurfaceVariant
                    )
                    if (evaluation.formulaUsed.isNotBlank()) {
                        Text(
                            text = evaluation.formulaUsed,
                            style = MaterialTheme.typography.labelSmall,
                            fontFamily = FontFamily.Monospace,
                            color = colors.primary
                        )
                    }
                }
                Surface(
                    shape = RoundedCornerShape(6.dp),
                    color = statusColor.copy(alpha = 0.2f)
                ) {
                    Text(
                        text = "${evaluation.status.label} (${evaluation.complianceRatio}%)",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Black,
                        color = statusColor,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                    )
                }
            }

            Spacer(modifier = Modifier.height(8.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column {
                    Text(stringResource(R.string.live_card_r_corrected), style = MaterialTheme.typography.labelSmall, color = colors.onSurfaceVariant)
                    Text(
                        "${evaluation.meanCorrected} (ΔR: ${evaluation.correctionAngle})",
                        fontWeight = FontWeight.Bold,
                        color = colors.onSurface
                    )
                    Text("CV: ${evaluation.cov}% | s: ${evaluation.stdDev}", style = MaterialTheme.typography.labelSmall, color = colors.onSurfaceVariant)
                }

                Column(horizontalAlignment = Alignment.End) {
                    Text(stringResource(R.string.live_card_fc_estimated), style = MaterialTheme.typography.labelSmall, color = colors.onSurfaceVariant)
                    Text(
                        "${evaluation.estimatedFcMpa} ± ${evaluation.uncertaintyMpa} MPa",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Black,
                        color = colors.primary
                    )
                    Text("${evaluation.estimatedFcPsi} PSI (${evaluation.estimatedFcKgcm2} kg/cm²)", style = MaterialTheme.typography.labelSmall, color = colors.onSurfaceVariant)
                }
            }

            Spacer(modifier = Modifier.height(6.dp))
            Text(
                text = evaluation.statusNotes,
                style = MaterialTheme.typography.bodySmall,
                color = colors.onSurfaceVariant
            )
        }
    }
}
