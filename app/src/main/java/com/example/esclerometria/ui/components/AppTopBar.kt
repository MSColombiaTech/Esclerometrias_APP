package com.example.esclerometria.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.esclerometria.R
import com.example.esclerometria.model.Project
import com.example.esclerometria.ui.theme.BrandSky
import com.example.esclerometria.ui.theme.BrandSkyLight

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppTopBar(
    projects: List<Project>,
    activeProject: Project?,
    onSelectProject: (String?) -> Unit,
    onNewProject: () -> Unit,
    onNewTest: () -> Unit,
    onOpenCalculator: () -> Unit,
    onOpenNorms: () -> Unit,
    onOpenExport: () -> Unit
) {
    var expandedProjectMenu by remember { mutableStateOf(false) }
    val colors = MaterialTheme.colorScheme

    // Ancho máximo del badge de proyecto: compacto en teléfono (donde la topbar de detalle
    // ya está apretada entre el botón atrás y "+Ensayo"), pero en pantallas anchas (tablets)
    // hay espacio de sobra y truncarlo a 92dp se ve desproporcionadamente angosto.
    val screenWidthDp = LocalConfiguration.current.screenWidthDp
    val projectBadgeMaxWidth = when {
        activeProject == null -> 130.dp
        screenWidthDp >= 600 -> 220.dp
        else -> 92.dp
    }

    val goHomeLabel = stringResource(R.string.cd_go_to_projects)
    val projectSelectorLabel = stringResource(
        R.string.cd_project_selector,
        activeProject?.code ?: stringResource(R.string.topbar_projects)
    )

    // Barra de navegación estilo iOS: fondo translúcido (casi opaco, Compose no difumina
    // el contenido inferior en API < 31), sin elevación tonal y separador fino inferior.
    Surface(
        color = colors.surface.copy(alpha = 0.94f),
        tonalElevation = 0.dp,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                // Left Brand Logo & Title (vuelve a la lista de proyectos).
                // OJO: el Modifier.clickable() a nivel de Row solo se aplica cuando NO hay
                // botón de "atrás" (activeProject == null). Cuando sí hay botón de atrás,
                // tener un IconButton clickable ANIDADO dentro de un Row también clickable
                // provocaba que Scaffold midiera la topBar con una altura absurdamente grande
                // (bug reproducido: franja vacía + botones de la topBar aplastados/partidos
                // en la pantalla de detalle de proyecto). Con el botón de atrás presente ya
                // existe una forma equivalente de volver a la lista, así que el clickable del
                // Row es redundante en ese caso y se omite para evitar el clickable anidado.
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .then(
                            if (activeProject == null) {
                                Modifier.clickable(
                                    onClickLabel = goHomeLabel,
                                    role = Role.Button
                                ) { onSelectProject(null) }
                            } else {
                                Modifier
                            }
                        )
                ) {
                    if (activeProject != null) {
                        IconButton(onClick = { onSelectProject(null) }) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                                contentDescription = stringResource(R.string.cd_back_to_projects),
                                tint = colors.onSurface
                            )
                        }
                    }

                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .clip(RoundedCornerShape(9.dp))
                            .background(
                                // Degradado de marca vertical tipo icono de app iOS (decorativo)
                                Brush.verticalGradient(listOf(BrandSkyLight, BrandSky))
                            ),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Default.Construction,
                            contentDescription = null, // decorativo: el título textual va al lado
                            tint = Color.White,
                            modifier = Modifier.size(22.dp)
                        )
                    }

                    Spacer(modifier = Modifier.width(10.dp))

                    Column {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = stringResource(R.string.brand_name),
                                style = MaterialTheme.typography.titleMedium,
                                color = colors.onSurface,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = stringResource(R.string.brand_suffix),
                                style = MaterialTheme.typography.titleMedium,
                                color = colors.primary,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        Text(
                            text = stringResource(R.string.brand_norms),
                            style = MaterialTheme.typography.labelSmall,
                            color = colors.onSurfaceVariant,
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                // Right Actions
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    // Quick Calculator Button
                    IconButton(
                        onClick = onOpenCalculator,
                        modifier = Modifier.testTag("btn_quick_calc")
                    ) {
                        Icon(
                            imageVector = Icons.Default.Calculate,
                            contentDescription = stringResource(R.string.cd_quick_calculator),
                            tint = colors.primary
                        )
                    }

                    // Normative Info Button
                    IconButton(
                        onClick = onOpenNorms,
                        modifier = Modifier.testTag("btn_normative_guide")
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.MenuBook,
                            contentDescription = stringResource(R.string.cd_normative_guide),
                            tint = colors.primary
                        )
                    }

                    // Export Report Button
                    if (activeProject != null) {
                        IconButton(
                            onClick = onOpenExport,
                            modifier = Modifier.testTag("btn_export_pdf")
                        ) {
                            Icon(
                                imageVector = Icons.Default.Description,
                                contentDescription = stringResource(R.string.cd_technical_report),
                                tint = colors.primary
                            )
                        }
                    }

                    // Project Selector Dropdown
                    Box {
                        Surface(
                            shape = RoundedCornerShape(50),
                            color = colors.primary.copy(alpha = 0.12f),
                            onClick = { expandedProjectMenu = true },
                            modifier = Modifier
                                .heightIn(min = 40.dp)
                                .semantics { contentDescription = projectSelectorLabel }
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .widthIn(max = projectBadgeMaxWidth)
                                    .padding(horizontal = 10.dp, vertical = 8.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Apartment,
                                    contentDescription = null,
                                    tint = colors.primary,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(modifier = Modifier.width(4.dp))
                                Text(
                                    text = activeProject?.code ?: stringResource(R.string.topbar_projects),
                                    style = MaterialTheme.typography.labelMedium,
                                    color = colors.primary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Icon(
                                    imageVector = Icons.Default.UnfoldMore,
                                    contentDescription = null,
                                    tint = colors.primary,
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                        }

                        DropdownMenu(
                            expanded = expandedProjectMenu,
                            onDismissRequest = { expandedProjectMenu = false }
                            // Color de fondo: MenuDefaults (surfaceContainer del tema activo)
                        ) {
                            DropdownMenuItem(
                                text = {
                                    Text(
                                        stringResource(R.string.topbar_view_all_projects),
                                        fontWeight = FontWeight.Bold,
                                        color = colors.onSurface
                                    )
                                },
                                leadingIcon = {
                                    Icon(Icons.AutoMirrored.Filled.List, contentDescription = null, tint = colors.primary)
                                },
                                onClick = {
                                    onSelectProject(null)
                                    expandedProjectMenu = false
                                }
                            )

                            HorizontalDivider(thickness = 0.5.dp, color = colors.outlineVariant)

                            projects.forEach { project ->
                                val isActive = activeProject?.id == project.id
                                DropdownMenuItem(
                                    text = {
                                        Column {
                                            Text(
                                                project.name,
                                                fontWeight = if (isActive) FontWeight.Bold else FontWeight.Normal,
                                                color = if (isActive) colors.primary else colors.onSurface,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                            Text(
                                                "${project.code} • ${project.municipality}",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = colors.onSurfaceVariant
                                            )
                                        }
                                    },
                                    onClick = {
                                        onSelectProject(project.id)
                                        expandedProjectMenu = false
                                    }
                                )
                            }

                            HorizontalDivider(thickness = 0.5.dp, color = colors.outlineVariant)

                            DropdownMenuItem(
                                text = {
                                    Text(
                                        stringResource(R.string.topbar_new_project),
                                        fontWeight = FontWeight.Bold,
                                        color = colors.secondary
                                    )
                                },
                                leadingIcon = {
                                    Icon(Icons.Default.Add, contentDescription = null, tint = colors.secondary)
                                },
                                onClick = {
                                    onNewProject()
                                    expandedProjectMenu = false
                                }
                            )
                        }
                    }

                    // New Test CTA Button (if in project)
                    if (activeProject != null) {
                        Button(
                            onClick = onNewTest,
                            shape = RoundedCornerShape(50),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = colors.primary,
                                contentColor = colors.onPrimary
                            ),
                            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp),
                            modifier = Modifier
                                .heightIn(min = 40.dp)
                                .testTag("btn_new_test_top")
                        ) {
                            Icon(
                                imageVector = Icons.Default.Add,
                                contentDescription = null, // el texto del botón ya lo describe
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(
                                stringResource(R.string.topbar_new_test_short),
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Clip
                            )
                        }
                    }
                }
            }
            HorizontalDivider(thickness = 0.5.dp, color = colors.outlineVariant)
        }
    }
}
