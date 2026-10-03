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
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.ContextCompat
import com.google.android.gms.location.LocationServices
import com.example.esclerometria.model.CurveModel
import com.example.esclerometria.model.Project
import com.example.esclerometria.R
import com.example.esclerometria.ui.components.AppDropdownField
import com.example.esclerometria.ui.components.IosPageSheet
import com.example.esclerometria.ui.components.IosSheetFooter
import com.example.esclerometria.ui.components.IosSheetHeader
import com.example.esclerometria.utils.MunicipiosColombia
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import java.io.ByteArrayOutputStream

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProjectFormDialog(
    initialProject: Project?,
    onDismiss: () -> Unit,
    onSave: (Project) -> Unit
) {
    val currentYear = 2026
    var code by remember { mutableStateOf(initialProject?.code ?: "OBRA-COL-$currentYear-${(100..999).random()}") }
    var name by remember { mutableStateOf(initialProject?.name ?: "") }
    var client by remember { mutableStateOf(initialProject?.client ?: "") }
    var location by remember { mutableStateOf(initialProject?.location ?: "") }
    var municipality by remember { mutableStateOf(initialProject?.municipality ?: "Bogotá D.C.") }
    var department by remember { mutableStateOf(initialProject?.department ?: "Bogotá D.C.") }
    var contractor by remember { mutableStateOf(initialProject?.contractor ?: "") }
    var supervision by remember { mutableStateOf(initialProject?.supervision ?: "") }
    var engineerInCharge by remember { mutableStateOf(initialProject?.engineerInCharge ?: "Ing. Residente") }
    var licenseNumber by remember { mutableStateOf(initialProject?.licenseNumber ?: "") }
    var defaultHammerModel by remember { mutableStateOf(initialProject?.defaultHammerModel ?: "Illinois IC-101 (Analógico, Tipo N)") }
    var defaultHammerSerial by remember { mutableStateOf(initialProject?.defaultHammerSerial ?: "Serie 6942 · Cal. EC-978 (18-jul-2024)") }
    var defaultCurve by remember { mutableStateOf(initialProject?.defaultCurve ?: CurveModel.PROCEQ_N_STANDARD) }
    var notes by remember { mutableStateOf(initialProject?.notes ?: "") }
    var showNameRequiredError by remember { mutableStateOf(false) }
    var photoUrl by remember { mutableStateOf(initialProject?.photoUrl) }
    var gpsLat by remember { mutableStateOf(initialProject?.gpsLat) }
    var gpsLng by remember { mutableStateOf(initialProject?.gpsLng) }
    var gpsAccuracy by remember { mutableStateOf(initialProject?.gpsAccuracy) }
    var gpsTimestamp by remember { mutableStateOf(initialProject?.gpsTimestamp) }
    var locating by remember { mutableStateOf(false) }

    val context = LocalContext.current

    val cameraLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.TakePicturePreview()
    ) { bitmap: Bitmap? ->
        if (bitmap != null) {
            val stream = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.JPEG, 72, stream)
            val base64 = Base64.encodeToString(stream.toByteArray(), Base64.NO_WRAP)
            photoUrl = "data:image/jpeg;base64,$base64"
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

    fun capturePhoto() {
        val hasPermission = ContextCompat.checkSelfPermission(
            context, Manifest.permission.CAMERA
        ) == PackageManager.PERMISSION_GRANTED
        if (hasPermission) cameraLauncher.launch(null)
        else cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
    }

    fun requestGpsFix() {
        locating = true
        val fusedClient = LocationServices.getFusedLocationProviderClient(context)
        val handler = android.os.Handler(android.os.Looper.getMainLooper())
        var finished = false

        fun onFailure() {
            if (finished) return
            finished = true
            locating = false
            handler.removeCallbacksAndMessages(null)
            android.widget.Toast.makeText(
                context,
                "No se pudo obtener la ubicación. Verifica que el GPS/ubicación esté activo y vuelve a intentar en un lugar con mejor señal (al aire libre o cerca de una ventana).",
                android.widget.Toast.LENGTH_LONG
            ).show()
        }

        fun onSuccess(loc: android.location.Location) {
            if (finished) return
            finished = true
            gpsLat = loc.latitude
            gpsLng = loc.longitude
            gpsAccuracy = loc.accuracy
            gpsTimestamp = System.currentTimeMillis()
            locating = false
            handler.removeCallbacksAndMessages(null)
        }

        try {
            val cts = com.google.android.gms.tasks.CancellationTokenSource()
            handler.postDelayed({ if (!finished) { cts.cancel(); onFailure() } }, 20000L)
            fusedClient.getCurrentLocation(
                com.google.android.gms.location.Priority.PRIORITY_HIGH_ACCURACY,
                cts.token
            ).addOnSuccessListener { loc ->
                if (loc != null) onSuccess(loc) else onFailure()
            }.addOnFailureListener {
                onFailure()
            }
        } catch (e: SecurityException) {
            finished = true
            locating = false
        }
    }

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            requestGpsFix()
        } else {
            locating = false
            android.widget.Toast.makeText(
                context,
                "Permiso de ubicación denegado. Actívalo en Ajustes > Apps > Esclerometría Pro > Permisos.",
                android.widget.Toast.LENGTH_LONG
            ).show()
        }
    }

    fun captureGps() {
        val hasPermission = ContextCompat.checkSelfPermission(
            context, Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        if (hasPermission) requestGpsFix()
        else locationPermissionLauncher.launch(Manifest.permission.ACCESS_FINE_LOCATION)
    }

    val departments = listOf(
        "Amazonas", "Antioquia", "Arauca", "Atlántico", "Bogotá D.C.", "Bolívar", "Boyacá",
        "Caldas", "Caquetá", "Casanare", "Cauca", "Cesar", "Chocó", "Córdoba", "Cundinamarca",
        "Guainía", "Guaviare", "Huila", "La Guajira", "Magdalena", "Meta", "Nariño",
        "Norte de Santander", "Putumayo", "Quindío", "Risaralda", "San Andrés y Providencia",
        "Santander", "Sucre", "Tolima", "Valle del Cauca", "Vaupés", "Vichada"
    )

    val colors = MaterialTheme.colorScheme

    // Hoja de página estilo iOS (sube desde abajo). No se cierra con gestos para no perder datos.
    IosPageSheet(onDismissRequest = onDismiss) {
                IosSheetHeader(
                    title = if (initialProject == null) stringResource(R.string.project_form_title_new)
                    else stringResource(R.string.project_form_title_edit, initialProject.code),
                    icon = Icons.Default.Apartment,
                    iconTint = colors.primary,
                    onClose = onDismiss,
                    closeContentDescription = stringResource(R.string.action_close)
                )

                // Scrollable Body
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .verticalScroll(rememberScrollState())
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text("1. Identificación del Proyecto", fontWeight = FontWeight.Bold, color = colors.primary, fontSize = 14.sp, modifier = Modifier.semantics { heading() })

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = code,
                            onValueChange = { code = it },
                            label = { Text("Código de Obra *") },
                            singleLine = true,
                            modifier = Modifier.weight(1f).testTag("input_project_code")
                        )

                        OutlinedTextField(
                            value = name,
                            onValueChange = { name = it },
                            label = { Text("Nombre del Proyecto *") },
                            placeholder = { Text("ej: Torres de San Jerónimo") },
                            singleLine = true,
                            modifier = Modifier.weight(2f).testTag("input_project_name")
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = client,
                            onValueChange = { client = it },
                            label = { Text("Cliente / Contratante") },
                            placeholder = { Text("ej: Constructora Bolívar") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )

                        OutlinedTextField(
                            value = location,
                            onValueChange = { location = it },
                            label = { Text("Dirección / Sector") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        // Department Dropdown (ExposedDropdownMenuBox accesible con TalkBack)
                        AppDropdownField(
                            label = "Departamento",
                            options = departments,
                            selected = department,
                            optionLabel = { it },
                            onSelected = { newDept ->
                                department = newDept
                                municipality = MunicipiosColombia.porDepartamento[newDept]?.firstOrNull() ?: ""
                            },
                            modifier = Modifier.weight(1f)
                        )

                        // Municipio Dropdown, filtrado por el departamento seleccionado.
                        // Si el proyecto ya tenía un municipio que no está en la lista oficial
                        // (dato antiguo, otra grafía), se conserva como opción extra para no perderlo.
                        val municipiosDelDepto = MunicipiosColombia.porDepartamento[department] ?: emptyList()
                        val municipioOptions = if (municipality.isNotBlank() && municipality !in municipiosDelDepto) {
                            listOf(municipality) + municipiosDelDepto
                        } else municipiosDelDepto

                        AppDropdownField(
                            label = "Municipio / Ciudad",
                            options = municipioOptions,
                            selected = municipality,
                            optionLabel = { it },
                            onSelected = { municipality = it },
                            modifier = Modifier.weight(1f)
                        )
                    }

                    // 2. Technical Stakeholders
                    Text("2. Responsables Técnicos & Interventoría", fontWeight = FontWeight.Bold, color = colors.tertiary, fontSize = 14.sp, modifier = Modifier.semantics { heading() })

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = contractor,
                            onValueChange = { contractor = it },
                            label = { Text("Empresa Contratista") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )

                        OutlinedTextField(
                            value = supervision,
                            onValueChange = { supervision = it },
                            label = { Text("Supervisión / Interventoría") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = engineerInCharge,
                            onValueChange = { engineerInCharge = it },
                            label = { Text("Ingeniero Responsable") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )

                        OutlinedTextField(
                            value = licenseNumber,
                            onValueChange = { licenseNumber = it },
                            label = { Text("Matrícula Prof. (T.P.)") },
                            placeholder = { Text("ej: TP 25202-18456 CND") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                    }

                    // 3. Hammer Equipment & Default Curve
                    Text("3. Esclerómetro & Curva Base", fontWeight = FontWeight.Bold, color = colors.secondary, fontSize = 14.sp, modifier = Modifier.semantics { heading() })

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = defaultHammerModel,
                            onValueChange = { defaultHammerModel = it },
                            label = { Text("Modelo Esclerómetro") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )

                        OutlinedTextField(
                            value = defaultHammerSerial,
                            onValueChange = { defaultHammerSerial = it },
                            label = { Text("Serial de Calibración") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                    }

                    // 4. Foto General y Ubicación GPS de la Obra
                    Text("4. Foto General y Ubicación GPS", fontWeight = FontWeight.Bold, color = colors.primary, fontSize = 14.sp, modifier = Modifier.semantics { heading() })

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        // Foto general
                        Column(modifier = Modifier.weight(1f)) {
                            val photoBitmap = remember(photoUrl) {
                                photoUrl?.let { url ->
                                    runCatching {
                                        val b64 = url.substringAfter(",")
                                        val bytes = Base64.decode(b64, Base64.NO_WRAP)
                                        android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                                    }.getOrNull()
                                }
                            }
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(120.dp)
                                    .clip(RoundedCornerShape(16.dp))
                                    .border(1.dp, colors.outlineVariant, RoundedCornerShape(16.dp))
                                    .clickable { capturePhoto() },
                                contentAlignment = Alignment.Center
                            ) {
                                if (photoBitmap != null) {
                                    Image(
                                        bitmap = photoBitmap.asImageBitmap(),
                                        contentDescription = "Foto general del proyecto",
                                        modifier = Modifier.fillMaxSize()
                                    )
                                    IconButton(
                                        onClick = { photoUrl = null },
                                        modifier = Modifier
                                            .align(Alignment.TopEnd)
                                            .padding(4.dp)
                                            .background(Color.Black.copy(alpha = 0.5f), RoundedCornerShape(10.dp))
                                    ) {
                                        Icon(Icons.Default.Delete, contentDescription = "Eliminar foto", tint = Color.White)
                                    }
                                } else {
                                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                        Icon(Icons.Default.CameraAlt, contentDescription = null, tint = colors.primary)
                                        Spacer(Modifier.height(4.dp))
                                        Text("Tomar Foto", fontSize = 12.sp, color = colors.primary)
                                    }
                                }
                            }
                        }

                        // Punto GPS
                        Column(modifier = Modifier.weight(1f)) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(120.dp)
                                    .clip(RoundedCornerShape(16.dp))
                                    .border(1.dp, colors.outlineVariant, RoundedCornerShape(16.dp))
                                    .clickable(enabled = !locating) { captureGps() }
                                    .padding(8.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                when {
                                    locating -> CircularProgressIndicator(modifier = Modifier.size(24.dp))
                                    gpsLat != null && gpsLng != null -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                        Icon(Icons.Default.LocationOn, contentDescription = null, tint = colors.primary)
                                        Text(
                                            "%.6f, %.6f".format(gpsLat, gpsLng),
                                            fontSize = 11.sp,
                                            textAlign = androidx.compose.ui.text.style.TextAlign.Center
                                        )
                                        gpsAccuracy?.let {
                                            Text("±${it.toInt()} m", fontSize = 10.sp, color = colors.onSurfaceVariant)
                                        }
                                        Row {
                                            TextButton(onClick = { captureGps() }) { Text("Actualizar", fontSize = 11.sp) }
                                            TextButton(onClick = { gpsLat = null; gpsLng = null; gpsAccuracy = null; gpsTimestamp = null }) {
                                                Text("Quitar", fontSize = 11.sp, color = colors.error)
                                            }
                                        }
                                    }
                                    else -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                        Icon(Icons.Default.MyLocation, contentDescription = null, tint = colors.primary)
                                        Spacer(Modifier.height(4.dp))
                                        Text("Capturar Ubicación", fontSize = 12.sp, color = colors.primary, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                                    }
                                }
                            }
                        }
                    }

                    OutlinedTextField(
                        value = notes,
                        onValueChange = { notes = it },
                        label = { Text("Alcance de la Inspección / Notas") },
                        maxLines = 2,
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                // Footer Actions
                IosSheetFooter {
                    TextButton(onClick = onDismiss) {
                        Text(stringResource(R.string.action_cancel), color = colors.primary)
                    }
                    Spacer(modifier = Modifier.width(8.dp))
                    Button(
                        onClick = {
                            if (name.isBlank()) {
                                showNameRequiredError = true
                                return@Button
                            }
                            if (code.isBlank()) code = "OBRA-$currentYear"

                            val prj = Project(
                                id = initialProject?.id ?: "prj-${System.currentTimeMillis()}",
                                code = code.trim(),
                                name = name.trim(),
                                client = client.trim().ifEmpty { "Particular" },
                                location = location.trim().ifEmpty { "En obra" },
                                municipality = municipality.trim().ifEmpty { "Colombia" },
                                department = department.trim().ifEmpty { "Colombia" },
                                contractor = contractor.trim().ifEmpty { "N/A" },
                                supervision = supervision.trim().ifEmpty { "N/A" },
                                engineerInCharge = engineerInCharge.trim().ifEmpty { "Ingeniero Residente" },
                                licenseNumber = licenseNumber.trim(),
                                defaultHammerModel = defaultHammerModel.trim(),
                                defaultHammerSerial = defaultHammerSerial.trim(),
                                defaultCurve = defaultCurve,
                                notes = notes.trim(),
                                photoUrl = photoUrl,
                                gpsLat = gpsLat,
                                gpsLng = gpsLng,
                                gpsAccuracy = gpsAccuracy,
                                gpsTimestamp = gpsTimestamp,
                                createdAt = initialProject?.createdAt ?: System.currentTimeMillis(),
                                updatedAt = System.currentTimeMillis()
                            )
                            onSave(prj)
                        },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = colors.primary,
                            contentColor = colors.onPrimary
                        ),
                        shape = RoundedCornerShape(50),
                        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 12.dp),
                        modifier = Modifier.testTag("btn_save_project")
                    ) {
                        Icon(Icons.Default.Save, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            if (initialProject == null) stringResource(R.string.project_form_create) else stringResource(R.string.project_form_save),
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
    }

    if (showNameRequiredError) {
        AlertDialog(
            onDismissRequest = { showNameRequiredError = false },
            title = { Text(stringResource(R.string.project_form_name_required_title)) },
            text = { Text(stringResource(R.string.project_form_name_required_message)) },
            confirmButton = {
                TextButton(onClick = { showNameRequiredError = false }) {
                    Text(stringResource(R.string.action_understood))
                }
            }
        )
    }
}
