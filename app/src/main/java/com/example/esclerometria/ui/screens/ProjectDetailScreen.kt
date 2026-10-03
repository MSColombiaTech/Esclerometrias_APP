package com.example.esclerometria.ui.screens

import androidx.compose.animation.*
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.material3.TabRowDefaults.tabIndicatorOffset
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import com.example.esclerometria.R
import com.example.esclerometria.ui.components.IosHairline
import com.example.esclerometria.ui.components.IosSegmentedControl
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.esclerometria.model.*
import com.example.esclerometria.ui.theme.*
import com.example.esclerometria.utils.SclerometryNorms
import kotlin.math.max
import kotlin.math.roundToInt

@Composable
fun ProjectDetailScreen(
    project: Project,
    tests: List<SclerometryTest>,
    onNewTest: () -> Unit,
    onEditTest: (SclerometryTest) -> Unit,
    onDeleteTest: (String) -> Unit,
    onEditProject: () -> Unit,
    onOpenExport: () -> Unit
) {
    var selectedTab by remember { mutableIntStateOf(0) }
    val tabs = listOf(
        stringResource(R.string.detail_tab_tests, tests.size),
        stringResource(R.string.detail_tab_curves),
        stringResource(R.string.detail_tab_stats),
        stringResource(R.string.detail_tab_photos, tests.sumOf { it.photos.size } + if (project.photoUrl != null) 1 else 0)
    )

    // Stats calculations
    val compliesCount = tests.count { it.status == TestStatus.CUMPLE }
    val doubtfulCount = tests.count { it.status == TestStatus.DUDOSO }
    val failCount = tests.count { it.status == TestStatus.NO_CUMPLE }
    val invalidCount = tests.count { it.status == TestStatus.INVALIDO }
    val complianceRate = if (tests.isNotEmpty()) ((compliesCount.toDouble() / tests.size) * 100.0).roundToInt() else 0

    val validTests = tests.filter { it.status != TestStatus.INVALIDO && it.estimatedFcMpa > 0 }
    val avgFcMpa = if (validTests.isNotEmpty()) {
        ((validTests.map { it.estimatedFcMpa }.average()) * 10.0).roundToInt() / 10.0
    } else 0.0
    val avgFcPsi = SclerometryNorms.mpaToPsi(avgFcMpa)

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        // La barra superior ya consume el inset de la barra de estado: evita el hueco superior.
        contentWindowInsets = WindowInsets.navigationBars,
        floatingActionButton = {
            if (selectedTab == 0) {
                FloatingActionButton(
                    onClick = onNewTest,
                    shape = RoundedCornerShape(50),
                    containerColor = MaterialTheme.colorScheme.primary,
                    contentColor = MaterialTheme.colorScheme.onPrimary,
                    elevation = FloatingActionButtonDefaults.elevation(defaultElevation = 4.dp, pressedElevation = 2.dp),
                    modifier = Modifier.testTag("fab_new_test")
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 16.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Default.Add, contentDescription = null) // el texto ya lo describe
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(stringResource(R.string.detail_new_test), style = MaterialTheme.typography.labelLarge)
                    }
                }
            }
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            // Project Metadata Banner
            ProjectHeaderCard(
                project = project,
                onEditProject = onEditProject,
                onOpenExport = onOpenExport
            )

            // KPI Overview Row
            KpiOverviewRow(
                totalTests = tests.size,
                complianceRate = complianceRate,
                avgFcMpa = avgFcMpa,
                avgFcPsi = avgFcPsi,
                doubtfulCount = doubtfulCount,
                failCount = failCount
            )

            // Navegación por secciones: control segmentado estilo iOS
            IosSegmentedControl(
                options = tabs,
                selectedIndex = selectedTab,
                onSelect = { selectedTab = it },
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp)
            )
            IosHairline()

            // Tab Content
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .weight(1f)
            ) {
                when (selectedTab) {
                    0 -> TestsListTab(
                        tests = tests,
                        onNewTest = onNewTest,
                        onEditTest = onEditTest,
                        onDeleteTest = onDeleteTest
                    )
                    1 -> CurveViewerTab(tests = tests, project = project)
                    2 -> AnalyticsTab(tests = tests)
                    3 -> PhotoGalleryTab(tests = tests, project = project)
                }
            }
        }
    }
}

@Composable
fun ProjectHeaderCard(
    project: Project,
    onEditProject: () -> Unit,
    onOpenExport: () -> Unit
) {
    // Cabecera estilo "Large Title" de iOS sobre el fondo agrupado, con acciones circulares tintadas.
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(start = 20.dp, end = 12.dp, top = 12.dp, bottom = 4.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                Surface(
                    shape = RoundedCornerShape(50),
                    color = MaterialTheme.colorScheme.primary.copy(alpha = 0.12f)
                ) {
                    Text(
                        text = project.code,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 3.dp)
                    )
                }
                Spacer(modifier = Modifier.width(8.dp))
                Text(
                    text = "${project.municipality}, ${project.department}",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                IconButton(onClick = onOpenExport, modifier = Modifier.size(48.dp)) {
                    Box(
                        modifier = Modifier.size(34.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary.copy(alpha = 0.12f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Default.Description, contentDescription = stringResource(R.string.cd_technical_report), tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(18.dp))
                    }
                }
                IconButton(onClick = onEditProject, modifier = Modifier.size(48.dp)) {
                    Box(
                        modifier = Modifier.size(34.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary.copy(alpha = 0.12f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Default.Edit, contentDescription = stringResource(R.string.cd_edit_project), tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(18.dp))
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(2.dp))

        Text(
            text = project.name,
            style = MaterialTheme.typography.headlineMedium,
            color = MaterialTheme.colorScheme.onBackground,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.semantics { heading() }
        )

        Spacer(modifier = Modifier.height(6.dp))

        Row(
            modifier = Modifier.fillMaxWidth().padding(end = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(stringResource(R.string.label_client, project.client), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(stringResource(R.string.label_contractor, project.contractor), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Column(modifier = Modifier.weight(1f), horizontalAlignment = Alignment.End) {
                Text(project.engineerInCharge, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurface, fontWeight = FontWeight.Medium)
                Text(project.defaultHammerModel, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
fun KpiOverviewRow(
    totalTests: Int,
    complianceRate: Int,
    avgFcMpa: Double,
    avgFcPsi: Int,
    doubtfulCount: Int,
    failCount: Int
) {
    // Indicadores como pequeños "widgets" iOS: tarjetas redondeadas blancas sobre el fondo agrupado.
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        KpiTile(
            label = stringResource(R.string.kpi_tests),
            value = "$totalTests",
            valueColor = MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.weight(1f)
        )
        KpiTile(
            label = stringResource(R.string.kpi_compliance),
            value = "$complianceRate%",
            valueColor = if (complianceRate >= 90) MaterialTheme.colorScheme.tertiary else if (complianceRate >= 70) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.error,
            modifier = Modifier.weight(1f)
        )
        KpiTile(
            label = stringResource(R.string.kpi_avg_fc),
            value = "$avgFcMpa MPa",
            valueColor = MaterialTheme.colorScheme.primary,
            modifier = Modifier.weight(1f)
        )
        KpiTile(
            label = stringResource(R.string.kpi_doubtful_fail),
            value = "$doubtfulCount / $failCount",
            valueColor = if (failCount > 0) MaterialTheme.colorScheme.error else if (doubtfulCount > 0) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.tertiary,
            modifier = Modifier.weight(1f)
        )
    }
}

@Composable
private fun KpiTile(label: String, value: String, valueColor: Color, modifier: Modifier = Modifier) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surface,
        modifier = modifier
    ) {
        Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 9.dp)) {
            Text(
                label,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = value,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = valueColor,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

// ----------------------------------------------------
// TAB 0: TESTS LIST
// ----------------------------------------------------
@Composable
fun TestsListTab(
    tests: List<SclerometryTest>,
    onNewTest: () -> Unit,
    onEditTest: (SclerometryTest) -> Unit,
    onDeleteTest: (String) -> Unit
) {
    var selectedElementType by remember { mutableStateOf("ALL") }
    var selectedStatus by remember { mutableStateOf("ALL") }
    var testToDelete by remember { mutableStateOf<SclerometryTest?>(null) }

    val filteredTests = remember(tests, selectedElementType, selectedStatus) {
        tests.filter { test ->
            val matchType = if (selectedElementType == "ALL") true else test.elementType.label == selectedElementType
            val matchStatus = if (selectedStatus == "ALL") true else test.status.name == selectedStatus
            matchType && matchStatus
        }
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp),
        contentPadding = PaddingValues(top = 12.dp, bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Filter Chips Row
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                // Element Type Filter Row
                LazyRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    item {
                        FilterChip(
                            shape = RoundedCornerShape(50),
                            selected = selectedElementType == "ALL",
                            onClick = { selectedElementType = "ALL" },
                            label = { Text(stringResource(R.string.filter_all_count, tests.size), fontSize = 13.sp) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = MaterialTheme.colorScheme.primary,
                                selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                            )
                        )
                    }
                    items(ElementType.entries) { type ->
                        val count = tests.count { it.elementType == type }
                        if (count > 0) {
                            FilterChip(
                                shape = RoundedCornerShape(50),
                                selected = selectedElementType == type.label,
                                onClick = { selectedElementType = type.label },
                                label = { Text("${type.label} ($count)", fontSize = 13.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = MaterialTheme.colorScheme.primary,
                                    selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                                )
                            )
                        }
                    }
                }

                // Status Filter Row
                LazyRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    item {
                        FilterChip(
                            shape = RoundedCornerShape(50),
                            selected = selectedStatus == "ALL",
                            onClick = { selectedStatus = "ALL" },
                            label = { Text(stringResource(R.string.filter_all_status), fontSize = 13.sp) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = MaterialTheme.colorScheme.outlineVariant,
                                selectedLabelColor = MaterialTheme.colorScheme.onSurface
                            )
                        )
                    }
                    items(TestStatus.entries) { status ->
                        val count = tests.count { it.status == status }
                        if (count > 0) {
                            FilterChip(
                                shape = RoundedCornerShape(50),
                                selected = selectedStatus == status.name,
                                onClick = { selectedStatus = status.name },
                                label = { Text("${status.label} ($count)", fontSize = 13.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = when (status) {
                                        TestStatus.CUMPLE -> MaterialTheme.colorScheme.tertiary
                                        TestStatus.DUDOSO -> MaterialTheme.colorScheme.secondary
                                        TestStatus.NO_CUMPLE -> MaterialTheme.colorScheme.error
                                        TestStatus.INVALIDO -> InvalidStatusColor
                                        TestStatus.DIAGNOSTICO -> MaterialTheme.colorScheme.primary
                                    },
                                    selectedLabelColor = when (status) {
                                        TestStatus.CUMPLE -> MaterialTheme.colorScheme.onTertiary
                                        TestStatus.DUDOSO -> MaterialTheme.colorScheme.onSecondary
                                        TestStatus.NO_CUMPLE -> MaterialTheme.colorScheme.onError
                                        TestStatus.INVALIDO -> MaterialTheme.colorScheme.onSurface
                                        TestStatus.DIAGNOSTICO -> MaterialTheme.colorScheme.onPrimary
                                    }
                                )
                            )
                        }
                    }
                }
            }
        }

        if (filteredTests.isEmpty()) {
            item {
                Card(
                    shape = RoundedCornerShape(22.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    modifier = Modifier.fillMaxWidth().padding(vertical = 24.dp)
                ) {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(28.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Icon(Icons.Default.Science, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(44.dp))
                        Spacer(modifier = Modifier.height(10.dp))
                        Text(stringResource(R.string.tests_empty_title), style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(stringResource(R.string.tests_empty_body), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }

        items(filteredTests, key = { it.id }) { test ->
            TestCard(
                test = test,
                onEdit = { onEditTest(test) },
                onDelete = { testToDelete = test }
            )
        }
    }

    // Delete Test Dialog
    testToDelete?.let { t ->
        AlertDialog(
            onDismissRequest = { testToDelete = null },
            icon = { Icon(Icons.Default.DeleteForever, contentDescription = null, tint = MaterialTheme.colorScheme.error) },
            title = { Text(stringResource(R.string.tests_delete_title), fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface) },
            text = {
                Text(stringResource(R.string.tests_delete_body, t.elementTag, t.elementType.label), color = MaterialTheme.colorScheme.onSurfaceVariant)
            },
            confirmButton = {
                Button(
                    onClick = {
                        onDeleteTest(t.id)
                        testToDelete = null
                    },
                    shape = RoundedCornerShape(50),
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error, contentColor = MaterialTheme.colorScheme.onError)
                ) {
                    Text(stringResource(R.string.action_delete), fontWeight = FontWeight.SemiBold)
                }
            },
            dismissButton = {
                TextButton(onClick = { testToDelete = null }) {
                    Text(stringResource(R.string.action_cancel), color = MaterialTheme.colorScheme.primary)
                }
            },
            containerColor = MaterialTheme.colorScheme.surface
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TestCard(
    test: SclerometryTest,
    onEdit: () -> Unit,
    onDelete: () -> Unit
) {
    // Tarjeta estilo celda agrupada iOS: esquinas de 22dp, sin borde ni sombra sobre el fondo agrupado.
    Card(
        shape = RoundedCornerShape(22.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp),
        modifier = Modifier.fillMaxWidth().testTag("test_card_${test.elementTag}")
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(16.dp)
        ) {
            // Top Row: Tag, Element Type, Status Badge
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = test.elementTag,
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Surface(
                        shape = RoundedCornerShape(50),
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.07f)
                    ) {
                        Text(
                            text = test.elementType.label,
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp)
                        )
                    }
                }

                // Status Badge (cápsula)
                Surface(
                    shape = RoundedCornerShape(50),
                    color = when (test.status) {
                        TestStatus.CUMPLE -> MaterialTheme.colorScheme.tertiary.copy(alpha = 0.14f)
                        TestStatus.DUDOSO -> MaterialTheme.colorScheme.secondary.copy(alpha = 0.14f)
                        TestStatus.NO_CUMPLE -> MaterialTheme.colorScheme.error.copy(alpha = 0.14f)
                        TestStatus.INVALIDO -> InvalidStatusColor.copy(alpha = 0.14f)
                        TestStatus.DIAGNOSTICO -> MaterialTheme.colorScheme.primary.copy(alpha = 0.14f)
                    },
                    border = BorderStroke(
                        0.5.dp,
                        when (test.status) {
                            TestStatus.CUMPLE -> MaterialTheme.colorScheme.tertiary
                            TestStatus.DUDOSO -> MaterialTheme.colorScheme.secondary
                            TestStatus.NO_CUMPLE -> MaterialTheme.colorScheme.error
                            TestStatus.INVALIDO -> InvalidStatusColor
                            TestStatus.DIAGNOSTICO -> MaterialTheme.colorScheme.primary
                        }
                    )
                ) {
                    Text(
                        text = "${test.status.label} (${test.complianceRatio}%)",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = when (test.status) {
                            TestStatus.CUMPLE -> MaterialTheme.colorScheme.tertiary
                            TestStatus.DUDOSO -> MaterialTheme.colorScheme.secondary
                            TestStatus.NO_CUMPLE -> MaterialTheme.colorScheme.error
                            TestStatus.INVALIDO -> InvalidStatusColor
                            TestStatus.DIAGNOSTICO -> MaterialTheme.colorScheme.primary
                        },
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                    )
                }
            }

            Spacer(modifier = Modifier.height(6.dp))

            // Location Axis & Angle
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = test.levelAxis,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = "${test.impactAngle.icon} ${test.impactAngle.label} (Edad: ${test.concreteAgeDays}d)",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.secondary
                )
            }

            Spacer(modifier = Modifier.height(10.dp))

            // 10 Rebound Readings Chips Row
            Text(
                text = stringResource(R.string.test_card_readings, test.readings.size),
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            Spacer(modifier = Modifier.height(4.dp))

            // FlowRow: las 10 lecturas siempre visibles (antes una fila con scroll oculto)
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(4.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                test.readings.indices.forEach { idx ->
                    val r = test.readings[idx]
                    val isExcluded = test.excludedIndices.contains(idx)

                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = if (isExcluded) MaterialTheme.colorScheme.error.copy(alpha = 0.14f) else MaterialTheme.colorScheme.onSurface.copy(alpha = 0.06f),
                        border = if (isExcluded) BorderStroke(0.5.dp, MaterialTheme.colorScheme.error) else null
                    ) {
                        Text(
                            text = "$r",
                            style = MaterialTheme.typography.labelSmall.copy(
                                textDecoration = if (isExcluded) TextDecoration.LineThrough else TextDecoration.None,
                                fontFamily = FontFamily.Monospace
                            ),
                            fontWeight = FontWeight.Bold,
                            color = if (isExcluded) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface,
                            modifier = Modifier.padding(horizontal = 7.dp, vertical = 4.dp)
                        )
                    }
                }
            }

            if (test.excludedIndices.isNotEmpty()) {
                Text(
                    text = stringResource(R.string.test_card_discarded, test.excludedIndices.size),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.secondary,
                    modifier = Modifier.padding(top = 4.dp)
                )
            }

            Spacer(modifier = Modifier.height(10.dp))

            // Rebound & Resistance Stats Card
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = MaterialTheme.colorScheme.surfaceContainer,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column {
                        Text(stringResource(R.string.test_card_r_corrected), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(
                            "${test.meanCorrected} (ΔR: ${test.correctionAngle})",
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text("CV: ${test.cov}% (s: ${test.stdDev})", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }

                    Column(horizontalAlignment = Alignment.End) {
                        Text(stringResource(R.string.test_card_fc_vs_design), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                "${test.estimatedFcMpa} MPa",
                                style = MaterialTheme.typography.titleLarge,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.primary
                            )
                            Text(
                                " / ${test.fcDesignMpa} MPa",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Text("${test.estimatedFcPsi} PSI (${test.estimatedFcKgcm2} kg/cm²)", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }

            if (test.notes.isNotBlank()) {
                Spacer(modifier = Modifier.height(6.dp))
                Text(
                    text = stringResource(R.string.test_card_note, test.notes),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            Spacer(modifier = Modifier.height(10.dp))
            HorizontalDivider(thickness = 0.5.dp, color = MaterialTheme.colorScheme.outlineVariant)
            Spacer(modifier = Modifier.height(4.dp))

            // Footer Actions
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = stringResource(R.string.test_card_operator, test.operatorName),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )

                Row {
                    // Objetivos táctiles de 48dp (antes 32dp)
                    IconButton(onClick = onEdit) {
                        Icon(Icons.Default.Edit, contentDescription = stringResource(R.string.cd_edit_test, test.elementTag), tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(22.dp))
                    }
                    IconButton(onClick = onDelete) {
                        Icon(Icons.Default.DeleteOutline, contentDescription = stringResource(R.string.cd_delete_test, test.elementTag), tint = MaterialTheme.colorScheme.error, modifier = Modifier.size(22.dp))
                    }
                }
            }
        }
    }
}

// ----------------------------------------------------
// TAB 1: CALIBRATION CURVES CANVAS (PER-ELEMENT & NTC 3692 / NSR-10 / ISO 1920-7)
// ----------------------------------------------------
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CurveViewerTab(tests: List<SclerometryTest>, project: Project) {
    var selectedElementId by remember { mutableStateOf<String?>("ALL") }
    var selectedTestOnChart by remember { mutableStateOf<SclerometryTest?>(null) }
    
    // Toggle options for data visibility ("Agregar o Quitar Datos")
    var showProceqCurve by remember { mutableStateOf(true) }
    var showNsr10Curve by remember { mutableStateOf(true) }
    var showAstmCurve by remember { mutableStateOf(false) }
    var showElementCurve by remember { mutableStateOf(true) }
    var showUncertaintyBand by remember { mutableStateOf(true) }
    var showTestPoints by remember { mutableStateOf(true) }
    var showCorePoints by remember { mutableStateOf(true) }
    var pointStatusFilter by remember { mutableStateOf("ALL") }

    // User-added empirical calibration core points
    val customCorePoints = remember {
        mutableStateListOf<CalibrationPoint>()
    }
    var showAddPointDialog by remember { mutableStateOf(false) }

    val activeSelectedTest = if (selectedElementId != "ALL") {
        tests.find { it.id == selectedElementId }
    } else null

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // 1. Element Selector Banner (Curvas por Elemento Analizado)
        item {
            Card(
                shape = RoundedCornerShape(22.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.4f)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.Tune, contentDescription = null, tint = MaterialTheme.colorScheme.secondary, modifier = Modifier.size(22.dp))
                            Spacer(modifier = Modifier.width(8.dp))
                            Column {
                                Text(
                                    text = stringResource(R.string.curves_title),
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurface,
                                    modifier = Modifier.semantics { heading() }
                                )
                                Text(
                                    text = stringResource(R.string.curves_subtitle),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(10.dp))

                    // Element Selection Chips
                    Text(stringResource(R.string.curves_select_element), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.Bold)
                    Spacer(modifier = Modifier.height(4.dp))
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        item {
                            FilterChip(
                                shape = RoundedCornerShape(50),
                                selected = selectedElementId == "ALL",
                                onClick = {
                                    selectedElementId = "ALL"
                                    selectedTestOnChart = null
                                },
                                label = { Text(stringResource(R.string.curves_all_elements, tests.size), fontSize = 13.sp, fontWeight = FontWeight.Bold) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = MaterialTheme.colorScheme.primary,
                                    selectedLabelColor = MaterialTheme.colorScheme.onPrimary,
                                    containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                                    labelColor = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            )
                        }
                        items(tests) { test ->
                            val isSelected = selectedElementId == test.id
                            FilterChip(
                                shape = RoundedCornerShape(50),
                                selected = isSelected,
                                onClick = {
                                    selectedElementId = test.id
                                    selectedTestOnChart = test
                                },
                                label = { Text("${test.elementTag} (${test.elementType.label})", fontSize = 12.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = MaterialTheme.colorScheme.secondary,
                                    selectedLabelColor = MaterialTheme.colorScheme.onSecondary,
                                    containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                                    labelColor = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            )
                        }
                    }
                }
            }
        }

        // 2. Interactive Controls: "Agregar o Quitar Datos del Gráfico"
        item {
            Card(
                shape = RoundedCornerShape(22.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.FilterList, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(20.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(stringResource(R.string.curves_options), fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface, fontSize = 14.sp, modifier = Modifier.semantics { heading() })
                        }

                        Button(
                            onClick = { showAddPointDialog = true },
                            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.tertiary, contentColor = MaterialTheme.colorScheme.onTertiary),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                            shape = RoundedCornerShape(8.dp)
                        ) {
                            Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(
                                stringResource(R.string.curves_add_core),
                                fontWeight = FontWeight.Bold,
                                fontSize = 13.sp,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(8.dp))

                    // Toggle Chips Row
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        item {
                            FilterChip(
                                shape = RoundedCornerShape(50),
                                selected = showProceqCurve,
                                onClick = { showProceqCurve = !showProceqCurve },
                                label = { Text("NTC 3692 Tipo N", fontSize = 12.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.25f),
                                    selectedLabelColor = MaterialTheme.colorScheme.primary,
                                    containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                                    labelColor = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            )
                        }
                        item {
                            FilterChip(
                                shape = RoundedCornerShape(50),
                                selected = showNsr10Curve,
                                onClick = { showNsr10Curve = !showNsr10Curve },
                                label = { Text("Ajuste A (no normativo)", fontSize = 12.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = MaterialTheme.colorScheme.secondary.copy(alpha = 0.25f),
                                    selectedLabelColor = MaterialTheme.colorScheme.secondary,
                                    containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                                    labelColor = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            )
                        }
                        item {
                            FilterChip(
                                shape = RoundedCornerShape(50),
                                selected = showAstmCurve,
                                onClick = { showAstmCurve = !showAstmCurve },
                                label = { Text("Ajuste B (no normativo)", fontSize = 12.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = Color(0xFFC084FC).copy(alpha = 0.25f),
                                    selectedLabelColor = Color(0xFFC084FC),
                                    containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                                    labelColor = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            )
                        }
                        if (activeSelectedTest != null) {
                            item {
                                FilterChip(
                                    shape = RoundedCornerShape(50),
                                    selected = showElementCurve,
                                    onClick = { showElementCurve = !showElementCurve },
                                    label = { Text("Curva del Elemento (${activeSelectedTest.elementTag})", fontSize = 12.sp, fontWeight = FontWeight.Bold) },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = MaterialTheme.colorScheme.tertiary.copy(alpha = 0.25f),
                                        selectedLabelColor = MaterialTheme.colorScheme.tertiary,
                                        containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                                        labelColor = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                )
                            }
                        }
                        item {
                            FilterChip(
                                shape = RoundedCornerShape(50),
                                selected = showUncertaintyBand,
                                onClick = { showUncertaintyBand = !showUncertaintyBand },
                                label = { Text("Banda Incertidumbre (±U ISO 17025)", fontSize = 12.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = Color(0xFF38BDF8).copy(alpha = 0.25f),
                                    selectedLabelColor = Color(0xFF38BDF8),
                                    containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                                    labelColor = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            )
                        }
                        item {
                            FilterChip(
                                shape = RoundedCornerShape(50),
                                selected = showTestPoints,
                                onClick = { showTestPoints = !showTestPoints },
                                label = { Text("Puntos Ensayos", fontSize = 12.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = MaterialTheme.colorScheme.outlineVariant,
                                    selectedLabelColor = MaterialTheme.colorScheme.onSurface,
                                    containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                                    labelColor = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            )
                        }
                        item {
                            FilterChip(
                                shape = RoundedCornerShape(50),
                                selected = showCorePoints,
                                onClick = { showCorePoints = !showCorePoints },
                                label = { Text("Núcleos Diamantados (${customCorePoints.size})", fontSize = 12.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = MaterialTheme.colorScheme.secondary.copy(alpha = 0.25f),
                                    selectedLabelColor = MaterialTheme.colorScheme.secondary,
                                    containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                                    labelColor = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            )
                        }
                    }

                    // Filter points by status
                    if (showTestPoints) {
                        Spacer(modifier = Modifier.height(4.dp))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(stringResource(R.string.curves_filter_points), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
                            Spacer(modifier = Modifier.width(6.dp))
                            LazyRow(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                item {
                                    FilterChip(
                                        shape = RoundedCornerShape(50),
                                        selected = pointStatusFilter == "ALL",
                                        onClick = { pointStatusFilter = "ALL" },
                                        label = { Text(stringResource(R.string.filter_all), fontSize = 12.sp) }
                                    )
                                }
                                items(TestStatus.entries) { st ->
                                    FilterChip(
                                        shape = RoundedCornerShape(50),
                                        selected = pointStatusFilter == st.name,
                                        onClick = { pointStatusFilter = st.name },
                                        label = { Text(st.label, fontSize = 12.sp) }
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // 3. Main 2D Interactive Canvas Chart
        item {
            Card(
                shape = RoundedCornerShape(22.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text(
                                text = if (activeSelectedTest != null) stringResource(R.string.chart_title_element, activeSelectedTest.elementTag, activeSelectedTest.elementType.label) else stringResource(R.string.chart_title_all),
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.semantics { heading() }
                            )
                            Text(
                                text = if (activeSelectedTest != null) "Modelo: ${activeSelectedTest.curveModel.label} | f'c Diseño: ${activeSelectedTest.fcDesignMpa} MPa" else "Gráfico interactivo bidimensional con soporte multi-curva y puntos in-situ.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(14.dp))

                    // Canvas Chart Box
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(310.dp)
                            .background(MaterialTheme.colorScheme.background, RoundedCornerShape(12.dp))
                            .border(1.dp, MaterialTheme.colorScheme.surfaceContainerHigh, RoundedCornerShape(12.dp))
                            .padding(10.dp)
                    ) {
                        // Colores del tema capturados fuera del DrawScope (no es @Composable)
                        val chartGrid = MaterialTheme.colorScheme.surfaceContainerHigh
                        val chartAxis = MaterialTheme.colorScheme.outline
                        val chartPrimary = MaterialTheme.colorScheme.primary
                        val chartSecondary = MaterialTheme.colorScheme.secondary
                        val chartTertiary = MaterialTheme.colorScheme.tertiary
                        val chartError = MaterialTheme.colorScheme.error
                        val chartPointStroke = MaterialTheme.colorScheme.onSurface
                        val chartDiamondStroke = MaterialTheme.colorScheme.background
                        val chartDescription = stringResource(R.string.cd_chart_curves)
                        Canvas(
                            modifier = Modifier
                                .fillMaxSize()
                                .semantics { contentDescription = chartDescription }
                                .pointerInput(tests, customCorePoints.toList(), activeSelectedTest) {
                                    detectTapGestures { offset ->
                                        val chartW = size.width - 45f
                                        val chartH = size.height - 30f
                                        val minR = 15f
                                        val maxR = 55f
                                        val minFc = 0f
                                        val maxFc = 55f

                                        // Find closest test point
                                        val tapped = tests.find { t ->
                                            val rVal = t.meanCorrected.toFloat().coerceIn(minR, maxR)
                                            val fcVal = t.estimatedFcMpa.toFloat().coerceIn(minFc, maxFc)

                                            val px = 35f + ((rVal - minR) / (maxR - minR)) * chartW
                                            val py = (size.height - 20f) - ((fcVal - minFc) / (maxFc - minFc)) * chartH

                                            val distSq = (offset.x - px) * (offset.x - px) + (offset.y - py) * (offset.y - py)
                                            distSq < 1000f
                                        }
                                        if (tapped != null) {
                                            selectedTestOnChart = tapped
                                            selectedElementId = tapped.id
                                        }
                                    }
                                }
                        ) {
                            val w = size.width
                            val h = size.height
                            val originX = 35f
                            val originY = h - 25f
                            val chartW = w - originX - 10f
                            val chartH = originY - 15f

                            val minR = 15.0
                            val maxR = 55.0
                            val minFc = 0.0
                            val maxFc = 55.0

                            fun toX(r: Double): Float = (originX + ((r - minR) / (maxR - minR)) * chartW).toFloat()
                            fun toY(fc: Double): Float = (originY - ((fc - minFc) / (maxFc - minFc)) * chartH).toFloat()

                            // Draw Grid & Axes
                            for (gridR in 20..50 step 10) {
                                val gx = toX(gridR.toDouble())
                                drawLine(chartGrid, Offset(gx, 15f), Offset(gx, originY), strokeWidth = 1f)
                            }
                            for (gridFc in 10..50 step 10) {
                                val gy = toY(gridFc.toDouble())
                                drawLine(chartGrid, Offset(originX, gy), Offset(w - 10f, gy), strokeWidth = 1f)
                            }

                            // Axes
                            drawLine(chartAxis, Offset(originX, originY), Offset(w - 10f, originY), strokeWidth = 2f)
                            drawLine(chartAxis, Offset(originX, originY), Offset(originX, 15f), strokeWidth = 2f)

                            // 1. Proceq NTC 3692 Curve
                            if (showProceqCurve) {
                                val pathProceq = Path()
                                var first = true
                                for (r in 18..55) {
                                    val fc = SclerometryNorms.calculateFcFromRebound(r.toDouble(), CurveModel.PROCEQ_N_STANDARD)
                                    val x = toX(r.toDouble())
                                    val y = toY(fc)
                                    if (first) { pathProceq.moveTo(x, y); first = false } else { pathProceq.lineTo(x, y) }
                                }
                                drawPath(pathProceq, chartPrimary, style = Stroke(width = 3f))
                            }

                            // 2. Ajuste Empírico A - Agregados Colombianos (no normativo)
                            if (showNsr10Curve) {
                                val pathNSR10 = Path()
                                var first = true
                                for (r in 18..55) {
                                    val fc = SclerometryNorms.calculateFcFromRebound(r.toDouble(), CurveModel.NSR10_COLOMBIA)
                                    val x = toX(r.toDouble())
                                    val y = toY(fc)
                                    if (first) { pathNSR10.moveTo(x, y); first = false } else { pathNSR10.lineTo(x, y) }
                                }
                                drawPath(
                                    pathNSR10,
                                    chartSecondary,
                                    style = Stroke(width = 2.5f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(8f, 5f)))
                                )
                            }

                            // 3. Ajuste Empírico B - Polinomio Alternativo (no normativo)
                            if (showAstmCurve) {
                                val pathAstm = Path()
                                var first = true
                                for (r in 18..55) {
                                    val fc = SclerometryNorms.calculateFcFromRebound(r.toDouble(), CurveModel.ASTM_POLYNOMIAL)
                                    val x = toX(r.toDouble())
                                    val y = toY(fc)
                                    if (first) { pathAstm.moveTo(x, y); first = false } else { pathAstm.lineTo(x, y) }
                                }
                                drawPath(
                                    pathAstm,
                                    Color(0xFFC084FC),
                                    style = Stroke(width = 2f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(4f, 4f)))
                                )
                            }

                            // 4. Dedicated Per-Element Calibrated Curve (if single element selected)
                            if (activeSelectedTest != null && showElementCurve) {
                                val pathElement = Path()
                                var first = true
                                for (r in 18..55) {
                                    val fc = SclerometryNorms.calculateFcFromRebound(
                                        rCorr = r.toDouble(),
                                        model = activeSelectedTest.curveModel,
                                        customA = activeSelectedTest.customA,
                                        customB = activeSelectedTest.customB,
                                        customC = activeSelectedTest.customC,
                                        upvKmS = activeSelectedTest.ultrasonicPulseVelocity
                                    )
                                    val x = toX(r.toDouble())
                                    val y = toY(fc)
                                    if (first) { pathElement.moveTo(x, y); first = false } else { pathElement.lineTo(x, y) }
                                }
                                drawPath(pathElement, chartTertiary, style = Stroke(width = 4f))

                                // Uncertainty Band (+/- U)
                                if (showUncertaintyBand) {
                                    val uVal = if (activeSelectedTest.uncertaintyMpa > 0) activeSelectedTest.uncertaintyMpa else 3.5
                                    val pathUpper = Path()
                                    val pathLower = Path()
                                    var f1 = true
                                    for (r in 18..55) {
                                        val fc = SclerometryNorms.calculateFcFromRebound(
                                            rCorr = r.toDouble(),
                                            model = activeSelectedTest.curveModel,
                                            customA = activeSelectedTest.customA,
                                            customB = activeSelectedTest.customB,
                                            customC = activeSelectedTest.customC,
                                            upvKmS = activeSelectedTest.ultrasonicPulseVelocity
                                        )
                                        val x = toX(r.toDouble())
                                        val yUp = toY(fc + uVal)
                                        val yLow = toY(max(0.0, fc - uVal))
                                        if (f1) {
                                            pathUpper.moveTo(x, yUp)
                                            pathLower.moveTo(x, yLow)
                                            f1 = false
                                        } else {
                                            pathUpper.lineTo(x, yUp)
                                            pathLower.lineTo(x, yLow)
                                        }
                                    }
                                    drawPath(pathUpper, Color(0xFF38BDF8), style = Stroke(width = 1.5f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(4f, 4f))))
                                    drawPath(pathLower, Color(0xFF38BDF8), style = Stroke(width = 1.5f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(4f, 4f))))
                                }

                                // Target f'c Design Reference line
                                val fcDesignY = toY(activeSelectedTest.fcDesignMpa)
                                drawLine(
                                    chartError.copy(alpha = 0.7f),
                                    Offset(originX, fcDesignY),
                                    Offset(w - 10f, fcDesignY),
                                    strokeWidth = 2f,
                                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(6f, 6f))
                                )

                                // Element point projection dashed lines
                                val elX = toX(activeSelectedTest.meanCorrected.coerceIn(minR, maxR))
                                val elY = toY(activeSelectedTest.estimatedFcMpa.coerceIn(minFc, maxFc))
                                drawLine(chartTertiary.copy(alpha = 0.6f), Offset(elX, originY), Offset(elX, elY), strokeWidth = 1.5f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(4f, 4f)))
                                drawLine(chartTertiary.copy(alpha = 0.6f), Offset(originX, elY), Offset(elX, elY), strokeWidth = 1.5f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(4f, 4f)))
                            }

                            // 5. Test Points
                            if (showTestPoints) {
                                val displayedTests = if (activeSelectedTest != null) {
                                    tests.filter { it.id == activeSelectedTest.id }
                                } else {
                                    tests.filter {
                                        pointStatusFilter == "ALL" || it.status.name == pointStatusFilter
                                    }
                                }

                                displayedTests.forEach { test ->
                                    if (test.status != TestStatus.INVALIDO && test.meanCorrected > 0) {
                                        val px = toX(test.meanCorrected.coerceIn(minR, maxR))
                                        val py = toY(test.estimatedFcMpa.coerceIn(minFc, maxFc))

                                        val pointColor = when (test.status) {
                                            TestStatus.CUMPLE -> chartTertiary
                                            TestStatus.DUDOSO -> chartSecondary
                                            TestStatus.NO_CUMPLE -> chartError
                                            TestStatus.INVALIDO -> InvalidStatusColor
                                            TestStatus.DIAGNOSTICO -> chartPrimary
                                        }

                                        val isHighlighted = selectedTestOnChart?.id == test.id
                                        val radius = if (isHighlighted) 9f else 6f

                                        drawCircle(color = pointColor, radius = radius, center = Offset(px, py))
                                        drawCircle(color = chartPointStroke, radius = radius + 1.5f, center = Offset(px, py), style = Stroke(width = if (isHighlighted) 2.5f else 1.5f))
                                    }
                                }
                            }

                            // 6. Empirical Core Calibration Points (Diamantes amarillos)
                            if (showCorePoints) {
                                customCorePoints.forEach { cp ->
                                    val px = toX(cp.rebound.coerceIn(minR, maxR))
                                    val py = toY(cp.fcMpa.coerceIn(minFc, maxFc))
                                    val dSize = 7f

                                    val diamondPath = Path().apply {
                                        moveTo(px, py - dSize)
                                        lineTo(px + dSize, py)
                                        lineTo(px, py + dSize)
                                        lineTo(px - dSize, py)
                                        close()
                                    }
                                    drawPath(diamondPath, chartSecondary)
                                    drawPath(diamondPath, chartDiamondStroke, style = Stroke(width = 1.5f))
                                }
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(10.dp))

                    // Dynamic Legend
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceAround
                    ) {
                        if (showProceqCurve) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Box(modifier = Modifier.size(12.dp, 3.dp).background(MaterialTheme.colorScheme.primary))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("NTC 3692", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
                            }
                        }
                        if (showNsr10Curve) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Box(modifier = Modifier.size(12.dp, 3.dp).background(MaterialTheme.colorScheme.secondary))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("NSR-10 Col.", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
                            }
                        }
                        if (activeSelectedTest != null && showElementCurve) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Box(modifier = Modifier.size(12.dp, 3.dp).background(MaterialTheme.colorScheme.tertiary))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Curva Elemento", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.tertiary, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                        if (showCorePoints && customCorePoints.isNotEmpty()) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Box(modifier = Modifier.size(8.dp).background(MaterialTheme.colorScheme.secondary, RoundedCornerShape(2.dp)))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Núcleos Diamantados", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.secondary, fontSize = 12.sp)
                            }
                        }
                    }
                }
            }
        }

        // 4. Per-Element Technical Audit & Metrology Card (When element selected)
        activeSelectedTest?.let { test ->
            item {
                Card(
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.tertiary.copy(alpha = 0.6f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Surface(shape = RoundedCornerShape(6.dp), color = MaterialTheme.colorScheme.tertiary.copy(alpha = 0.2f)) {
                                    Text(test.elementTag, fontWeight = FontWeight.Black, color = MaterialTheme.colorScheme.tertiary, modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp))
                                }
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(test.elementType.label, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
                            }
                            Text("${test.status.label} (${test.complianceRatio}%)", fontWeight = FontWeight.Black, color = when(test.status) {
                                TestStatus.CUMPLE -> MaterialTheme.colorScheme.tertiary
                                TestStatus.DUDOSO -> MaterialTheme.colorScheme.secondary
                                TestStatus.NO_CUMPLE -> MaterialTheme.colorScheme.error
                                TestStatus.INVALIDO -> InvalidStatusColor
                                TestStatus.DIAGNOSTICO -> MaterialTheme.colorScheme.primary
                            })
                        }

                        Spacer(modifier = Modifier.height(10.dp))

                        // Metrological parameters table
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Column {
                                Text("Curva / Modelo:", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(test.curveModel.label, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
                                Text("Ecuación: ${test.statusNotes.let { test.curveModel.formula }}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.secondary, fontFamily = FontFamily.Monospace, fontSize = 12.sp)
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                Text("f'c Estimado (± U):", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text("${test.estimatedFcMpa} ± ${test.uncertaintyMpa} MPa", fontWeight = FontWeight.Black, color = MaterialTheme.colorScheme.primary, fontSize = 15.sp)
                                Text("${test.estimatedFcPsi} PSI (Diseño: ${test.fcDesignMpa} MPa)", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }

                        Spacer(modifier = Modifier.height(8.dp))
                        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                        Spacer(modifier = Modifier.height(8.dp))

                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Rebote: R_crudo=${test.meanRaw} (ΔR=${test.correctionAngle}) → R_corr=${test.meanCorrected}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text("CV: ${test.cov}% | s: ${test.stdDev}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }

                        if (test.carbonationDepthMm > 0.0 || test.ultrasonicPulseVelocity > 0.0) {
                            Spacer(modifier = Modifier.height(4.dp))
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                if (test.carbonationDepthMm > 0.0) {
                                    Text("Carbonatación: ${test.carbonationDepthMm} mm", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                if (test.ultrasonicPulseVelocity > 0.0) {
                                    Text("UPV SonReb: ${test.ultrasonicPulseVelocity} km/s", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                                }
                            }
                        }

                        Spacer(modifier = Modifier.height(6.dp))
                        Text(test.statusNotes, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
                    }
                }
            }
        }

        // 5. Empirical Core Drilling Points List (Núcleos de Calibración In-Situ)
        if (customCorePoints.isNotEmpty()) {
            item {
                Card(
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Default.Engineering, contentDescription = null, tint = MaterialTheme.colorScheme.secondary, modifier = Modifier.size(20.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(stringResource(R.string.cores_title), fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface, fontSize = 14.sp, modifier = Modifier.weight(1f, fill = false).semantics { heading() })
                            }
                            Text(stringResource(R.string.cores_count, customCorePoints.size), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }

                        Spacer(modifier = Modifier.height(8.dp))

                        customCorePoints.forEach { cp ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 4.dp)
                                    .background(MaterialTheme.colorScheme.surfaceContainer, RoundedCornerShape(8.dp))
                                    .padding(horizontal = 10.dp, vertical = 6.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column {
                                    Text(cp.source, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface, fontSize = 12.sp)
                                    Text("Rebote Schmidt R = ${cp.rebound} → f'c Núcleo = ${cp.fcMpa} MPa (${SclerometryNorms.mpaToPsi(cp.fcMpa)} PSI)", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.secondary)
                                }
                                IconButton(
                                    onClick = { customCorePoints.remove(cp) }
                                ) {
                                    Icon(Icons.Default.DeleteOutline, contentDescription = stringResource(R.string.cd_delete_core, cp.source), tint = MaterialTheme.colorScheme.error, modifier = Modifier.size(20.dp))
                                }
                            }
                        }
                    }
                }
            }
        }

        // 6. Comparative Model Table
        item {
            Card(
                shape = RoundedCornerShape(22.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Text(stringResource(R.string.models_compare_title), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface, modifier = Modifier.semantics { heading() })
                    Spacer(modifier = Modifier.height(8.dp))

                    val referencePoints = listOf(20, 25, 30, 35, 40, 45, 50)
                    referencePoints.forEach { r ->
                        val fcNtc = SclerometryNorms.calculateFcFromRebound(r.toDouble(), CurveModel.PROCEQ_N_STANDARD)
                        val fcCol = SclerometryNorms.calculateFcFromRebound(r.toDouble(), CurveModel.NSR10_COLOMBIA)
                        val fcAstm = SclerometryNorms.calculateFcFromRebound(r.toDouble(), CurveModel.ASTM_POLYNOMIAL)

                        Row(
                            modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("Rebote R=$r", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
                            Text("NTC: $fcNtc MPa", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                            Text("Ajuste A: $fcCol MPa", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.secondary)
                            Text("Ajuste B: $fcAstm MPa", style = MaterialTheme.typography.bodySmall, color = Color(0xFFC084FC))
                        }
                        HorizontalDivider(color = MaterialTheme.colorScheme.surfaceContainerHigh)
                    }
                }
            }
        }
    }

    // Modal to add a new calibration / core extraction data point to the chart
    if (showAddPointDialog) {
        var newRebound by remember { mutableStateOf("38.0") }
        var newFcMpa by remember { mutableStateOf("34.5") }
        var newSource by remember { mutableStateOf("Extracción de Núcleo (NTC 3658)") }

        AlertDialog(
            onDismissRequest = { showAddPointDialog = false },
            title = {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.AddCircle, contentDescription = null, tint = MaterialTheme.colorScheme.tertiary)
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(stringResource(R.string.add_core_title), fontSize = 16.sp, fontWeight = FontWeight.Bold)
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        stringResource(R.string.add_core_body),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    OutlinedTextField(
                        value = newRebound,
                        onValueChange = { newRebound = it },
                        label = { Text("Rebote Schmidt R") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = newFcMpa,
                        onValueChange = { newFcMpa = it },
                        label = { Text("f'c Núcleo (MPa)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = newSource,
                        onValueChange = { newSource = it },
                        label = { Text("Descripción / Identificación Núcleo") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val r = newRebound.toDoubleOrNull() ?: 35.0
                        val fc = newFcMpa.toDoubleOrNull() ?: 28.0
                        customCorePoints.add(
                            CalibrationPoint(
                                id = "cp-${System.currentTimeMillis()}",
                                rebound = r,
                                fcMpa = fc,
                                source = newSource.trim()
                            )
                        )
                        showAddPointDialog = false
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.tertiary, contentColor = MaterialTheme.colorScheme.onTertiary)
                ) {
                    Text(stringResource(R.string.add_core_confirm), fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showAddPointDialog = false }) {
                    Text(stringResource(R.string.action_cancel), color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            },
            containerColor = MaterialTheme.colorScheme.surface
        )
    }
}

// ----------------------------------------------------
// TAB 2: ANALYTICS & QUALITY NSR-10
// ----------------------------------------------------
@Composable
fun AnalyticsTab(tests: List<SclerometryTest>) {
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // Status Distribution Card
        item {
            Card(
                shape = RoundedCornerShape(22.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(stringResource(R.string.stats_distribution_title), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface, modifier = Modifier.semantics { heading() })
                    Spacer(modifier = Modifier.height(12.dp))

                    val complies = tests.count { it.status == TestStatus.CUMPLE }
                    val doubtful = tests.count { it.status == TestStatus.DUDOSO }
                    val fail = tests.count { it.status == TestStatus.NO_CUMPLE }
                    val invalid = tests.count { it.status == TestStatus.INVALIDO }
                    val total = tests.size.coerceAtLeast(1)

                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        StatusProgressBar(label = "Conforme (≥ 95% f'c diseño)", count = complies, total = total, color = MaterialTheme.colorScheme.tertiary)
                        StatusProgressBar(label = "Zona Dudosa (80% - 95% f'c) NSR-10", count = doubtful, total = total, color = MaterialTheme.colorScheme.secondary)
                        StatusProgressBar(label = "No Conforme (< 80% f'c)", count = fail, total = total, color = MaterialTheme.colorScheme.error)
                        StatusProgressBar(label = "Inválido (Dispersión > 6)", count = invalid, total = total, color = InvalidStatusColor)
                    }
                }
            }
        }

        // Typology Summary Breakdown
        item {
            Card(
                shape = RoundedCornerShape(22.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(stringResource(R.string.stats_typology_title), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface, modifier = Modifier.semantics { heading() })
                    Spacer(modifier = Modifier.height(10.dp))

                    ElementType.entries.forEach { type ->
                        val typeTests = tests.filter { it.elementType == type }
                        if (typeTests.isNotEmpty()) {
                            val avgR = ((typeTests.map { it.meanCorrected }.average()) * 10.0).roundToInt() / 10.0
                            val avgFc = ((typeTests.map { it.estimatedFcMpa }.average()) * 10.0).roundToInt() / 10.0
                            val typeComplies = typeTests.count { it.status == TestStatus.CUMPLE }
                            val typeRate = ((typeComplies.toDouble() / typeTests.size) * 100.0).roundToInt()

                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = MaterialTheme.colorScheme.surfaceContainer,
                                modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(12.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column {
                                        Text(type.label, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
                                        Text("${typeTests.size} ensayos | Rebote prom: $avgR", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text("$avgFc MPa", fontWeight = FontWeight.Black, color = MaterialTheme.colorScheme.primary)
                                        Text("$typeRate% conforme", style = MaterialTheme.typography.labelSmall, color = if (typeRate >= 90) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.secondary)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun StatusProgressBar(label: String, count: Int, total: Int, color: Color) {
    val pct = (count.toFloat() / total.toFloat()).coerceIn(0f, 1f)
    Column {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text("$count (${(pct * 100).roundToInt()}%)", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold, color = color)
        }
        Spacer(modifier = Modifier.height(4.dp))
        LinearProgressIndicator(
            progress = { pct },
            color = color,
            trackColor = MaterialTheme.colorScheme.surfaceContainerHigh,
            modifier = Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(4.dp))
        )
    }
}

// ----------------------------------------------------
// TAB 3: PHOTO GALLERY
// ----------------------------------------------------
@Composable
fun PhotoGalleryTab(tests: List<SclerometryTest>, project: Project) {
    val allPhotosWithTest = remember(tests) {
        val list = mutableListOf<Pair<TestPhoto, SclerometryTest>>()
        tests.forEach { test ->
            test.photos.forEach { photo ->
                list.add(photo to test)
            }
        }
        list
    }
    val hasGeneralPhoto = project.photoUrl != null

    var selectedPhotoPair by remember { mutableStateOf<Pair<TestPhoto, SclerometryTest>?>(null) }
    var showGeneralPhoto by remember { mutableStateOf(false) }

    if (allPhotosWithTest.isEmpty() && !hasGeneralPhoto) {
        Box(
            modifier = Modifier.fillMaxSize().padding(24.dp),
            contentAlignment = Alignment.Center
        ) {
            Card(
                shape = RoundedCornerShape(22.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.fillMaxWidth().padding(32.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Icon(Icons.Default.PhotoCamera, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(48.dp))
                    Spacer(modifier = Modifier.height(12.dp))
                    Text(stringResource(R.string.photos_empty_title), style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(stringResource(R.string.photos_empty_body), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
                }
            }
        }
    } else {
        LazyVerticalGrid(
            columns = GridCells.Fixed(2),
            modifier = Modifier.fillMaxSize().padding(14.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (hasGeneralPhoto) {
                item {
                    val viewGeneralPhotoLabel = stringResource(R.string.cd_view_photo, project.name)
                    Card(
                        shape = RoundedCornerShape(12.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.surfaceContainerHigh),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable(onClickLabel = viewGeneralPhotoLabel, role = Role.Button) { showGeneralPhoto = true }
                    ) {
                        Column {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(120.dp)
                                    .background(MaterialTheme.colorScheme.surfaceContainerHigh),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(Icons.Default.Photo, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(36.dp))
                                Surface(
                                    shape = RoundedCornerShape(4.dp),
                                    color = PHOTO_OVERLAY_BG,
                                    modifier = Modifier.align(Alignment.TopStart).padding(6.dp)
                                ) {
                                    Text(stringResource(R.string.photos_general_label), style = MaterialTheme.typography.labelSmall, color = PHOTO_OVERLAY_FG, modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp))
                                }
                            }
                            Column(modifier = Modifier.padding(8.dp)) {
                                Text(project.name, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurface, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(project.location, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                        }
                    }
                }
            }
            items(allPhotosWithTest) { (photo, test) ->
                val viewPhotoLabel = stringResource(R.string.cd_view_photo, test.elementTag)
                Card(
                    shape = RoundedCornerShape(12.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.surfaceContainerHigh),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable(onClickLabel = viewPhotoLabel, role = Role.Button) { selectedPhotoPair = photo to test }
                ) {
                    Column {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(120.dp)
                                .background(MaterialTheme.colorScheme.surfaceContainerHigh),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Default.Photo, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(36.dp))
                            Surface(
                                shape = RoundedCornerShape(4.dp),
                                color = PHOTO_OVERLAY_BG,
                                modifier = Modifier.align(Alignment.TopStart).padding(6.dp)
                            ) {
                                Text(test.elementTag, style = MaterialTheme.typography.labelSmall, color = PHOTO_OVERLAY_FG, modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp))
                            }
                        }
                        Column(modifier = Modifier.padding(8.dp)) {
                            Text(test.elementType.label, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurface)
                            Text("${test.estimatedFcMpa} MPa (${test.status.label})", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                        }
                    }
                }
            }
        }
    }

    // Photo Lightbox Dialog
    selectedPhotoPair?.let { (photo, test) ->
        AlertDialog(
            onDismissRequest = { selectedPhotoPair = null },
            title = {
                Text("Elemento ${test.elementTag} (${test.elementType.label})", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(200.dp)
                            .background(MaterialTheme.colorScheme.surfaceContainerHigh, RoundedCornerShape(8.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Default.Image, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(48.dp))
                    }
                    Text("Ubicación: ${test.levelAxis}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("Rebote Corregido: ${test.meanCorrected} | f'c Estimado: ${test.estimatedFcMpa} MPa (${test.estimatedFcPsi} PSI)", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                    Text("Estado: ${test.status.label} (${test.complianceRatio}%)", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold, color = if (test.status == TestStatus.CUMPLE) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.secondary)
                }
            },
            confirmButton = {
                Button(onClick = { selectedPhotoPair = null }) {
                    Text(stringResource(R.string.action_close))
                }
            },
            containerColor = MaterialTheme.colorScheme.surface
        )
    }

    // General Project Photo Dialog
    if (showGeneralPhoto) {
        AlertDialog(
            onDismissRequest = { showGeneralPhoto = false },
            title = {
                Text(project.name, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(200.dp)
                            .background(MaterialTheme.colorScheme.surfaceContainerHigh, RoundedCornerShape(8.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Default.Image, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(48.dp))
                    }
                    Text("Ubicación: ${project.location}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    if (project.gpsLat != null && project.gpsLng != null) {
                        Text("GPS: ${project.gpsLat}, ${project.gpsLng}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                    }
                }
            },
            confirmButton = {
                Button(onClick = { showGeneralPhoto = false }) {
                    Text(stringResource(R.string.action_close))
                }
            },
            containerColor = MaterialTheme.colorScheme.surface
        )
    }
}

// Etiqueta sobre miniatura de foto: contraste fijo (no depende del tema) porque va encima de una imagen.
private val PHOTO_OVERLAY_BG = Color.Black.copy(alpha = 0.7f)
private val PHOTO_OVERLAY_FG = Color.White
