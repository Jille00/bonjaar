package com.jillevdt.bonjaar

import android.icu.text.Collator
import android.icu.text.RuleBasedCollator
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Everything someone bought. It opens on a short summary, and every line leads to the full list. */
@Composable
fun InsightsSheet(model: YearModel, onDismiss: () -> Unit) =
    Sheet(Bosbes, Melk, onDismiss) { close -> InsightsPage(model, close) }

private enum class Detail { MONTHS, CATEGORIES, PRODUCTS, LABELS, PLACES, RECEIPTS }

/** The insights are null when the calculation failed. */
private class Purchases(val insights: Insights?, val receipts: List<SavedReceipt>)

@Composable
private fun InsightsPage(model: YearModel, onClose: () -> Unit) {
    var year by remember { mutableStateOf<Int?>(null) }
    var detail by remember { mutableStateOf<Detail?>(null) }
    var purchases by remember { mutableStateOf<Purchases?>(null) }
    LaunchedEffect(year) { purchases = Purchases(model.insights(year), model.receipts(year)) }
    BackHandler(detail != null) { detail = null }

    // Every screen starts at the top.
    SheetPage(spacing = 24, scrollKey = year to detail) {
        if (detail == null) {
            SheetHeader("Mijn data", onClose)
        } else {
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                Row(
                    Modifier
                        .clickable(role = Role.Button) { detail = null }
                        .heightIn(min = 44.dp)
                        .clearAndSetSemantics { contentDescription = "Terug naar Mijn data" },
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    SymbolIcon(Symbol.BACK, 24.dp)
                    Text("Mijn data", style = Type.headline)
                }
                LinkButton("Sluit", underline = false, onClick = onClose)
            }
        }
        if (model.years.size > 1) {
            Pills {
                Pill("Alle jaren", year == null) { year = null }
                for (item in model.years) Pill("${item.year}", year == item.year) { year = item.year }
            }
        }
        val insights = purchases?.insights
        if (insights == null || insights.visits == 0) {
            Note(
                if (purchases == null) "Je boodschappen worden geteld."
                else if (insights == null) CollectProblem.STATISTICS.message
                else "Er zijn geen bonnen in deze periode.",
            )
        } else {
            key(insights) {
                when (detail) {
                    null -> Summary(insights) { detail = it }
                    Detail.MONTHS -> Months(insights)
                    Detail.CATEGORIES -> Categories(insights)
                    Detail.PRODUCTS -> ProductsPart(insights.products)
                    Detail.LABELS -> Labels(insights)
                    Detail.PLACES -> Column(verticalArrangement = Arrangement.spacedBy(32.dp)) {
                        if (insights.stores.isNotEmpty()) Stores(insights.stores)
                        if (insights.brands.isNotEmpty()) Brands(insights.brands)
                    }
                    Detail.RECEIPTS -> ReceiptsPart(purchases?.receipts.orEmpty())
                }
            }
        }
    }
}

/** A handful of numbers. Each one opens the list behind it. */
@Composable
private fun Summary(insights: Insights, onOpen: (Detail) -> Unit) {
    val receipts = Format.receipts(insights.visits)
    Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Sign(Format.euro(insights.spent, cents = false), 84)
            Note("Uitgegeven op $receipts. Je kreeg ${Format.euro(insights.saved, cents = false)} korting.")
        }
        Column {
            if (insights.months.size > 1) {
                val top = insights.months.maxBy { it.spent }
                SummaryRow("Duurste maand", "${Format.month(top.month).capitalizedFirst()} · ${Format.euro(top.spent, cents = false)}") { onOpen(Detail.MONTHS) }
            }
            insights.categories.firstOrNull()?.let {
                SummaryRow("Grootste schap", "${it.name} · ${Format.percent(it.share)}") { onOpen(Detail.CATEGORIES) }
            }
            insights.products.firstOrNull()?.let {
                SummaryRow("Meest gekocht", "${it.name} · ${Format.number(it.quantity.toInt())}×") { onOpen(Detail.PRODUCTS) }
            }
            insights.organic?.let { organic ->
                val score = insights.nutriScore
                SummaryRow(
                    if (score == null) "Biologisch en tasjes" else "Biologisch en Nutri-Score",
                    if (score == null) "${Format.percent(organic.share)} biologisch"
                    else "${Format.percent(organic.share)} bio · ${Format.percent(score.good)} score A of B",
                ) { onOpen(Detail.LABELS) }
            }
            insights.stores.firstOrNull()?.let {
                SummaryRow("Winkels en merken", "${it.street}, ${it.city}") { onOpen(Detail.PLACES) }
            }
            SummaryRow("Al je bonnen", receipts) { onOpen(Detail.RECEIPTS) }
        }
        if (!insights.detailed) {
            Text("Haal nieuwe bonnen op om ook de Nutri-Score, merken en verpakkingen van je producten te zien.", style = Type.footnote)
        }
    }
}

@Composable
private fun SummaryRow(label: String, value: String, onClick: () -> Unit) {
    Box(Modifier.fillMaxWidth().height(1.dp).background(Melk.copy(alpha = 0.3f)))
    Row(
        Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).heightIn(min = 64.dp).padding(vertical = 14.dp),
        Arrangement.spacedBy(12.dp),
        Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
            Text(label, color = Melk.copy(alpha = 0.85f), style = Type.subheadline.copy(fontWeight = FontWeight.SemiBold))
            Text(value, style = Type.title3Black)
        }
        SymbolIcon(Symbol.NEXT, 24.dp)
    }
}

@Composable
private fun Months(insights: Insights) {
    if (insights.months.isEmpty()) return
    val top = insights.months.maxBy { it.spent }
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Sign("Per maand", 40, width = SignWidth.CONDENSED, maxLines = 1)
        MonthBars(insights.months)
        Text(
            "Gemiddeld ${Format.euro(insights.spent / insights.months.size, cents = false)} per maand. Je duurste maand was ${Format.month(top.month)}, met ${Format.euro(top.spent, cents = false)}.",
            style = Type.bodyMedium,
        )
    }
}

@Composable
private fun Categories(insights: Insights) {
    val most = insights.categories.maxOfOrNull { it.share } ?: 1.0
    val groceries = insights.uncategorized + insights.categories.sumOf { it.spent }
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Sign("Per schap", 40, width = SignWidth.CONDENSED, maxLines = 1)
        for (item in insights.categories) {
            Column(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(4.dp)) {
                AmountRow(item)
                Bar(item.share / most, Vla)
            }
        }
        if (insights.uncategorized > 0 && groceries > 0) {
            Text(
                "Van ${Format.euro(insights.uncategorized, cents = false)} (${Format.percent(insights.uncategorized / groceries)}) is het schap niet bekend. Alleen van je meest gekochte producten zoeken we het op.",
                style = Type.footnote,
            )
        }
    }
}

@Composable
private fun AmountRow(item: Insights.Category) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(item.name, Modifier.weight(1f).alignByBaseline(), style = Type.headline)
        Text("${Format.euro(item.spent, cents = false)} · ${Format.percent(item.share)}", Modifier.alignByBaseline(), style = Type.body.tabular)
    }
}

private const val SHORT_LIST = 5

@Composable
private fun Brands(brands: List<Insights.Category>) {
    var showsAll by remember { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Sign("Per merk", 40, width = SignWidth.CONDENSED, maxLines = 1)
        Paper {
            for (brand in if (showsAll) brands else brands.take(SHORT_LIST)) AmountRow(brand)
            if (!showsAll && brands.size > SHORT_LIST) LinkButton("Toon alle ${brands.size}") { showsAll = true }
        }
    }
}

@Composable
private fun Stores(stores: List<Insights.Store>) {
    var showsAll by remember { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Sign("Per winkel", 40, width = SignWidth.CONDENSED, maxLines = 1)
        Paper {
            for (store in if (showsAll) stores else stores.take(SHORT_LIST)) {
                Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(12.dp)) {
                    Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
                        Text(store.street, style = Type.headline)
                        Text("${store.city} · ${if (store.visits == 1) "1 bezoek" else "${Format.number(store.visits)} bezoeken"}", style = Type.footnote)
                    }
                    Text(Format.euro(store.spent, cents = false), style = Type.title3Black.tabular)
                }
            }
            if (!showsAll && stores.size > SHORT_LIST) LinkButton("Toon alle ${stores.size}") { showsAll = true }
        }
    }
}

@Composable
private fun Labels(insights: Insights) {
    val bags = insights.bags.count.toInt()
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Sign("Wat je koos", 40, width = SignWidth.CONDENSED, maxLines = 1)
        Paper(spacing = 22.dp) {
            Fact(
                Format.number(bags), if (bags == 1) "tasje gekocht" else "tasjes gekocht",
                if (bags == 0) "Je nam steeds je eigen tas mee." else "Samen ${Format.euro(insights.bags.spent)}.",
            )
            insights.organic?.let { organic ->
                val method = if (insights.detailed) "Geteld met het keurmerk in de webwinkel, of met ‘bio’ in de naam."
                else "Geteld op naam: alleen producten met ‘bio’ of ‘biologisch’ in de naam."
                Fact(
                    Format.percent(organic.share), "biologisch",
                    if (organic.products == 0) "Geen enkel product had ‘bio’ of ‘biologisch’ in de naam."
                    else "${Format.products(organic.products)}, samen ${Format.euro(organic.spent, cents = false)}. Dat is ${Format.percent(organic.spentShare)} van je geld. $method",
                )
            }
            insights.nutriScore?.let { NutriScoreFact(it) }
            if (insights.deposit > 0) {
                Fact(Format.euro(insights.deposit, cents = false), "statiegeld betaald", "Op flessen en blikjes.")
            }
        }
    }
}

@Composable
private fun Fact(number: String, title: String, detail: String) {
    Column(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(4.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(number, Modifier.alignByBaseline(), style = TextStyle(fontFamily = SignWidth.COMPRESSED.family, fontWeight = FontWeight.Black, fontSize = 44.sp))
            Text(title, Modifier.alignByBaseline(), style = Type.title3Bold)
        }
        Text(detail, style = Type.footnote)
    }
}

private val scoreColors = listOf("A" to Spinazie, "B" to Sla, "C" to Vla, "D" to Mandarijn, "E" to Radijs)

/** How much of what someone bought has each score. */
@Composable
private fun NutriScoreFact(score: Insights.NutriScore) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Fact(
            Format.percent(score.good), "Nutri-Score A of B",
            "Van alles wat je kocht met een score. Dat zijn ${Format.products(score.products)}.",
        )
        for ((letter, color) in scoreColors) {
            val share = score.shares[letter] ?: 0.0
            Row(
                Modifier.clearAndSetSemantics { contentDescription = "Score $letter: ${Format.percent(share)}" },
                Arrangement.spacedBy(8.dp),
                Alignment.CenterVertically,
            ) {
                Text(letter, Modifier.width(18.dp), style = Type.headline)
                Bar(share, color, Modifier.weight(1f))
                Text(Format.percent(share), Modifier.width(48.dp), style = Type.subheadline.tabular, textAlign = TextAlign.End)
            }
        }
    }
}

private enum class Order(val label: String) { OFTEN("Vaakst"), SPENT("Meeste geld"), NAME("A–Z") }

private fun order(products: List<Insights.Product>, order: Order): List<Insights.Product> = when (order) {
    Order.OFTEN -> products
    Order.SPENT -> products.sortedByDescending { it.spent }
    Order.NAME -> {
        val collator = Collator.getInstance(Format.dutch)
        // Puts 2 before 10.
        (collator as? RuleBasedCollator)?.numericCollation = true
        products.sortedWith { one, other -> collator.compare(one.name, other.name) }
    }
}

@Composable
private fun ShowMore(shown: Int, total: Int, onMore: () -> Unit) {
    if (shown < total) LinkButton("Toon meer (${Format.number(total - shown)})", onClick = onMore)
}

@Composable
private fun ProductsPart(products: List<Insights.Product>) {
    val step = 40
    var query by remember { mutableStateOf("") }
    var order by remember { mutableStateOf(Order.OFTEN) }
    var open by remember(query, order) { mutableStateOf<Insights.Product?>(null) }
    var shown by remember(query, order) { mutableIntStateOf(step) }
    val rows = remember(products, query, order) {
        val matches = search(query)
        order(if (query.isBlank()) products else products.filter { matches("${it.name} ${it.brand.orEmpty()}") }, order)
    }
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Sign("Alles wat je kocht", 40, width = SignWidth.CONDENSED, maxLines = 2)
        EntryField("Zoek een product", query) { query = it }
        Pills { for (item in Order.entries) Pill(item.label, order == item) { order = item } }
        Paper(spacing = 6.dp) {
            Text(if (rows.isEmpty()) "Geen product gevonden met ‘$query’." else Format.products(rows.size), style = Type.footnoteBold)
            for (product in rows.take(shown)) {
                val isOpen = open === product
                Row(
                    Modifier
                        .fillMaxWidth()
                        .clickable(onClickLabel = if (isOpen) "Verberg de details" else "Toon de details") { open = if (isOpen) null else product }
                        .heightIn(min = 44.dp),
                    Arrangement.spacedBy(12.dp),
                    Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
                        Text(product.name, style = Type.headline)
                        product.size?.let { Text(it, style = Type.footnote) }
                    }
                    Text("${Format.number(product.quantity.toInt())}×", style = Type.title3Black.tabular)
                    Text(Format.euro(product.spent), Modifier.widthIn(min = 72.dp), style = Type.body.tabular, textAlign = TextAlign.End)
                }
                if (isOpen) ProductDetails(product)
            }
            ShowMore(shown, rows.size) { shown += step }
        }
    }
}

@Composable
private fun ProductDetails(product: Insights.Product) {
    val facts = listOfNotNull(
        "Op ${Format.receipts(product.receipts)}",
        "${Format.fullDay(product.first)} tot ${Format.fullDay(product.last)}",
        product.category?.let { "Schap: $it" },
        product.brand?.let { "Merk: $it" },
        if (product.organic) "Biologisch" else null,
        product.nutriScore?.let { "Nutri-Score $it" },
    )
    Column(Modifier.padding(bottom = 12.dp), Arrangement.spacedBy(8.dp)) {
        if (product.history.points.isNotEmpty()) {
            Text("Prijs per ${product.history.unit}", style = Type.footnoteBold)
            HistoryView(product.history.points)
            if (product.history.approximate && product.size != null) {
                Text(
                    "Elk pak wordt gewogen. De prijs per kilo is omgerekend met ${product.size} en schommelt dus met je pak.",
                    style = Type.footnote,
                )
            }
        }
        Text(facts.joinToString(" · "), style = Type.footnote)
    }
}

@Composable
private fun ReceiptsPart(receipts: List<SavedReceipt>) {
    val step = 30
    var open by remember { mutableStateOf<String?>(null) }
    var shown by remember { mutableIntStateOf(step) }
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Sign("Al je bonnen", 40, width = SignWidth.CONDENSED, maxLines = 1)
        Paper(spacing = 6.dp) {
            Text(if (receipts.size == 1) "1 bon" else "${Format.receipts(receipts.size)}, nieuwste eerst", style = Type.footnoteBold)
            for (receipt in receipts.take(shown)) {
                val isOpen = open == receipt.id
                Row(
                    Modifier
                        .fillMaxWidth()
                        .clickable(onClickLabel = if (isOpen) "Verberg de producten" else "Toon de producten") { open = if (isOpen) null else receipt.id }
                        .heightIn(min = 44.dp),
                    Arrangement.spacedBy(12.dp),
                    Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
                        Text(Format.fullDay(receipt.date), style = Type.headline)
                        receipt.store?.let {
                            Text("${it.street.capitalizedWords()}, ${it.city.capitalizedWords()}", style = Type.footnote)
                        }
                    }
                    Text(Format.euro(receipt.total), style = Type.title3Black.tabular)
                }
                if (isOpen) ReceiptLines(receipt)
            }
            ShowMore(shown, receipts.size) { shown += step }
        }
    }
}

@Composable
private fun ReceiptLines(receipt: SavedReceipt) {
    val style = Type.subheadline.tabular
    Column(Modifier.padding(bottom = 14.dp), Arrangement.spacedBy(6.dp)) {
        if (receipt.products.isEmpty()) Text("De producten van deze bon konden niet worden geladen.", style = style)
        for (product in receipt.products) {
            Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(8.dp)) {
                Text(amount(product.quantity), Modifier.widthIn(min = 44.dp), style = style)
                Text(product.name, Modifier.weight(1f), style = style)
                Text(Format.euro(product.amount), style = style)
            }
        }
        if (receipt.discount > 0) {
            Row(Modifier.padding(top = 4.dp).semantics(mergeDescendants = true) {}) {
                Text("Korting", Modifier.weight(1f), style = Type.subheadlineBold.tabular)
                Text("−${Format.euro(receipt.discount)}", style = Type.subheadlineBold.tabular)
            }
        }
    }
}

/** Loose products have a weight in kilos. */
private fun amount(quantity: Double): String =
    if (quantity % 1 == 0.0) "${quantity.toInt()}×" else "${Format.decimal(quantity, 3)} kg"
