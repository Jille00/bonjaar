package com.jillevdt.bonjaar

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp

@Composable
fun StartView(model: YearModel) {
    BoxWithConstraints(Modifier.fillMaxSize().background(Vla).safeDrawingPadding()) {
        // Large text doesn't fit on one screen.
        Column(
            Modifier.verticalScroll(rememberScrollState()).heightIn(min = maxHeight).padding(24.dp),
            verticalArrangement = Arrangement.SpaceBetween,
        ) {
            Sign("Bonjaar", 24, width = SignWidth.EXPANDED)
            Column(Modifier.padding(vertical = 18.dp), verticalArrangement = Arrangement.spacedBy(18.dp)) {
                Sign("Een jaar boodschappen op de band", 80)
                model.problem?.let { MessageBlock(it.message, Melk) }
                Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Step(1, "Log in bij Albert Heijn", "Dat doe je in deze app, op de site van Albert Heijn zelf. Je wachtwoord bewaren we niet.")
                    Step(2, "Bonjaar leest je kassabonnen", "Datums, winkels, bedragen, kortingen en producten. Dat duurt ongeveer een minuut.")
                    Step(3, "Bekijk je jaar", "Als verhaal, met je prijzen en alles wat je kocht. Je bonnen blijven op deze telefoon.")
                }
            }
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                MainButton("Akkoord, haal mijn bonnen op", onClick = model::openShop)
                LinkButton("Bekijk het voorbeeld", Modifier.padding(top = 10.dp), onClick = model::openExample)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Niet verbonden aan Albert Heijn.", Modifier.weight(1f, fill = false), style = Type.footnote)
                    PrivacyLink(Type.footnote)
                }
            }
        }
    }
}

/** One step of the explanation for people who open the app for the first time. */
@Composable
private fun Step(number: Int, title: String, detail: String) {
    Row(
        Modifier.clearAndSetSemantics { contentDescription = "Stap $number: $title. $detail" },
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Box(Modifier.size(36.dp).background(Aubergine, CircleShape), contentAlignment = Alignment.Center) {
            Text("$number", color = Vla, style = Type.title3Black, softWrap = false)
        }
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, style = Type.headline)
            Text(detail, style = Type.subheadlineMedium)
        }
    }
}

private enum class Extra { PRICES, INSIGHTS, LEADERBOARD }

private val shelfColors = listOf(
    Radijs to Melk, Sla to Aubergine, Mandarijn to Aubergine, Spinazie to Melk, Kauwgom to Aubergine, Bosbes to Melk,
)

/** Every year is one shelf. Tapping it opens that year's story. */
@Composable
fun YearsView(model: YearModel) {
    var isClearing by remember { mutableStateOf(false) }
    var extra by remember { mutableStateOf<Extra?>(null) }

    Box(Modifier.fillMaxSize().background(Vla)) {
        Column(Modifier.statusBarsPadding().verticalScroll(rememberScrollState()).navigationBarsPadding()) {
            Row(Modifier.padding(horizontal = 24.dp), verticalAlignment = Alignment.CenterVertically) {
                Sign("Bonjaar", 24, width = SignWidth.EXPANDED)
                Spacer(Modifier.weight(1f))
                MoreMenu(model) { isClearing = true }
            }
            Column(
                Modifier.padding(horizontal = 24.dp, vertical = 20.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Sign("Kies een jaar", 64)
                Text("Tik op een jaar voor je jaaroverzicht. Daaronder vind je de rest.", style = Type.bodyMedium)
                model.problem?.let { MessageBlock(it.message, Melk) }
                if (!model.isComplete) {
                    Text("Nog niet al je bonnen zijn opgehaald. Wat er is, kun je al bekijken.", style = Type.bodyMedium)
                } else if (model.missing > 0) {
                    Text(
                        "${Format.receipts(model.missing)} ${if (model.missing == 1) "kon" else "konden"} niet worden geladen. Haal nieuwe bonnen op om het opnieuw te proberen.",
                        style = Type.bodyMedium,
                    )
                }
            }
            model.years.forEachIndexed { index, year ->
                val (background, foreground) = shelfColors[index % shelfColors.size]
                Colored(foreground) { YearRow(year, background) { model.open(year) } }
            }
            Colored(Melk) {
                ExtraRow("Prijzen", "Wat werd duurder en wat goedkoper", Symbol.CHART, Aubergine) { extra = Extra.PRICES }
                ExtraRow("Mijn data", "Alles wat je kocht, per product en per bon", Symbol.LIST, Bosbes) { extra = Extra.INSIGHTS }
            }
            ExtraRow("Ranglijst", "Vergelijk je scores met anderen", Symbol.RANKING, Melk) { extra = Extra.LEADERBOARD }
            Column(Modifier.fillMaxWidth().padding(24.dp), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
                MainButton(if (model.isComplete) "Haal nieuwe bonnen op" else "Haal de rest op", onClick = model::openShop)
                Text(status(model), style = Type.footnote, textAlign = TextAlign.Center)
            }
        }
    }

    val close = { extra = null }
    when (extra) {
        Extra.PRICES -> PricesSheet(model, null, isExample = false, close)
        Extra.INSIGHTS -> InsightsSheet(model, close)
        Extra.LEADERBOARD -> {
            // With the newest year at hand, so that people can also join from here.
            val year = model.years.firstOrNull()?.year
            val latest by produceState<WrappedStats?>(null, year) { value = year?.let { model.stats(it) } }
            LeaderboardSheet(model, year, latest, onDismiss = close)
        }
        null -> {}
    }
    if (isClearing) {
        Confirm(
            "Alle bonnen wissen?",
            "Ze verdwijnen van deze telefoon. Sta je op de ranglijst of in een groep, dan blijf je daar staan tot je jezelf eraf haalt. Bij Albert Heijn verandert er niets, dus je kunt ze later opnieuw ophalen.",
            "Wis alle bonnen", "Bewaar ze", { isClearing = false }, model::clear,
        )
    }
}

private fun status(model: YearModel): String = buildList {
    val added = model.added
    if (model.problem == null && added != null) {
        add(if (added == 0) "Er waren geen nieuwe bonnen." else "${Format.receipts(added)} toegevoegd.")
    }
    model.updatedAt?.let { add("Bijgewerkt op ${Format.day(it)}.") }
    add("Je logt hiervoor opnieuw in.")
}.joinToString(" ")

@Composable
private fun MoreMenu(model: YearModel, onClear: () -> Unit) {
    var isOpen by remember { mutableStateOf(false) }
    val browser = LocalUriHandler.current
    Box {
        Box(
            Modifier.size(48.dp).clickable(role = Role.Button) { isOpen = true },
            contentAlignment = Alignment.CenterEnd,
        ) { SymbolIcon(Symbol.MORE, 28.dp, description = "Meer") }
        DropdownMenu(isOpen, { isOpen = false }, containerColor = Melk) {
            @Composable
            fun item(title: String, color: Color, action: () -> Unit) = DropdownMenuItem(
                { Text(title, color = color, style = Type.body) },
                { isOpen = false; action() },
            )
            item("Bekijk het voorbeeld", Aubergine, model::openExample)
            item("Privacy en contact", Aubergine) { browser.openUri("${Site.ADDRESS}/privacy") }
            item("Wis alle bonnen", Radijs, onClear)
        }
    }
}

@Composable
private fun ExtraRow(title: String, detail: String, symbol: Symbol, background: Color, onClick: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .background(background)
            .clickable(role = Role.Button, onClick = onClick)
            .heightIn(min = 80.dp)
            .padding(horizontal = 24.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Sign(title, 40, width = SignWidth.CONDENSED, maxLines = 1)
            Text(detail, style = Type.subheadlineMedium)
        }
        SymbolIcon(symbol, 28.dp)
    }
}

@Composable
private fun YearRow(year: YearSummary, background: Color, onClick: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .background(background)
            .clickable(role = Role.Button, onClick = onClick)
            .heightIn(min = 104.dp)
            .padding(horizontal = 24.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Sign("${year.year}", 68, width = SignWidth.CONDENSED, maxLines = 1)
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp), Alignment.End) {
            Text(Format.euro(year.spent, cents = false), style = Type.title3Black)
            Text(
                Format.receipts(year.visits) + year.since?.let { " sinds ${Format.day(it)}" }.orEmpty(),
                style = Type.subheadlineMedium,
                textAlign = TextAlign.End,
            )
        }
    }
}
