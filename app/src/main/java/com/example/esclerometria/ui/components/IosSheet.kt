package com.example.esclerometria.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.MutableTransitionState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.launch

/**
 * Piezas reutilizables para presentar contenido modal al estilo iOS:
 *
 *  - [IosPageSheet]: hoja de página completa que sube desde abajo (como `.pageSheet` de UIKit).
 *    Se usa para FORMULARIOS (ensayo, proyecto): no se cierra arrastrando ni tocando fuera,
 *    para no perder lecturas por un gesto accidental. Conserva el manejo del teclado (IME).
 *  - [IosBottomSheet]: ModalBottomSheet de Material 3 con aspecto iOS (asa, esquinas de 28dp).
 *    Se usa para contenido de CONSULTA / acciones (normativa, informe, calculadora).
 *  - [IosSheetHeader] / [IosSheetFooter]: barra de título con botón de cierre circular y
 *    barra inferior de acciones, separadas del cuerpo por líneas finas (hairlines).
 */

val IosSheetShape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)

private val IosEasing = CubicBezierEasing(0.32f, 0.72f, 0f, 1f)

/** Asa (grabber) de 36x5dp centrada en la parte superior de la hoja. Decorativa. */
@Composable
fun SheetGrabber(modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 8.dp, bottom = 4.dp),
        contentAlignment = Alignment.Center
    ) {
        Box(
            modifier = Modifier
                .size(width = 36.dp, height = 5.dp)
                .clip(RoundedCornerShape(50))
                .background(MaterialTheme.colorScheme.onSurface.copy(alpha = 0.22f))
        )
    }
}

/**
 * Hoja de página completa (formularios). Se ancla abajo, ocupa casi todo el alto
 * dejando visible la franja superior atenuada, y en tablets se limita a 840dp de ancho.
 */
@Composable
fun IosPageSheet(
    onDismissRequest: () -> Unit,
    content: @Composable ColumnScope.() -> Unit
) {
    // Insets de la ventana anfitriona (Activity). En algunos dispositivos (p. ej. tablets Samsung
    // con barra de tareas) la ventana del Dialog no recibe insets de barras de sistema, así que se
    // toma el máximo entre los de la Activity y los del propio diálogo.
    val density = LocalDensity.current
    val hostBars = WindowInsets.navigationBars.union(WindowInsets.tappableElement)
    val hostBottomPx = hostBars.getBottom(density)
    val hostTopPx = WindowInsets.statusBars.getTop(density)

    Dialog(
        onDismissRequest = onDismissRequest,
        // decorFitsSystemWindows = false: la hoja recibe los insets del teclado (IME)
        properties = DialogProperties(
            usePlatformDefaultWidth = false,
            decorFitsSystemWindows = false,
            dismissOnClickOutside = false
        )
    ) {
        val visibleState = remember { MutableTransitionState(false).apply { targetState = true } }
        val ownBars = WindowInsets.navigationBars.union(WindowInsets.tappableElement)
        val bottomPad = with(density) { maxOf(hostBottomPx, ownBars.getBottom(density)).toDp() }
        val topPad = with(density) { maxOf(hostTopPx, WindowInsets.statusBars.getTop(density)).toDp() }
        Box(
            modifier = Modifier
                .fillMaxSize()
                .imePadding(),
            contentAlignment = Alignment.BottomCenter
        ) {
            AnimatedVisibility(
                visibleState = visibleState,
                enter = slideInVertically(animationSpec = tween(420, easing = IosEasing)) { it } +
                    fadeIn(animationSpec = tween(180))
            ) {
                Surface(
                    modifier = Modifier
                        .padding(top = topPad + 10.dp)
                        .widthIn(max = 840.dp)
                        .fillMaxWidth()
                        .fillMaxHeight(),
                    shape = IosSheetShape,
                    color = MaterialTheme.colorScheme.surface,
                    shadowElevation = 16.dp
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            // Barra de navegación + barra de tareas de tablets: el pie de
                            // acciones nunca queda debajo de ellas.
                            .padding(bottom = bottomPad)
                    ) {
                        SheetGrabber()
                        content()
                    }
                }
            }
        }
    }
}

/**
 * Hoja inferior modal (consulta / acciones). Se abre expandida; se puede cerrar
 * arrastrando hacia abajo o tocando fuera. [content] recibe `close`, que anima el
 * descenso de la hoja antes de invocar [onDismissRequest].
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun IosBottomSheet(
    onDismissRequest: () -> Unit,
    content: @Composable ColumnScope.(close: () -> Unit) -> Unit
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scope = rememberCoroutineScope()
    val close: () -> Unit = {
        scope.launch { sheetState.hide() }.invokeOnCompletion {
            if (!sheetState.isVisible) onDismissRequest()
        }
    }
    ModalBottomSheet(
        onDismissRequest = onDismissRequest,
        sheetState = sheetState,
        sheetMaxWidth = 840.dp,
        shape = IosSheetShape,
        containerColor = MaterialTheme.colorScheme.surface,
        contentColor = MaterialTheme.colorScheme.onSurface,
        tonalElevation = 0.dp,
        dragHandle = { SheetGrabber() }
    ) {
        content(close)
    }
}

/**
 * Barra de título de hoja: icono en cuadrado redondeado tintado, título semibold,
 * subtítulo opcional y botón de cierre circular gris (48dp de área táctil).
 */
@Composable
fun IosSheetHeader(
    title: String,
    onClose: () -> Unit,
    closeContentDescription: String,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    icon: ImageVector? = null,
    iconTint: Color = MaterialTheme.colorScheme.primary,
    subtitleColor: Color = MaterialTheme.colorScheme.onSurfaceVariant
) {
    val colors = MaterialTheme.colorScheme
    Column(modifier = modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 20.dp, end = 8.dp, top = 2.dp, bottom = 10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (icon != null) {
                Box(
                    modifier = Modifier
                        .size(36.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(iconTint.copy(alpha = 0.14f)),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(icon, contentDescription = null, tint = iconTint, modifier = Modifier.size(20.dp))
                }
                Spacer(modifier = Modifier.width(12.dp))
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleLarge,
                    color = colors.onSurface,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.semantics { heading() }
                )
                if (subtitle != null) {
                    Text(
                        text = subtitle,
                        style = MaterialTheme.typography.bodySmall,
                        color = subtitleColor,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
            IconButton(onClick = onClose) {
                Box(
                    modifier = Modifier
                        .size(30.dp)
                        .clip(CircleShape)
                        .background(colors.onSurface.copy(alpha = 0.08f)),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        Icons.Default.Close,
                        contentDescription = closeContentDescription,
                        tint = colors.onSurfaceVariant,
                        modifier = Modifier.size(17.dp)
                    )
                }
            }
        }
        IosHairline()
    }
}

/** Barra inferior de acciones con separador fino superior. */
@Composable
fun IosSheetFooter(
    modifier: Modifier = Modifier,
    horizontalArrangement: Arrangement.Horizontal = Arrangement.End,
    content: @Composable RowScope.() -> Unit
) {
    Column(modifier = modifier.fillMaxWidth()) {
        IosHairline()
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            horizontalArrangement = horizontalArrangement,
            verticalAlignment = Alignment.CenterVertically,
            content = content
        )
    }
}

/** Separador fino de 0.5dp al estilo iOS. [startIndent] para listas con sangría. */
@Composable
fun IosHairline(modifier: Modifier = Modifier, startIndent: androidx.compose.ui.unit.Dp = 0.dp) {
    HorizontalDivider(
        modifier = modifier.padding(start = startIndent),
        thickness = 0.5.dp,
        color = MaterialTheme.colorScheme.outlineVariant
    )
}
