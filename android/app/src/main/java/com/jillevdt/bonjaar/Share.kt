package com.jillevdt.bonjaar

import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** The frame of every image that people share, sized for a phone screen. */
@Composable
private fun ShareFrame(content: @Composable ColumnScope.() -> Unit) {
    Colored(Melk) {
        Column(Modifier.size(360.dp, 640.dp).background(Aubergine)) {
            Column(Modifier.weight(1f).padding(start = 30.dp, top = 36.dp, end = 30.dp), content = content)
            Box(
                Modifier.fillMaxWidth().height(54.dp).background(Radijs).padding(horizontal = 30.dp),
                contentAlignment = Alignment.CenterStart,
            ) { Sign("Bonjaar", 26, width = SignWidth.EXPANDED) }
        }
    }
}

private fun cardText(size: Int) = TextStyle(fontSize = size.sp, lineHeight = (size * 1.25f).sp, fontWeight = FontWeight.SemiBold)

@Composable
private fun ShareTitle(text: String) = Text(text, Modifier.padding(bottom = 8.dp), color = Kauwgom, style = cardText(20))

@Composable
private fun SharePart(title: String, caption: String, size: Int, color: Color) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Sign(title, size, width = SignWidth.CONDENSED, maxLines = 2, available = 300.dp, color = color)
        Text(caption, style = cardText(17))
    }
}

/** Like on the website, this leaves out amounts, store and times. */
@Composable
private fun ShareCard(stats: WrappedStats) = ShareFrame {
    ShareTitle("Mijn ${stats.year} in kassabonnen")
    Sign(stats.persona.name, 76, maxLines = 2, available = 300.dp, color = Vla)
    Spacer(Modifier.weight(1f))
    SharePart("${Format.number(stats.visits)} keer", "aan de kassa gestaan", 58, Melk)
    Spacer(Modifier.weight(1f))
    stats.topProducts.firstOrNull()?.let {
        SharePart(it.name, "lag het vaakst op de band", 48, Sla)
        Spacer(Modifier.weight(1f))
    }
    SharePart(Format.percent(stats.savedShare), "korting gepakt", 58, Mandarijn)
    Spacer(Modifier.weight(1f))
}

/** The image about prices. It leaves out what someone paid. */
@Composable
fun PriceShareCard(report: PriceReport, official: OfficialPrices?) = ShareFrame {
    ShareTitle("Mijn boodschappen werden")
    Sign(Format.movement(report.change), 88, maxLines = 2, available = 300.dp, color = Vla)
    if (report.months.isNotEmpty()) {
        Text(
            "${Format.month(report.months.first().month)} tot en met ${Format.month(report.months.last().month)}",
            Modifier.padding(top = 8.dp),
            style = cardText(15),
        )
    }
    Spacer(Modifier.weight(1f))
    report.items.firstOrNull()?.takeIf { it.to > it.from }?.let {
        SharePart(it.name, "grootste stijger, ${Format.signedPercent(it.to / it.from - 1)}", 42, Mandarijn)
        Spacer(Modifier.weight(1f))
    }
    report.items.lastOrNull()?.takeIf { it.to < it.from }?.let {
        SharePart(it.name, "grootste daler, ${Format.signedPercent(it.to / it.from - 1)}", 42, Sla)
        Spacer(Modifier.weight(1f))
    }
    if (official != null) {
        Text("Eten en drinken werd volgens het CBS ${Format.movement(official.change)}, tot en met ${Format.month(official.until)}.", style = cardText(14))
        Spacer(Modifier.weight(1f))
    }
}

/** Draws a card out of sight and returns the picture, three times as sharp as its size. Again when the key changes. */
@Composable
fun rememberPicture(key: Any?, card: @Composable () -> Unit): ImageBitmap? {
    var picture by remember { mutableStateOf<ImageBitmap?>(null) }
    val layer = rememberGraphicsLayer()
    CompositionLocalProvider(LocalDensity provides Density(3f, 1f)) {
        Box(
            Modifier
                .clearAndSetSemantics {}
                .layout { measurable, _ ->
                    val content = measurable.measure(Constraints())
                    layout(0, 0) { content.place(0, 0) }
                }
                .drawWithContent {
                    // Only into the layer, so nothing shows up on the screen.
                    layer.record { this@drawWithContent.drawContent() }
                },
        ) { card() }
    }
    LaunchedEffect(key) {
        // The card has to be drawn first.
        repeat(2) { withFrameNanos {} }
        picture = layer.toImageBitmap()
    }
    return picture
}

/** Opens Android's share sheet with the picture. */
suspend fun shareImage(context: Context, picture: ImageBitmap, title: String) {
    val file = withContext(Dispatchers.IO) {
        File(context.cacheDir, "images").apply { mkdirs() }.resolve("bonjaar.png").also { file ->
            file.outputStream().use { picture.asAndroidBitmap().compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
    }
    val address = FileProvider.getUriForFile(context, "${context.packageName}.images", file)
    val intent = Intent(Intent.ACTION_SEND).apply {
        type = "image/png"
        putExtra(Intent.EXTRA_STREAM, address)
        // Shows the picture in the share sheet.
        clipData = ClipData.newRawUri(title, address)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    context.startActivity(Intent.createChooser(intent, title))
}

fun shareText(context: Context, text: String) {
    val intent = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
    context.startActivity(Intent.createChooser(intent, null))
}

@Composable
fun ShareSlide(stats: WrappedStats) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val picture = rememberPicture(stats) { ShareCard(stats) }
    Column(Modifier.fillMaxSize().padding(vertical = 12.dp), Arrangement.spacedBy(14.dp)) {
        Sign("Laat je bon zien", 46, width = SignWidth.CONDENSED)
        if (picture != null) {
            Box(Modifier.weight(1f)) {
                Image(
                    picture,
                    "Deelbare afbeelding: ${stats.persona.name}, ${stats.visits} keer aan de kassa",
                    Modifier.clip(RoundedCornerShape(6.dp)),
                    contentScale = ContentScale.Fit,
                )
            }
            Text("Je bedragen, winkel en tijden staan er niet op.", style = Type.subheadlineMedium)
            MainButton("Deel afbeelding") { scope.launch { shareImage(context, picture, "Mijn ${stats.year} in kassabonnen") } }
        }
    }
}
