package com.jillevdt.bonjaar

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import java.text.Normalizer
import java.time.Instant
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** The app's version of the website's page about prices, with all saved years. */
@Composable
fun PricesSheet(model: YearModel, year: Int?, isExample: Boolean, onDismiss: () -> Unit) =
    Sheet(Radijs, Melk, onDismiss) { close -> PricesPage(model, if (isExample) null else year, isExample, close) }

/** What someone's own prices say, once they are calculated. */
private class OwnPrices(val report: PriceReport?, val products: List<ProductHistory>)

@Composable
private fun PricesPage(model: YearModel, startYear: Int?, isExample: Boolean, onClose: () -> Unit) {
    var showsEveryone by remember { mutableStateOf(false) }
    var year by remember { mutableStateOf(startYear) }
    var mine by remember { mutableStateOf<OwnPrices?>(null) }
    var shared by remember { mutableStateOf<SharedPrices?>(null) }
    var problem by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(showsEveryone, year) {
        if (!showsEveryone) {
            // Takes a moment with many receipts, and the old prices belong to another period.
            mine = null
            val report = if (isExample) model.examplePrices() else model.prices(year)
            mine = OwnPrices(report, if (isExample) model.exampleProducts() else model.products(year))
            return@LaunchedEffect
        }
        problem = null
        shared = null
        try {
            shared = PricePool.load(year)
        } catch (error: Problem) {
            problem = error.message
        }
    }

    fun pick(everyone: Boolean) {
        if (everyone == showsEveryone) return
        showsEveryone = everyone
        year = null
    }

    SheetPage(spacing = 24, scrollKey = showsEveryone) {
        SheetHeader("Prijzen", onClose)
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Pills {
                Pill(if (isExample) "Voorbeeld" else "Die van jou", !showsEveryone, Aubergine) { pick(false) }
                Pill("Iedereen", showsEveryone, Aubergine) { pick(true) }
            }
            val latest = Instant.now().atZone(Format.zone).year
            val years = if (showsEveryone) listOf(latest, latest - 1, latest - 2) else model.years.map { it.year }
            if (showsEveryone || (!isExample && years.size > 1)) {
                Pills {
                    Pill("Alle jaren", year == null, Aubergine) { year = null }
                    for (item in years) Pill("$item", year == item, Aubergine) { year = item }
                }
            }
        }
        if (showsEveryone) EveryonesPrices(model, shared, problem, year) else MyPrices(model, mine, isExample, year)
    }
}

@Composable
private fun MyPrices(model: YearModel, mine: OwnPrices?, isExample: Boolean, year: Int?) {
    if (isExample) Note("Dit is een voorbeeld met verzonnen boodschappen.")
    if (mine == null) {
        Note("Je prijzen worden vergeleken.")
    } else if (mine.report != null) {
        key(year) { PriceReportView(model, mine.report, "Je vaste boodschappen", "Jouw mandje", mine.products, isOwn = true) }
    } else {
        Note("Je kocht in deze periode te weinig producten vaker om prijzen te vergelijken. We hebben er minstens vijf nodig, met drie maanden ertussen.")
    }
    if (!isExample) ShareBlock(model)
}

@Composable
private fun EveryonesPrices(model: YearModel, shared: SharedPrices?, problem: String?, year: Int?) {
    if (problem != null) return Text(problem, style = Type.headline)
    if (shared == null) return Note("De prijzen worden geladen.")
    val people = if (shared.people == 1) "1 iemand" else "${Format.number(shared.people)} mensen"
    val report = shared.report
    if (report != null) {
        val products = remember(report) { report.items.map { ProductHistory(it.name, it.points) } }
        key(year) { PriceReportView(model, report, "Boodschappen", "Ons mandje", products, isOwn = false) }
        Text(
            "Gemeten door $people die hun prijzen deelden. Een prijs telt mee als minstens drie mensen hem zagen. Wij kunnen de prijzen niet controleren, en dit is niet de officiële inflatie.",
            style = Type.footnote,
        )
    } else {
        Sign("Nog te weinig prijzen", 56, width = SignWidth.CONDENSED)
        val count = if (shared.people == 0) "Nog niemand deelde prijzen."
        else "Tot nu toe deelde${if (shared.people == 1) "" else "n"} $people hun prijzen."
        Note("Een prijs telt pas mee als minstens drie mensen hem zagen. $count")
        Note("Deel die van jou. Hoe meer mensen meedoen, hoe beter het beeld.")
    }
}

/** Nothing is sent before people press the button. */
@Composable
private fun ShareBlock(model: YearModel) {
    val scope = rememberCoroutineScope()
    var points by remember { mutableStateOf<List<PricePoint>?>(null) }
    var isBusy by remember { mutableStateOf(false) }
    var problem by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) { points = PricePool.notYetShared(model.pricesToShare()) }

    fun share(all: List<PricePoint>) {
        isBusy = true
        problem = null
        scope.launch {
            try {
                PricePool.share(all)
            } catch (stopped: CancellationException) {
                throw stopped
            } catch (error: Exception) {
                problem = error.message
            } finally {
                // Also after a problem, because earlier years may have arrived.
                points = PricePool.notYetShared(all)
                isBusy = false
            }
        }
    }

    val available = screenWidth - 88.dp
    Colored(Aubergine) {
        Column(Modifier.fillMaxWidth().background(Vla).padding(20.dp), Arrangement.spacedBy(14.dp)) {
            val ready = points
            if (!model.isComplete) {
                Sign("Meet de inflatie mee", 40, width = SignWidth.CONDENSED, available = available)
                Note("Haal eerst al je bonnen op. Daarna kun je je prijzen delen.")
            } else if (ready != null) {
                Sign(if (ready.isEmpty()) "Je prijzen tellen mee" else "Meet de inflatie mee", 40, width = SignWidth.CONDENSED, available = available)
                if (ready.isEmpty()) {
                    Note("Alles tot en met vorige maand is gedeeld. Het kan een dag duren voor je het bij Iedereen terugziet.")
                } else {
                    Note("Deel wat je producten per maand kostten. We krijgen alleen de productnaam, de categorie, de maand en de prijs. Niet je naam, en ook niet wanneer, waar of hoeveel je kocht.")
                    Note("Elke prijs tellen we los op. We weten dus niet welke van jou zijn en kunnen ze er later niet meer uithalen. De lopende maand sturen we niet mee.")
                    MainButton(if (ready.size == 1) "Deel 1 prijs" else "Deel ${Format.number(ready.size)} prijzen", enabled = !isBusy) { share(ready) }
                }
                problem?.let { Text(it, style = Type.headline) }
            }
            PrivacyLink()
        }
    }
}

private fun explanation(report: PriceReport): String {
    val first = Format.month(report.months.firstOrNull()?.month.orEmpty())
    val last = Format.month(report.months.lastOrNull()?.month.orEmpty())
    val extra = report.extra ?: 0.0
    return "Van $first tot en met $last, gemeten met ${Format.products(report.items.size)}." +
        (if (abs(extra) >= 0.01) " Alle prijswijzigingen samen ${if (extra > 0) "kostten" else "scheelden"} je ${Format.euro(abs(extra))}." else "") +
        " Bonuskorting telt niet mee."
}

/** The subject starts the headline, such as "Je vaste boodschappen". The label names the line in the chart. */
@Composable
private fun PriceReportView(
    model: YearModel, report: PriceReport, subject: String, label: String, products: List<ProductHistory>, isOwn: Boolean,
) {
    val official by produceState<OfficialPrices?>(null, report) { value = model.align(report.months, PricePool.loadOfficial()) }
    Column(verticalArrangement = Arrangement.spacedBy(36.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Sign(Format.priceHeadline(subject, report.change), 56, width = SignWidth.CONDENSED)
            Note(explanation(report))
        }
        if (report.months.size > 1) {
            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                PriceChart(report.months, official?.months.orEmpty(), label)
                official?.let { OfficialNote(it, label) }
            }
        }
        if (isOwn) Box { PriceShare(report, official) }
        if (report.categories.size > 1) CategoryBars(report.categories)
        if (products.isNotEmpty()) ProductSearch(products)
        PriceItems(report.items)
    }
}

@Composable
private fun OfficialNote(official: OfficialPrices, label: String) {
    val browser = LocalUriHandler.current
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(
            "Tot en met ${Format.month(official.until)} werd ${label.lowercase()} ${Format.movement(official.ownChange)}. Eten en drinken werd volgens het CBS ${Format.movement(official.change)}.",
            style = Type.bodyMedium,
        )
        LinkButton("Bron: CBS, voeding en alcoholvrije dranken", style = Type.footnote) {
            browser.openUri("https://www.cbs.nl/nl-nl/cijfers/detail/86141NED")
        }
    }
}

/** The image to share, with a button. Drawn again when the official figures arrive. */
@Composable
private fun PriceShare(report: PriceReport, official: OfficialPrices?) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val movement = Format.movement(report.change)
    val picture = rememberPicture(report to official) { PriceShareCard(report, official) } ?: return
    Row(horizontalArrangement = Arrangement.spacedBy(18.dp), verticalAlignment = Alignment.CenterVertically) {
        Image(
            picture,
            "Deelbare afbeelding: mijn boodschappen werden $movement",
            Modifier.width(130.dp).clip(RoundedCornerShape(6.dp)).border(2.dp, Aubergine, RoundedCornerShape(6.dp)),
            contentScale = ContentScale.FillWidth,
        )
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Sign("Laat je inflatie zien", 34, width = SignWidth.CONDENSED, available = screenWidth - 196.dp)
            Text("Je bedragen en winkels staan er niet op. Je grootste stijger en daler wel.", style = Type.subheadline)
            Box(
                Modifier
                    .clip(CircleShape)
                    .background(Aubergine)
                    .clickable(role = Role.Button) { scope.launch { shareImage(context, picture, "Mijn boodschappen werden $movement") } }
                    .heightIn(min = 44.dp)
                    .padding(horizontal = 18.dp),
                contentAlignment = Alignment.Center,
            ) { Text("Deel afbeelding", style = Type.headline) }
        }
    }
}

private val accents = Regex("\\p{M}+")
private fun plain(text: String) = Normalizer.normalize(text, Normalizer.Form.NFD).replace(accents, "").lowercase()

/** Tells which texts have every word of a search, whatever the capitals and accents. */
fun search(query: String): (String) -> Boolean {
    val words = plain(query).split(" ").filter { it.isNotEmpty() }
    return { text -> plain(text).let { found -> words.all { it in found } } }
}

/** Finds one product and shows every price it had. */
@Composable
private fun ProductSearch(products: List<ProductHistory>) {
    val limit = 8
    var query by remember { mutableStateOf("") }
    var open by remember { mutableStateOf<ProductHistory?>(null) }
    val found = remember(products, query) {
        if (query.isBlank()) emptyList() else search(query).let { matches -> products.filter { matches(it.name) } }
    }
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Sign("Zoek een product", 40, width = SignWidth.CONDENSED, maxLines = 1)
        Text("Bekijk elke prijs die een product had, zoals ${products[0].name}.", style = Type.bodyMedium)
        EntryField("Naam van een product", query) {
            query = it
            open = null
        }
        if (query.isNotBlank()) {
            Paper(spacing = 6.dp, padding = PaddingValues(start = 18.dp, top = 14.dp, end = 18.dp, bottom = 32.dp)) {
                if (found.isEmpty()) Text("Geen product gevonden met ‘$query’.")
                for (product in found.take(limit)) {
                    Row(
                        Modifier.fillMaxWidth().clickable(role = Role.Button) { open = if (open === product) null else product }.heightIn(min = 44.dp),
                        Arrangement.spacedBy(12.dp),
                        Alignment.CenterVertically,
                    ) {
                        Text(product.name, Modifier.weight(1f), style = Type.headline, textDecoration = TextDecoration.Underline)
                        Text(Format.euro((product.points.lastOrNull()?.cents ?: 0) / 100.0), style = Type.title3Black)
                    }
                    if (open === product) HistoryView(product.points)
                }
                if (found.size > limit) Text("En nog ${found.size - limit}. Typ meer om preciezer te zoeken.", style = Type.footnote)
            }
        }
    }
}

@Composable
fun HistoryView(points: List<ProductHistory.Point>) {
    if (points.isEmpty()) return
    val changes = points.filterIndexed { index, point -> index == 0 || point.cents != points[index - 1].cents }
    val last = Format.month(points.last().month)
    Column(Modifier.padding(bottom = 12.dp), Arrangement.spacedBy(8.dp)) {
        if (points.size == 1) {
            Text("Eén maand gekocht, in $last. Er is dus nog niets te vergelijken.")
            return@Column
        }
        if (changes.size > 1) StepLine(points)
        changes.forEachIndexed { index, point ->
            Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}) {
                Text(Format.month(point.month, short = true), Modifier.weight(1f), style = Type.body.tabular)
                if (index > 0) Text(Format.signedPercent(point.cents.toDouble() / changes[index - 1].cents - 1), style = Type.body.tabular)
                Text(
                    Format.euro(point.cents / 100.0), Modifier.padding(start = 8.dp).widthIn(min = 64.dp),
                    style = Type.body.tabular, fontWeight = FontWeight.Bold, textAlign = TextAlign.End,
                )
            }
        }
        Text("${if (changes.size == 1) "De prijs veranderde niet. " else ""}Laatst gezien in $last.", style = Type.footnote)
    }
}

@Composable
private fun PriceChart(months: List<PriceReport.Month>, official: List<PriceReport.Month>, label: String) {
    var touched by remember(months) { mutableStateOf<PriceReport.Month?>(null) }
    val shown = touched ?: months.last()
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("Wat een mandje van € 100 kost", style = Type.headline)
            Text(Format.month(shown.month))
            Legend(label, shown.index, null, isDotted = false)
            if (official.isNotEmpty()) {
                // CBS publishes a month only after it ends, so the newest months fall back to the last known figure.
                val known = official.lastOrNull { it.month <= shown.month }
                Legend("CBS", known?.index, known?.month.takeIf { it != shown.month }, isDotted = true)
            }
        }
        BasketLines(months, official, shown, touched != null) { touched = it }
    }
}

/** The month is only named when it differs from the one above the legend. */
@Composable
private fun Legend(name: String, index: Double?, month: String?, isDotted: Boolean) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Canvas(Modifier.size(26.dp, 4.dp)) {
            val line = Path().apply {
                moveTo(2.dp.toPx(), 2.dp.toPx())
                lineTo(24.dp.toPx(), 2.dp.toPx())
            }
            drawPath(line, if (isDotted) Melk else Vla, style = basketStroke(3.dp.toPx(), 6.dp.toPx(), isDotted))
        }
        Text(
            buildAnnotatedString {
                append("$name ")
                withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(index?.let { Format.euro(it * 100) } ?: "nog niet bekend") }
                if (month != null) append(" (${Format.month(month)})")
            },
            style = Type.body.tabular,
        )
    }
}

@Composable
private fun CategoryBars(categories: List<PriceReport.Category>) {
    // The zero line moves along, so that a list with only rises uses the full width.
    val low = min(0.0, categories.minOf { it.change })
    val high = max(0.0, categories.maxOf { it.change })
    val range = if (high > low) high - low else 1.0
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Sign("Per schap", 40, width = SignWidth.CONDENSED, maxLines = 1)
        for (item in categories) {
            Column(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(4.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(
                        buildAnnotatedString {
                            withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(item.name) }
                            append(" (${Format.products(item.products)})")
                        },
                        Modifier.weight(1f).alignByBaseline(),
                    )
                    Text(Format.signedPercent(item.change), Modifier.alignByBaseline(), style = Type.title3Bold.tabular)
                }
                BoxWithConstraints(Modifier.fillMaxWidth().height(14.dp)) {
                    Box(
                        Modifier
                            .offset(x = maxWidth * ((min(item.change, 0.0) - low) / range).toFloat())
                            .size(maxWidth * (abs(item.change) / range).toFloat(), 14.dp)
                            .background(if (item.change > 0) Vla else Sla),
                    )
                    Box(Modifier.offset(x = maxWidth * (-low / range).toFloat()).size(1.dp, 14.dp).background(Melk))
                }
            }
        }
    }
}

@Composable
private fun PriceItems(items: List<PriceReport.Item>) {
    val limit = 12
    var showsUp by remember { mutableStateOf(true) }
    var showsAll by remember { mutableStateOf(false) }
    val up = items.filter { it.to > it.from }
    val down = items.filter { it.to < it.from }.reversed()
    val same = items.size - up.size - down.size
    val list = if (showsUp) up else down
    fun pick(new: Boolean) {
        showsUp = new
        showsAll = false
    }
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Sign("Per product", 40, width = SignWidth.CONDENSED, maxLines = 1)
        Pills {
            Pill("Duurder (${up.size})", showsUp, Aubergine) { pick(true) }
            Pill("Goedkoper (${down.size})", !showsUp, Aubergine) { pick(false) }
        }
        Paper(spacing = 18.dp) {
            if (list.isEmpty()) Text("Geen enkel product werd ${if (showsUp) "duurder" else "goedkoper"}.")
            for (item in if (showsAll) list else list.take(limit)) PriceItem(item)
            if (!showsAll && list.size > limit) LinkButton("Toon alle ${list.size}") { showsAll = true }
        }
        if (same > 0) Note("${Format.products(same)} ${if (same == 1) "bleef" else "bleven"} even duur.")
    }
}

@Composable
private fun PriceItem(item: PriceReport.Item) {
    val description = "${item.name}, van ${Format.euro(item.from)} naar ${Format.euro(item.to)}"
    Row(
        Modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = description },
        Arrangement.spacedBy(12.dp),
        Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
            Text(item.name, style = Type.headline)
            Text("${Format.month(item.since, short = true)} tot ${Format.month(item.until, short = true)}", style = Type.footnote)
        }
        Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(Format.euro(item.from), Modifier.alignByBaseline(), style = Type.footnote.tabular, textDecoration = TextDecoration.LineThrough)
                Text(Format.euro(item.to), Modifier.alignByBaseline(), style = Type.title3Black.tabular)
            }
            Text(Format.signedPercent(item.to / item.from - 1), style = Type.footnoteBold.tabular)
        }
    }
}
