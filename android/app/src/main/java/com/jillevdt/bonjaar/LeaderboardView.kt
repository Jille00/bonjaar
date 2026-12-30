package com.jillevdt.bonjaar

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import java.time.Instant
import java.time.temporal.ChronoUnit
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** The story slide. Taking part happens in a sheet, so the keyboard doesn't squeeze the story. */
@Composable
fun ColumnScope.LeaderboardSlide(model: YearModel, stats: WrappedStats, isExample: Boolean) {
    var isOpen by remember { mutableStateOf(false) }
    var mine by remember { mutableStateOf<Map<String, Int>?>(null) }
    LaunchedEffect(stats) {
        if (!isExample && LeaderboardClient.id != null) {
            try {
                mine = LeaderboardClient.load(stats.year).mine
            } catch (_: Problem) {
                // The slide is complete without the places.
            }
        }
    }

    Sign(if (mine == null) "Hoe sta jij ervoor?" else "Je staat op de ranglijst", 60, maxLines = 2)
    if (isExample) {
        Note("Dit zijn de scores van het voorbeeld. Met je eigen bonnen kun je meedoen.")
    } else if (mine == null) {
        Note("Dit zijn jouw scores. Je staat nog niet op de ranglijst: kies een naam om mee te doen, tegen iedereen of met vrienden.")
    }
    ScoreGrid(stats, mine)
    MainButton(if (isExample) "Bekijk de ranglijst" else if (mine != null) "Bekijk je plek" else "Kies een naam en doe mee") { isOpen = true }
    if (isOpen) {
        LeaderboardSheet(model, stats.year, if (isExample) null else stats, isExample, { mine = it }) { isOpen = false }
    }
}

@Composable
private fun ScoreGrid(stats: WrappedStats, mine: Map<String, Int>?) {
    Column(verticalArrangement = Arrangement.spacedBy(18.dp)) {
        for (pair in Board.entries.chunked(2)) {
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                for (board in pair) {
                    val score = board.format(board.score(stats))
                    val rank = mine?.get(board.id)
                    Column(Modifier.weight(1f).semantics(mergeDescendants = true) {}, Arrangement.spacedBy(2.dp)) {
                        Text(board.label, style = Type.headline)
                        if (rank != null) {
                            Text("${rank}e", style = Type.black(40))
                            Text(score)
                        } else if (board == Board.GOOD_SCORE_SHARE && stats.choices.goodScoreShare == null) {
                            Text("Nog niet bekend", style = Type.title3Black)
                        } else {
                            Text(score, style = Type.title2)
                        }
                    }
                }
                if (pair.size == 1) Box(Modifier.weight(1f))
            }
        }
    }
}

/** The title of a sheet, with the button that closes it. */
@Composable
fun SheetHeader(title: String, onClose: () -> Unit) {
    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
        Sign(title, 64, width = SignWidth.CONDENSED, maxLines = 1, available = 260.dp)
        LinkButton("Sluit", underline = false, onClick = onClose)
    }
}

/** Everything in a sheet scrolls, above the keyboard. */
@Composable
fun SheetPage(spacing: Int, scrollKey: Any? = null, content: @Composable ColumnScope.() -> Unit) {
    // Another page starts at the top.
    val scroll = remember(scrollKey) { ScrollState(0) }
    Column(
        Modifier.fillMaxSize().imePadding().verticalScroll(scroll).navigationBarsPadding().padding(24.dp),
        Arrangement.spacedBy(spacing.dp),
        content = content,
    )
}

private sealed interface Source {
    data object Everyone : Source
    data class Group(val code: String) : Source
    data object New : Source
}

/** The stats are set when people come from their own story, so that they can join the public list. */
@Composable
fun LeaderboardSheet(
    model: YearModel, year: Int?, stats: WrappedStats?, isExample: Boolean = false,
    onChange: (Map<String, Int>?) -> Unit = {}, onDismiss: () -> Unit,
) = Sheet(Bosbes, Melk, onDismiss) { close -> LeaderboardPage(model, year, stats, isExample, onChange, close) }

@Composable
private fun LeaderboardPage(
    model: YearModel, startYear: Int?, stats: WrappedStats?, isExample: Boolean,
    onChange: (Map<String, Int>?) -> Unit, onClose: () -> Unit,
) {
    val client = LeaderboardClient
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    // In January people still look back at the year that just ended.
    val firstYear = remember { startYear ?: Instant.now().minus(31, ChronoUnit.DAYS).atZone(Format.zone).year }
    var source by remember { mutableStateOf<Source>(Source.Everyone) }
    var year by remember { mutableStateOf(firstYear) }
    var data by remember { mutableStateOf<Leaderboard?>(null) }
    var board by remember { mutableStateOf(Board.VISITS) }
    var name by remember { mutableStateOf(client.name.orEmpty()) }
    var problem by remember { mutableStateOf<String?>(null) }
    var isBusy by remember { mutableStateOf(false) }
    var isLeaving by remember { mutableStateOf(false) }
    val updated = remember { mutableSetOf<String>() }
    val canJoinGroups = !isExample && model.years.isNotEmpty()

    fun pick(new: Source) {
        if (new == source) return
        source = new
        data = null
        problem = null
    }

    fun run(action: suspend () -> Unit) {
        isBusy = true
        problem = null
        scope.launch {
            try {
                action()
            } catch (stopped: CancellationException) {
                throw stopped
            } catch (error: Exception) {
                problem = error.message
            } finally {
                isBusy = false
            }
        }
    }

    LaunchedEffect(source, year) {
        try {
            data = when (val from = source) {
                Source.New -> return@LaunchedEffect
                Source.Everyone -> client.load(year)
                is Source.Group -> {
                    // People agreed to this when they joined, so that the group never looks at old scores.
                    val place = client.place(from.code)
                    if (place != null && canJoinGroups && from.code !in updated) {
                        val scores = model.scoresByYear()
                        try {
                            if (scores != place.sent) client.join(LeaderboardClient.Target.Code(from.code), place.name, year, scores)
                            updated += from.code
                        } catch (stopped: CancellationException) {
                            throw stopped
                        } catch (_: Exception) {
                            // The group itself can still be shown when the new scores don't arrive.
                        }
                    }
                    client.load(from.code, year)
                }
            }
            problem = null
        } catch (error: Problem) {
            problem = error.message
        }
    }

    SheetPage(spacing = 18, scrollKey = source) {
        SheetHeader("Ranglijst", onClose)
        Pills {
            Pill("Iedereen", source == Source.Everyone, enabled = !isBusy) { pick(Source.Everyone) }
            for (group in client.groups) {
                Pill(group.group, source == Source.Group(group.code), enabled = !isBusy) { pick(Source.Group(group.code)) }
            }
            Pill(if (client.groups.isEmpty()) "Met vrienden" else "Nieuwe groep", source == Source.New, enabled = !isBusy) { pick(Source.New) }
        }
        if (source == Source.New) {
            NewGroup(canJoinGroups, isBusy) { target, chosen ->
                run {
                    val joined = client.join(target, chosen, year, model.scoresByYear())
                    val code = joined.group?.code ?: return@run
                    updated += code
                    data = joined
                    source = Source.Group(code)
                }
            }
            problem?.let { MessageBlock(it, Vla) }
        } else {
            if (source == Source.Everyone && stats != null) {
                JoinForm(stats, name, isBusy, { name = it }) {
                    run {
                        val joined = client.join(name.trim(), stats)
                        year = stats.year
                        data = joined
                        onChange(joined.mine)
                    }
                }
            }
            data?.group?.let { group ->
                GroupHeader(group) { code ->
                    shareText(context, "Doe mee met ${group.name} op Bonjaar. De code is $code. ${Site.ADDRESS}/ranglijst?groep=${group.code}")
                }
            }
            problem?.let { MessageBlock(it, Vla) }
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Pills {
                    // The last three, and the one that people came from.
                    val latest = Instant.now().atZone(Format.zone).year
                    for (item in setOf(latest, latest - 1, latest - 2, firstYear, year).sortedDescending()) {
                        Pill("$item", year == item, enabled = !isBusy) {
                            if (item != year) {
                                year = item
                                data = null
                                problem = null
                            }
                        }
                    }
                }
                Pills { for (item in Board.entries) Pill(item.label, board == item, enabled = !isBusy) { board = item } }
            }
            BoardPaper(data, board, source, problem != null, isBusy) { row, shownYear ->
                run {
                    when (val from = source) {
                        is Source.Group -> client.report(row, from.code)
                        else -> client.report(row, shownYear)
                    }
                }
            }
            Text(
                "De scores komen van de telefoons en browsers van de deelnemers. Wij kunnen ze niet controleren. Bedragen, winkels en producten staan er niet op.",
                style = Type.footnote,
            )
        }
        PrivacyLink()
        if (source == Source.Everyone && client.id != null) {
            LinkButton("Haal mij van de ranglijst", enabled = !isBusy) { isLeaving = true }
        }
        if (source is Source.Group) LinkButton("Verlaat de groep", enabled = !isBusy) { isLeaving = true }
    }

    if (isLeaving) {
        val group = source as? Source.Group
        Confirm(
            if (group == null) "Van de ranglijst af?" else "Groep verlaten?",
            "Je naam en je scores van alle jaren worden ${if (group == null) "" else "uit deze groep "}gewist.",
            if (group == null) "Haal mij eraf" else "Verlaat de groep",
            "Blijf erop",
            { isLeaving = false },
        ) {
            run {
                if (group != null) {
                    client.leave(group.code)
                    pick(Source.Everyone)
                } else {
                    client.leave()
                    name = ""
                    onChange(null)
                    data = null
                    data = client.load(year)
                }
            }
        }
    }
}

@Composable
private fun JoinForm(stats: WrappedStats, name: String, isBusy: Boolean, onName: (String) -> Unit, onJoin: () -> Unit) {
    val isMember = LeaderboardClient.id != null
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (!isMember) Sign("Je doet nog niet mee", 40, width = SignWidth.CONDENSED, maxLines = 2)
        Text(
            "Kies een naam. Iedereen kan die zien, samen met je zeven scores van ${stats.year}. Gebruik liever niet je volledige naam.",
            style = Type.bodyMedium,
        )
        EntryField("Je naam op de lijst", name, !isBusy, onName)
        MainButton(if (isMember) "Werk mijn naam en scores bij" else "Zet mij erop", enabled = !isBusy && name.trim().length >= 2, onClick = onJoin)
    }
}

@Composable
private fun GroupHeader(group: Leaderboard.Group, onInvite: (String) -> Unit) {
    val code = "${group.code.take(4)}-${group.code.takeLast(4)}"
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Sign(group.name, 44, width = SignWidth.CONDENSED, maxLines = 2)
        Text(
            buildAnnotatedString {
                append("Code: ")
                withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(code) }
            },
            style = Type.title3.copy(fontWeight = FontWeight.Normal),
        )
        MainButton("Nodig vrienden uit") { onInvite(code) }
    }
}

@Composable
private fun BoardPaper(
    data: Leaderboard?, board: Board, source: Source, hasProblem: Boolean, isBusy: Boolean,
    onReport: (Leaderboard.Row, Int) -> Unit,
) {
    Paper(spacing = 0.dp, padding = PaddingValues(start = 14.dp, top = 18.dp, end = 14.dp, bottom = 32.dp)) {
        if (data == null) {
            Text(if (hasProblem) "Geen ranglijst geladen." else "De ranglijst wordt geladen.")
            return@Paper
        }
        val rows = data.boards[board.id].orEmpty().filter { it.id !in LeaderboardClient.reported }
        val myId = if (source is Source.Group) LeaderboardClient.place(source.code)?.id else LeaderboardClient.id
        if (rows.isEmpty()) {
            Text(
                if (source == Source.Everyone) "Nog niemand voor ${data.year}. Zet jezelf als eerste op de lijst."
                else "Nog niemand in deze groep heeft scores van ${data.year}.",
            )
        }
        for (row in rows) RowView(row, board, row.id == myId, isBusy) { onReport(row, data.year) }
    }
}

@Composable
private fun RowView(row: Leaderboard.Row, board: Board, isMine: Boolean, isBusy: Boolean, onReport: () -> Unit) {
    var isReporting by remember { mutableStateOf(false) }
    Row(
        Modifier.fillMaxWidth().background(if (isMine) Vla else Color.Transparent).padding(horizontal = 6.dp),
        Arrangement.spacedBy(10.dp),
        Alignment.CenterVertically,
    ) {
        Text("${row.rank}", Modifier.widthIn(min = 30.dp), style = Type.black(if (row.rank <= 3) 30 else 18))
        Text(row.name, Modifier.weight(1f), style = Type.headline)
        Text(board.format(row.score), style = Type.body.tabular)
        Box(
            if (isMine) Modifier.size(44.dp)
            else Modifier.size(44.dp).alpha(0.7f).clickable(!isBusy, role = Role.Button) { isReporting = true },
            contentAlignment = Alignment.Center,
        ) { if (!isMine) SymbolIcon(Symbol.FLAG, 20.dp, description = "Meld de naam ${row.name}") }
    }
    if (isReporting) {
        Confirm(
            "‘${row.name}’ melden?",
            "Je ziet de naam daarna niet meer. Melden meer mensen hem, dan verdwijnt hij voor iedereen.",
            "Meld deze naam", "Annuleer", { isReporting = false }, onReport,
        )
    }
}

/** Where people make a group of friends or join one with a code. */
@Composable
private fun ColumnScope.NewGroup(canJoin: Boolean, isBusy: Boolean, onJoin: (LeaderboardClient.Target, String) -> Unit) {
    var group by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }

    Sign("Wie van je vrienden wint?", 48, width = SignWidth.CONDENSED)
    if (!canJoin) {
        Text("Haal eerst je bonnen op. Daarna maak je een groep of doe je mee met een code.", style = Type.bodyMedium)
        return
    }
    Text(
        "Iedereen met de code ziet je naam en je zeven scores per jaar. Open je de groep later opnieuw, dan werken we je scores bij. Je staat er niet mee op de openbare ranglijst.",
        style = Type.bodyMedium,
    )
    EntryField("Jouw naam in de groep", name, !isBusy) { name = it }

    @Composable
    fun block(title: String, prompt: String, text: String, button: String, shortest: Int, onText: (String) -> Unit, action: () -> Unit) {
        Colored(Aubergine) {
            Column(Modifier.fillMaxWidth().background(Sla).padding(20.dp), Arrangement.spacedBy(12.dp)) {
                Sign(title, 30, width = SignWidth.CONDENSED, maxLines = 1, available = screenWidth - 88.dp)
                EntryField(prompt, text, !isBusy, onText)
                MainButton(button, enabled = !isBusy && name.trim().length >= 2 && text.trim().length >= shortest, onClick = action)
            }
        }
    }
    block("Ik heb een code", "Code", code, "Doe mee", 8, { code = it }) { onJoin(LeaderboardClient.Target.Code(code), name.trim()) }
    block("Maak een groep", "Naam van de groep", group, "Maak groep", 2, { group = it }) { onJoin(LeaderboardClient.Target.New(group), name.trim()) }
}
