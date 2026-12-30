package com.jillevdt.bonjaar

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.SubcomposeLayout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.round
import kotlin.math.sqrt

/** The slides of the website's components/slides.tsx, in the same order and colors. */
enum class Slide(val label: String, val grocery: String, val background: Color, val foreground: Color) {
    START("Begin", "jar", Vla, Aubergine),
    VISITS("Bezoeken", "milk", Radijs, Melk),
    MOMENT("Je vaste moment", "bread", Aubergine, Melk),
    STORES("Je winkels", "bottle", Bosbes, Melk),
    PRODUCTS("Meest gekocht", "carrot", Sla, Aubergine),
    CATEGORIES("Je schappen", "can", Mandarijn, Aubergine),
    SPENT("Uitgegeven", "bottle", Spinazie, Melk),
    PRICES("Prijzen", "can", Radijs, Melk),
    SAVED("Bespaard", "box", Kauwgom, Aubergine),
    COMPARISON("Jaar tegen jaar", "jar", Mandarijn, Aubergine),
    PERSONA("Jouw type", "cheese", Bosbes, Melk),
    LEADERBOARD("Ranglijst", "carrot", Sla, Aubergine),
    SHARE("Delen", "divider", Vla, Aubergine);

    companion object {
        fun all(stats: WrappedStats): List<Slide> = entries.filter {
            when (it) {
                STORES -> stats.stores != null
                PRODUCTS -> stats.topProducts.size >= 3
                CATEGORIES -> stats.categories.size >= 3
                PRICES -> stats.prices != null
                SAVED -> stats.saved > 0
                COMPARISON -> stats.comparison != null
                else -> true
            }
        }
    }
}

@Composable
fun SlideView(model: YearModel, slide: Slide, stats: WrappedStats, isExample: Boolean) {
    Box(Modifier.fillMaxSize().padding(horizontal = 24.dp), contentAlignment = Alignment.CenterStart) {
        when (slide) {
            Slide.START -> Scrolling { Start(stats, isExample) }
            Slide.VISITS -> Scrolling { Visits(stats) }
            Slide.MOMENT -> Scrolling { Moment(stats) }
            Slide.STORES -> stats.stores?.let { Scrolling { StoreSlide(it) } }
            Slide.PRODUCTS -> Scrolling { Products(stats) }
            Slide.CATEGORIES -> Scrolling { Categories(stats) }
            Slide.SPENT -> Scrolling { Spent(stats) }
            Slide.PRICES -> stats.prices?.let { PriceSlide(model, it, stats.year, isExample) }
            Slide.SAVED -> Scrolling { Saved(stats) }
            Slide.COMPARISON -> stats.comparison?.let { ComparisonSlide(it, stats.year) }
            Slide.PERSONA -> Scrolling { PersonaPart(stats) }
            Slide.LEADERBOARD -> Scrolling { LeaderboardSlide(model, stats, isExample) }
            Slide.SHARE -> ShareSlide(stats)
        }
    }
}

/** Slides only scroll when they don't fit on the screen, such as with large text. */
@Composable
private fun Scrolling(spacing: Dp = 24.dp, content: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier.fillMaxWidth().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(spacing),
        content = content,
    )
}

/** Shows the first one that fits. The last one scrolls when it has to. */
@Composable
private fun FirstThatFits(vararg options: @Composable () -> Unit) {
    SubcomposeLayout { limits ->
        val endless = Constraints(minWidth = limits.maxWidth, maxWidth = limits.maxWidth)
        for ((index, option) in options.withIndex()) {
            val isLast = index == options.lastIndex
            val content = if (isLast) ({ Box(Modifier.verticalScroll(rememberScrollState())) { option() } }) else option
            val placed = subcompose(index, content).map { it.measure(if (isLast) endless.copy(maxHeight = limits.maxHeight) else endless) }
            val height = placed.maxOfOrNull { it.height } ?: 0
            if (isLast || height <= limits.maxHeight) {
                return@SubcomposeLayout layout(limits.maxWidth, height) { placed.forEach { it.place(0, 0) } }
            }
        }
        layout(0, 0) {}
    }
}

private fun times(count: Int) = "${Format.number(count)} keer"

@Composable
private fun Start(stats: WrappedStats, isExample: Boolean) {
    Sign("Jouw ${stats.year} in kassabonnen", 110)
    Note(if (isExample) "Dit is een voorbeeld met verzonnen boodschappen." else "Alles ligt klaar op de band.")
    if (stats.missing > 0) {
        Note("${Format.receipts(stats.missing)} ${if (stats.missing == 1) "kon" else "konden"} niet helemaal worden geladen, dus niet alles telt mee.")
    }
}

private fun visitsNote(stats: WrappedStats): String {
    if (stats.visits == 1) return "Dat was in ${stats.busiestMonth.name}."
    val change = stats.visitsChange ?: 0
    return "Gemiddeld elke ${Format.decimal(stats.daysBetweenVisits)} dagen. In ${stats.busiestMonth.name} kwam je het vaakst: ${times(stats.busiestMonth.visits)}." +
        if (change == 0) "" else " Je ging ${times(abs(change))} ${if (change > 0) "vaker" else "minder"} dan in dezelfde periode van ${stats.year - 1}."
}

@Composable
private fun Visits(stats: WrappedStats) {
    Sign(Format.number(stats.visits), 170, width = SignWidth.EXPANDED, maxLines = 1)
    Sign("keer stond je aan de kassa", 44, width = SignWidth.STANDARD)
    Note(visitsNote(stats))
}

@Composable
private fun Moment(stats: WrappedStats) {
    Column {
        Sign("${stats.topWeekday.capitalizedFirst()} is je dag,", 60, width = SignWidth.CONDENSED, maxLines = 1)
        Sign("${stats.topHour} uur je tijd", 60, width = SignWidth.CONDENSED, maxLines = 1)
    }
    HourChart(stats.hours)
}

@Composable
private fun Products(stats: WrappedStats) {
    Sign("Dit lag het vaakst op je band", 54, width = SignWidth.CONDENSED, maxLines = 2)
    // The rows have a fixed height.
    LimitedText { TopProducts(stats.topProducts) }
    val others = stats.uniqueProducts - stats.topProducts.size
    if (others > 0) Note("En nog ${Format.number(others)} andere producten.")
}

@Composable
private fun Categories(stats: WrappedStats) {
    Sign("Hier ging het meeste geld heen", 54, width = SignWidth.CONDENSED, maxLines = 2)
    Shelf(stats.categories)
}

@Composable
private fun Spent(stats: WrappedStats) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Sign("Je hele jaar kostte", 34, width = SignWidth.STANDARD)
        Sign(Format.euro(stats.spent, cents = false), 130, width = SignWidth.CONDENSED, maxLines = 1)
    }
    Paper(padding = PaddingValues(start = 20.dp, top = 22.dp, end = 20.dp, bottom = 34.dp)) {
        listOf(
            "Aantal bonnen" to Format.number(stats.visits),
            "Gemiddelde bon" to Format.euro(stats.averageReceipt),
            "Grootste bon, ${Format.day(stats.biggestReceipt.date)}" to Format.euro(stats.biggestReceipt.total),
        ).forEach { (label, value) ->
            Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, Arrangement.spacedBy(12.dp)) {
                Text(label, Modifier.weight(1f))
                Text(value, style = Type.body.tabular, fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun Saved(stats: WrappedStats) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Sign(Format.euro(stats.saved, cents = false), 130, width = SignWidth.CONDENSED, maxLines = 1)
        Sign("hield je in je zak", 40, width = SignWidth.STANDARD)
    }
    Note("Dat is ${Format.percent(stats.savedShare)} korting op alles wat je kocht.")
}

@Composable
private fun PersonaPart(stats: WrappedStats) {
    Sign(stats.persona.name, 130)
    Note(stats.persona.reason)
}

private fun storesNote(stores: WrappedStats.Stores): String {
    val favorite = stores.favorite
    val text = if (stores.count == 1) "Je ging altijd naar ${favorite.street} in ${favorite.city}."
    else "Je vaste stek: ${favorite.street} in ${favorite.city}, ${times(favorite.visits)}."
    return text + when (stores.offMap) {
        0 -> ""
        1 -> " 1 winkel staat niet op de kaart."
        else -> " ${stores.offMap} winkels staan niet op de kaart."
    }
}

@Composable
private fun StoreSlide(stores: WrappedStats.Stores) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        StoreMap(stores.dots)
        Text("Kaart: © OpenStreetMap-bijdragers, CBS en Kadaster", style = Type.caption2)
    }
    Sign(
        if (stores.count == 1) "Trouw aan één winkel" else "Je kwam in ${stores.count} winkels",
        56, width = SignWidth.CONDENSED, maxLines = 2,
    )
    Note(storesNote(stores))
}

/** The picture and the positions both come from lib/wrapped/netherlands.ts. */
@Composable
private fun StoreMap(dots: List<WrappedStats.Stores.Dot>) {
    val most = (dots.firstOrNull()?.visits ?: 1).toDouble()
    val map = Drawing["netherlands"]
    Box(Modifier.height(320.dp).semantics(mergeDescendants = true) { contentDescription = "Kaart van Nederland met ${dots.size} winkels" }) {
        DrawingView("netherlands", Modifier.fillMaxHeight())
        Canvas(Modifier.matchParentSize()) {
            val scale = size.width / map.width
            // The favorite comes first in the list and is drawn last, on top of its neighbours.
            for ((index, dot) in dots.withIndex().reversed()) {
                val radius = scale * (3 + 5 * sqrt(dot.visits / most)).toFloat()
                val center = Offset((dot.x * scale).toFloat(), (dot.y * scale).toFloat())
                drawCircle(if (index == 0) Vla else Kauwgom, radius, center)
                drawCircle(Aubergine, radius, center, style = Stroke(1.5.dp.toPx()))
            }
        }
    }
}

@Composable
private fun ComparisonSlide(comparison: WrappedStats.Comparison, year: Int) {
    // The second one is for small phones, the last one for large text.
    FirstThatFits(
        { ComparisonContent(comparison, year, 52, 20.dp) },
        { ComparisonContent(comparison, year, 36, 10.dp) },
        { ComparisonContent(comparison, year, 36, 10.dp, labelsOnTop = LocalDensity.current.fontScale > 1.1f) },
    )
}

private fun comparisonHeadline(comparison: WrappedStats.Comparison, year: Int): String {
    val difference = round(comparison.spent[1] - comparison.spent[0])
    if (difference == 0.0) return "Je gaf evenveel uit als in ${year - 1}"
    return "Je gaf ${Format.euro(abs(difference), cents = false)} ${if (difference > 0) "meer" else "minder"} uit dan in ${year - 1}"
}

@Composable
private fun ComparisonContent(comparison: WrappedStats.Comparison, year: Int, headlineSize: Int, spacing: Dp, labelsOnTop: Boolean = false) {
    val count = { value: Double -> Format.number(value.toInt()) }
    val rows = listOf<Triple<String, List<Double>?, (Double) -> String>>(
        Triple("Bezoeken", comparison.visits, count),
        Triple("Uitgegeven", comparison.spent, { Format.euro(it, cents = false) }),
        Triple("Gemiddelde bon", comparison.averageReceipt, { Format.euro(it) }),
        Triple("Korting", comparison.savedShare, Format::percent),
        Triple("Soorten producten", comparison.uniqueProducts, count),
    )
    Column(verticalArrangement = Arrangement.spacedBy(spacing)) {
        Sign(comparisonHeadline(comparison, year), headlineSize, width = SignWidth.CONDENSED)
        Paper(spacing = spacing * 0.4f, padding = PaddingValues(start = 18.dp, top = 16.dp, end = 18.dp, bottom = 30.dp)) {
            TableRow("", "${year - 1}", "$year", labelsOnTop, isHeader = true)
            for ((label, pair, format) in rows) if (pair != null) TableRow(label, format(pair[0]), format(pair[1]), labelsOnTop)
        }
        Habits("Nieuw op je band", comparison.started)
        Habits("Niet meer gekocht", comparison.stopped)
        Text("Allebei tot en met ${Format.day(comparison.until)}.", style = Type.subheadlineMedium)
    }
}

/** With large text there is no room for the label next to the numbers. */
@Composable
private fun TableRow(label: String, before: String, after: String, labelOnTop: Boolean, isHeader: Boolean = false) {
    val style = if (isHeader) Type.title3Black.tabular else Type.body.tabular
    val align = if (labelOnTop) TextAlign.Start else TextAlign.End
    Column(Modifier.semantics(mergeDescendants = true) {}) {
        if (labelOnTop && !isHeader) Text(label)
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
            if (!labelOnTop) Text(label, Modifier.weight(1.7f))
            // An amount never breaks in the middle.
            Text(before, Modifier.weight(1f), style = style, textAlign = align, maxLines = 1, autoSize = numberSize(style))
            Text(
                after, Modifier.weight(1f), style = style, textAlign = align, maxLines = 1, autoSize = numberSize(style),
                fontWeight = if (isHeader) FontWeight.Black else FontWeight.Bold,
            )
        }
    }
}

private fun numberSize(style: TextStyle) =
    TextAutoSize.StepBased(minFontSize = style.fontSize * 0.4f, maxFontSize = style.fontSize, stepSize = 0.5.sp)

@Composable
private fun Habits(label: String, names: List<String>?) {
    if (names.isNullOrEmpty()) return
    Column(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(2.dp)) {
        Text(label, style = Type.headline)
        Text(names.joinToString(", "), maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
private fun PriceSlide(model: YearModel, prices: WrappedStats.Prices, year: Int, isExample: Boolean) {
    var isOpen by remember { mutableStateOf(false) }
    val open = { isOpen = true }
    // The other ones are for small phones, the last one for large text.
    FirstThatFits(
        { PriceContent(prices, 46, 24.dp, onOpen = open) },
        { PriceContent(prices, 32, 12.dp, onOpen = open) },
        { PriceContent(prices, 28, 10.dp, showsNote = false, onOpen = open) },
        { PriceContent(prices, 28, 10.dp, onOpen = open) },
    )
    if (isOpen) PricesSheet(model, year, isExample) { isOpen = false }
}

@Composable
private fun PriceContent(prices: WrappedStats.Prices, headlineSize: Int, spacing: Dp, showsNote: Boolean = true, onOpen: () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(spacing)) {
        Sign(Format.priceHeadline("Je vaste boodschappen", prices.change), headlineSize, width = SignWidth.CONDENSED)
        Column(verticalArrangement = Arrangement.spacedBy(spacing / 2)) {
            prices.up?.let { PriceTag("Grootste stijger", it, spacing * 0.7f) }
            prices.down?.let { PriceTag("Grootste daler", it, spacing * 0.7f) }
        }
        if (showsNote) Note("Gemeten met ${prices.products} producten die je vaker kocht, zonder bonuskorting.")
        LinkButton("Bekijk alle prijzen", style = Type.title3Bold, onClick = onOpen)
    }
}

@Composable
private fun PriceTag(label: String, change: WrappedStats.PriceChange, padding: Dp) {
    val description = "$label: ${change.name}, van ${Format.euro(change.from)} naar ${Format.euro(change.to)}"
    Colored(Aubergine) {
        Column(
            Modifier.fillMaxWidth().background(Vla).padding(padding).clearAndSetSemantics { contentDescription = description },
            Arrangement.spacedBy(4.dp),
        ) {
            Text(label, style = Type.subheadlineBold)
            Text(change.name, style = Type.title3, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(Format.euro(change.from), Modifier.alignByBaseline(), textDecoration = TextDecoration.LineThrough)
                Text(Format.euro(change.to), Modifier.alignByBaseline(), style = Type.black(34))
            }
        }
    }
}

@Composable
private fun HourChart(hours: List<Int>) {
    val most = max(hours.maxOrNull() ?: 0, 1)
    val description = "Aantal bezoeken per uur van de dag." +
        if (hours.any { it > 0 }) " Het vaakst om ${hours.indexOf(most)} uur: ${times(most)}." else ""
    // Opening hours, or wider for someone who shops outside of them.
    val first = min(7, hours.indexOfFirst { it > 0 }.takeIf { it >= 0 } ?: 7)
    val last = max(22, hours.indexOfLast { it > 0 })
    Row(
        Modifier.fillMaxWidth().height(230.dp).clearAndSetSemantics { contentDescription = description },
        Arrangement.spacedBy(4.dp),
        Alignment.Bottom,
    ) {
        for (hour in first..last) {
            val count = hours.getOrElse(hour) { 0 }
            Column(Modifier.weight(1f), Arrangement.spacedBy(6.dp), Alignment.CenterHorizontally) {
                Box(
                    Modifier
                        .fillMaxWidth()
                        .height(max(3f, 200f * count / most).dp)
                        .background(if (count == most) Vla else Kauwgom.copy(alpha = 0.45f)),
                )
                LimitedText {
                    Text(if ((hour - first) % 3 == 0) "$hour" else " ", style = Type.caption.tabular, softWrap = false, overflow = TextOverflow.Visible)
                }
            }
        }
    }
}

private val productColors = listOf(Mandarijn, Vla, Kauwgom, Melk, Melk.copy(alpha = 0.6f))

@Composable
private fun TopProducts(products: List<WrappedStats.Product>) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        products.forEachIndexed { index, product ->
            Row(
                Modifier.height(52.dp).semantics(mergeDescendants = true) {},
                Arrangement.spacedBy(10.dp),
                Alignment.CenterVertically,
            ) {
                Box(Modifier.weight(1f).fillMaxHeight(), contentAlignment = Alignment.CenterStart) {
                    Box(
                        Modifier
                            .fillMaxWidth((product.quantity / products[0].quantity).toFloat().coerceIn(0f, 1f))
                            .fillMaxHeight()
                            .background(productColors[index % productColors.size], RoundedCornerShape(3.dp)),
                    )
                    Text(product.name, Modifier.padding(horizontal = 12.dp), style = Type.headline, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
                Text("${Format.number(product.quantity.toInt())}×", Modifier.widthIn(min = 56.dp), style = Type.title3Black, textAlign = TextAlign.End, softWrap = false)
            }
        }
    }
}

private val categoryColors = listOf(
    Spinazie to Melk, Vla to Aubergine, Radijs to Melk, Melk to Aubergine, Kauwgom to Aubergine,
)

@Composable
private fun Shelf(categories: List<WrappedStats.Category>) {
    val total = categories.sumOf { it.share }
    Column {
        categories.forEachIndexed { index, category ->
            val (background, foreground) = categoryColors[index % categoryColors.size]
            Row(
                Modifier
                    .fillMaxWidth()
                    .height(max(44.0, 320 * category.share / total).dp)
                    .background(background)
                    .padding(horizontal = 14.dp)
                    .semantics(mergeDescendants = true) {},
                verticalAlignment = Alignment.CenterVertically,
            ) {
                LimitedText {
                    Text(category.name, Modifier.weight(1f), color = foreground, style = Type.headline, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Spacer(Modifier.padding(4.dp))
                    Text(Format.percent(category.share), color = foreground, style = Type.title2)
                }
            }
        }
    }
}
