package com.jillevdt.bonjaar

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp

val Aubergine = Color(0xFF35103A)
val Vla = Color(0xFFFFD23F)
val Radijs = Color(0xFFD61F52)
val Sla = Color(0xFFBFE05A)
val Mandarijn = Color(0xFFFF8A1F)
val Spinazie = Color(0xFF0F5B3E)
val Bosbes = Color(0xFF3B3FD8)
val Kauwgom = Color(0xFFFFB3CF)
val Melk = Color(0xFFFDFDFF)
val Rubber = Color(0xFF201A22)

/** The text sizes of the iPhone app. They grow along with the text size that people chose. */
object Type {
    private val base = TextStyle(platformStyle = PlatformTextStyle(includeFontPadding = false))
    private fun style(size: Int, weight: FontWeight = FontWeight.Normal) =
        base.copy(fontSize = size.sp, lineHeight = (size * 1.28f).sp, fontWeight = weight)

    val title2 = style(22, FontWeight.Black)
    val title3 = style(20, FontWeight.Medium)
    val title3Bold = style(20, FontWeight.Bold)
    val title3Black = style(20, FontWeight.Black)
    val headline = style(17, FontWeight.SemiBold)
    val body = style(17)
    val bodyMedium = style(17, FontWeight.Medium)
    val subheadline = style(15)
    val subheadlineMedium = style(15, FontWeight.Medium)
    val subheadlineBold = style(15, FontWeight.Bold)
    val footnote = style(13)
    val footnoteBold = style(13, FontWeight.Bold)
    val caption = style(12)
    val caption2 = style(11)

    fun black(size: Int) = style(size, FontWeight.Black)
}

/** Keeps numbers below each other when they change. */
val TextStyle.tabular get() = copy(fontFeatureSettings = "tnum")

/** How wide the letters of a sign are, as on the iPhone. */
@OptIn(ExperimentalTextApi::class)
enum class SignWidth(width: Float) {
    COMPRESSED(25f), CONDENSED(45f), STANDARD(90f), EXPANDED(135f);

    val family = FontFamily(
        Font(
            R.font.roboto_flex,
            weight = FontWeight.Black,
            variationSettings = FontVariation.Settings(
                FontVariation.weight(850), FontVariation.width(width), FontVariation.Setting("opsz", 40f),
            ),
        ),
    )
}

/** The width of the screen without its margins. */
val screenWidth: Dp
    @Composable get() = with(LocalDensity.current) { LocalWindowInfo.current.containerSize.width.toDp() }

/**
 * Headlines set like a market price sign: heavy and tight. Words are never broken. The text
 * shrinks until the longest word fits, because Dutch has long ones. It grows a little with the
 * text size that people chose.
 */
@Composable
fun Sign(
    text: String,
    size: Int,
    modifier: Modifier = Modifier,
    width: SignWidth = SignWidth.COMPRESSED,
    maxLines: Int = 4,
    available: Dp = screenWidth - 48.dp,
    color: Color = Color.Unspecified,
) {
    val density = LocalDensity.current
    val measurer = rememberTextMeasurer()
    val (lines, fitted) = remember(text, size, width, maxLines, available, density) {
        // Widths grow along with the size, so measuring once is enough.
        val sample = 100f
        val style = TextStyle(fontFamily = width.family, fontWeight = FontWeight.Black, fontSize = with(density) { sample.dp.toSp() })
        val measure = { part: String -> with(density) { measurer.measure(part, style, softWrap = false).size.width.toDp().value } / sample }
        val space = measure("n n") - measure("nn")
        val words = text.split(" ").filter { it.isNotEmpty() }.map { it to measure(it) }
        var points = size * density.fontScale.coerceIn(1f, 1.3f)
        var result: List<Pair<String, Float>>
        while (true) {
            val limit = available.value / points
            result = words.fold(emptyList()) { done, (word, wide) ->
                val last = done.lastOrNull()
                if (last != null && last.second + space + wide <= limit) {
                    done.dropLast(1) + ("${last.first} $word" to last.second + space + wide)
                } else {
                    done + (word to wide)
                }
            }
            if (points <= 20 || (result.size <= maxLines && result.all { it.second <= limit })) break
            points -= 2
        }
        result.map { it.first } to points
    }
    Text(
        lines.joinToString("\n"),
        modifier.clearAndSetSemantics {
            contentDescription = text
            heading()
        },
        color = color,
        softWrap = false,
        style = TextStyle(
            fontFamily = width.family,
            fontWeight = FontWeight.Black,
            fontSize = with(density) { fitted.dp.toSp() },
            lineHeight = 0.9.em,
            lineHeightStyle = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None),
            platformStyle = PlatformTextStyle(includeFontPadding = false),
        ),
    )
}

@Composable
fun Note(text: String, modifier: Modifier = Modifier) = Text(text, modifier, style = Type.title3)

@Composable
fun MainButton(title: String, modifier: Modifier = Modifier, enabled: Boolean = true, onClick: () -> Unit) {
    Text(
        title,
        modifier
            .fillMaxWidth()
            .alpha(if (enabled) 1f else 0.45f)
            .clip(CircleShape)
            .background(Aubergine)
            .clickable(enabled, role = Role.Button, onClick = onClick)
            .padding(horizontal = 20.dp, vertical = 18.dp),
        color = Melk,
        textAlign = TextAlign.Center,
        style = Type.title3Bold,
    )
}

/** Text to tap, with enough room for a finger. */
@Composable
fun LinkButton(
    title: String,
    modifier: Modifier = Modifier,
    style: TextStyle = Type.headline,
    underline: Boolean = true,
    enabled: Boolean = true,
    description: String? = null,
    onClick: () -> Unit,
) {
    Box(
        modifier.clickable(enabled, role = Role.Button, onClick = onClick).heightIn(min = 44.dp),
        contentAlignment = Alignment.CenterStart,
    ) {
        Text(
            title,
            if (description == null) Modifier else Modifier.semantics { contentDescription = description },
            style = style,
            textDecoration = if (underline) TextDecoration.Underline else null,
        )
    }
}

/** The page also says how to reach us, for example about a name on the leaderboard. */
@Composable
fun PrivacyLink(style: TextStyle = Type.headline) {
    val browser = LocalUriHandler.current
    LinkButton("Privacy en contact", style = style) { browser.openUri("${Site.ADDRESS}/privacy") }
}

@Composable
fun Pill(title: String, isSelected: Boolean, fill: Color = Melk.copy(alpha = 0.15f), enabled: Boolean = true, onClick: () -> Unit) {
    Box(
        Modifier
            .clip(CircleShape)
            .background(if (isSelected) Vla else fill)
            .semantics { selected = isSelected }
            .clickable(enabled, role = Role.Button, onClick = onClick)
            .heightIn(min = 44.dp)
            .padding(horizontal = 16.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(title, color = if (isSelected) Aubergine else Melk, style = Type.headline, maxLines = 1)
    }
}

/** Pills in one line that scrolls up to the edges of the screen. */
@Composable
fun Pills(margin: Dp = 24.dp, content: @Composable RowScope.() -> Unit) {
    Row(
        Modifier
            .bleed(margin)
            .horizontalScroll(rememberScrollState())
            .padding(PaddingValues(horizontal = margin)),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        content = content,
    )
}

/** Uses the margins at both sides too. */
private fun Modifier.bleed(margin: Dp) = layout { measurable, limits ->
    val extra = margin.roundToPx()
    val content = measurable.measure(limits.copy(minWidth = 0, maxWidth = limits.maxWidth + 2 * extra))
    layout(limits.maxWidth, content.height) { content.place(-extra, 0) }
}

/** A text field on white paper, without corrections because names and products are not in the dictionary. */
@Suppress("DEPRECATION") // The newer text field keeps its own state, and these screens need the text itself.
@Composable
fun EntryField(prompt: String, text: String, enabled: Boolean = true, onChange: (String) -> Unit) {
    val focus = LocalFocusManager.current
    BasicTextField(
        text,
        onChange,
        Modifier.fillMaxWidth().semantics { contentDescription = prompt },
        enabled = enabled,
        singleLine = true,
        textStyle = Type.title3.copy(color = Aubergine, fontWeight = FontWeight.Normal),
        cursorBrush = SolidColor(Aubergine),
        keyboardOptions = KeyboardOptions(
            capitalization = KeyboardCapitalization.Sentences, autoCorrectEnabled = false, imeAction = ImeAction.Done,
        ),
        keyboardActions = KeyboardActions { focus.clearFocus() },
    ) { field ->
        Box(Modifier.background(Melk).padding(14.dp)) {
            if (text.isEmpty()) {
                Text(
                    prompt,
                    Modifier.clearAndSetSemantics {},
                    color = Aubergine.copy(alpha = 0.6f),
                    style = Type.title3.copy(fontWeight = FontWeight.Normal),
                )
            }
            field()
        }
    }
}

/** A message on a coloured block. */
@Composable
fun MessageBlock(text: String, background: Color) {
    Text(text, Modifier.fillMaxWidth().background(background).padding(14.dp), color = Aubergine, style = Type.headline)
}

private object TornPaper : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline {
        val teeth = (size.width / with(density) { 20.dp.toPx() }).toInt().coerceAtLeast(1)
        val step = size.width / teeth
        val edge = size.height - step / 2
        return Outline.Generic(
            Path().apply {
                lineTo(size.width, 0f)
                lineTo(size.width, edge)
                for (tooth in 0 until teeth) {
                    val right = size.width - tooth * step
                    lineTo(right - step / 2, size.height)
                    lineTo(right - step, edge)
                }
                close()
            },
        )
    }
}

/** White paper with a torn edge. */
@Composable
fun Paper(
    modifier: Modifier = Modifier,
    spacing: Dp = 14.dp,
    padding: PaddingValues = PaddingValues(start = 18.dp, top = 20.dp, end = 18.dp, bottom = 34.dp),
    content: @Composable ColumnScope.() -> Unit,
) {
    CompositionLocalProvider(LocalContentColor provides Aubergine) {
        Column(
            modifier.fillMaxWidth().background(Melk, TornPaper).padding(padding),
            verticalArrangement = Arrangement.spacedBy(spacing),
            content = content,
        )
    }
}

/** A bar that shows a part of the whole width. */
@Composable
fun Bar(share: Double, color: Color, modifier: Modifier = Modifier) {
    Box(modifier.fillMaxWidth()) {
        Box(
            Modifier
                .fillMaxWidth(share.toFloat().let { if (it.isNaN()) 0f else it.coerceIn(0.005f, 1f) })
                .heightIn(min = 14.dp)
                .background(color),
        )
    }
}

@Composable
fun Confirm(title: String, message: String, action: String, cancel: String, onDismiss: () -> Unit, onConfirm: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        confirmButton = {
            TextButton({ onDismiss(); onConfirm() }) { Text(action, color = Radijs, style = Type.headline) }
        },
        dismissButton = { TextButton(onDismiss) { Text(cancel, color = Aubergine, style = Type.headline) } },
        title = { Text(title, style = Type.title3Bold) },
        text = { Text(message, style = Type.subheadline) },
        containerColor = Melk,
        titleContentColor = Aubergine,
        textContentColor = Aubergine,
    )
}

/** Icons from Google's Material Symbols, on a grid of 24 by 24. */
enum class Symbol(path: String) {
    NEXT("M10,6L8.59,7.41 13.17,12l-4.58,4.59L10,18l6,-6z"),
    BACK("M15.41,7.41L14,6l-6,6 6,6 1.41,-1.41L10.83,12z"),
    LOCK("M18,8h-1L17,6c0,-2.76 -2.24,-5 -5,-5S7,3.24 7,6v2L6,8c-1.1,0 -2,0.9 -2,2v10c0,1.1 0.9,2 2,2h12c1.1,0 2,-0.9 2,-2L20,10c0,-1.1 -0.9,-2 -2,-2zM12,17c-1.1,0 -2,-0.9 -2,-2s0.9,-2 2,-2 2,0.9 2,2 -0.9,2 -2,2zM15.1,8L8.9,8L8.9,6c0,-1.71 1.39,-3.1 3.1,-3.1 1.71,0 3.1,1.39 3.1,3.1v2z"),
    FLAG("M12.36,6l0.4,2L18,8v6h-3.36l-0.4,-2L7,12L7,6h5.36M14,4L5,4v17h2v-7h5.6l0.4,2h7L20,6h-5.6L14,4z"),
    CHART("M16,6l2.29,2.29 -4.88,4.88 -4,-4L2,16.59 3.41,18l6,-6 4,4 6.3,-6.29L22,12L22,6z"),
    LIST("M19,5v14L5,19L5,5h14m1.1,-2L3.9,3c-0.5,0 -0.9,0.4 -0.9,0.9v16.2c0,0.4 0.4,0.9 0.9,0.9h16.2c0.4,0 0.9,-0.5 0.9,-0.9L21,3.9c0,-0.5 -0.5,-0.9 -0.9,-0.9zM11,7h6v2h-6L11,7zM11,11h6v2h-6v-2zM11,15h6v2h-6zM7,7h2v2L7,9zM7,11h2v2L7,13zM7,15h2v2L7,17z"),
    RANKING("M2,17h2v0.5L3,17.5v1h1v0.5L2,19v1h3v-4L2,16v1zM3,8h1L4,4L2,4v1h1v3zM2,11h1.8L2,13.1v0.9h3v-1L3.2,13L5,10.9L5,10L2,10v1zM7,5v2h14L21,5L7,5zM7,19h14v-2L7,17v2zM7,13h14v-2L7,11v2z"),
    MORE("M12,2C6.48,2 2,6.48 2,12s4.48,10 10,10 10,-4.48 10,-10S17.52,2 12,2zM12,20c-4.42,0 -8,-3.58 -8,-8s3.58,-8 8,-8 8,3.58 8,8 -3.58,8 -8,8zM7.5,10.75a1.25,1.25 0 1,0 0,2.5 1.25,1.25 0 1,0 0,-2.5zM12,10.75a1.25,1.25 0 1,0 0,2.5 1.25,1.25 0 1,0 0,-2.5zM16.5,10.75a1.25,1.25 0 1,0 0,2.5 1.25,1.25 0 1,0 0,-2.5z");

    val image: ImageVector by lazy {
        ImageVector.Builder(name, 24.dp, 24.dp, 24f, 24f)
            .addPath(addPathNodes(path), fill = SolidColor(Color.Black)).build()
    }
}

@Composable
fun SymbolIcon(symbol: Symbol, size: Dp, modifier: Modifier = Modifier, description: String? = null) =
    Icon(symbol.image, description, modifier.size(size))

/** Sets the colours that text and icons have by default. */
@Composable
fun Colored(foreground: Color, content: @Composable () -> Unit) =
    CompositionLocalProvider(LocalContentColor provides foreground, LocalTextStyle provides Type.body, content = content)
