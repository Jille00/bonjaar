package com.jillevdt.bonjaar

import android.app.Application
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import java.time.Instant
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

enum class CollectProblem(val message: String) {
    LOGIN("Je bent niet meer ingelogd bij Albert Heijn. Probeer het opnieuw en log weer in."),
    BLOCKED("Albert Heijn laat ons even niet door. Probeer het over een uur opnieuw."),
    UNAVAILABLE("Niet alles kon worden geladen. Controleer je internet en probeer het opnieuw."),
    STORAGE("Je bonnen konden niet worden bewaard. Maak ruimte vrij op je telefoon en probeer het opnieuw."),
    EMPTY("Geen bonnen gevonden. Alleen aankopen waarbij je je Bonuskaart scande tellen mee."),
    LOCKED("Je bewaarde bonnen zijn nu niet te openen. Ontgrendel je telefoon en open de app opnieuw."),
    DAMAGED("Je eerder bewaarde bonnen konden niet worden gelezen. Haal ze opnieuw op."),
    STATISTICS("Je bonnen staan op je telefoon, maar je overzicht kon niet worden gemaakt. Kijk of er een update van de app en van Android System WebView is."),
}

sealed interface CollectEvent {
    data class Progress(val part: Double) : CollectEvent
    data class Batch(val receipts: List<SavedReceipt>) : CollectEvent
    data class Stores(val stores: Map<String, SavedReceipt.Store>) : CollectEvent
    data class Products(val details: List<ProductDetail>) : CollectEvent
    data class Failed(val problem: CollectProblem) : CollectEvent
    data class Done(val missing: Int) : CollectEvent
}

class YearModel(application: Application) : AndroidViewModel(application) {
    sealed interface Stage {
        data object Home : Stage

        /** What this import can skip, and what it should look up. Set once at its start. */
        data class Shop(val savedIds: List<String>, val productIds: List<Long>) : Stage {
            // Every import is a new one, also when it starts out the same.
            override fun equals(other: Any?) = this === other
            override fun hashCode() = System.identityHashCode(this)
        }
        data class Story(val stats: WrappedStats, val isExample: Boolean) : Stage
    }

    var stage: Stage by mutableStateOf(Stage.Home)
        private set
    var years: List<YearSummary> by mutableStateOf(emptyList())
        private set
    var problem: CollectProblem? by mutableStateOf(null)
        private set

    /** Null until the visitor is logged in and the receipts are being read. */
    var progress: Double? by mutableStateOf(null)
        private set

    /** How many receipts the last import added, to confirm that it worked. */
    var added: Int? by mutableStateOf(null)
        private set

    /** False for a moment at the start, while the file is opened. */
    var isLoaded by mutableStateOf(false)
        private set

    /** Also true when the years couldn't be calculated. */
    var hasReceipts by mutableStateOf(false)
        private set
    var isComplete by mutableStateOf(false)
        private set
    var updatedAt: Instant? by mutableStateOf(null)
        private set
    var missing by mutableIntStateOf(0)
        private set

    private val archive = ReceiptArchive(application.noBackupFilesDir)
    private val engine = BonjaarApp.instance.engine

    /** Only one change to the archive at a time. */
    private val turn = Mutex()
    private val events = Channel<Pair<Stage.Shop, CollectEvent>>(Channel.UNLIMITED)
    private var refresh: Job? = null

    init {
        viewModelScope.launch {
            turn.withLock { archive.load() }
            showArchive()
            isLoaded = true
        }
        viewModelScope.launch {
            for ((session, event) in events) turn.withLock { handle(session, event) }
        }
    }

    private fun showArchive() {
        if (archive.isLocked) problem = CollectProblem.LOCKED else if (archive.isDamaged) problem = CollectProblem.DAMAGED
        refreshYears()
    }

    /** The file couldn't be opened when the app started, and maybe it can now. */
    fun unlock() {
        if (isLoaded && archive.isLocked) viewModelScope.launch { retryLoading() }
    }

    private suspend fun retryLoading() {
        turn.withLock {
            if (!archive.isLocked) return
            archive.load()
        }
        problem = null
        showArchive()
    }

    private fun refreshYears() {
        hasReceipts = archive.receipts.isNotEmpty()
        isComplete = archive.isComplete
        updatedAt = archive.updatedAt?.let(Instant::ofEpochMilli)
        missing = archive.missing
        refresh?.cancel()
        if (!hasReceipts) {
            years = emptyList()
            return
        }
        refresh = viewModelScope.launch {
            val found = calculate { years(it) }
            years = found.orEmpty()
            if (found == null) problem = problem ?: CollectProblem.STATISTICS
        }
    }

    /** Runs something about the saved receipts. Returns null when it fails. */
    private suspend fun <Result> calculate(work: suspend StatsEngine.(List<SavedReceipt>) -> Result): Result? = try {
        engine.work(archive.receipts)
    } catch (stopped: CancellationException) {
        throw stopped
    } catch (_: Exception) {
        null
    }

    fun openShop() {
        viewModelScope.launch {
            retryLoading()
            if (archive.isLocked || stage != Stage.Home) return@launch
            progress = null
            problem = null
            added = null
            stage = withContext(Dispatchers.Default) {
                Stage.Shop(archive.receipts.filter { it.isPartial != true }.map { it.id }, archive.productIds)
            }
        }
    }

    /** Also stops an import. What it saved until then is there to see. */
    fun goHome() {
        val wasImporting = stage is Stage.Shop
        stage = Stage.Home
        // After the batch that may be on its way to the file.
        if (wasImporting) viewModelScope.launch { turn.withLock { refreshYears() } }
    }

    fun open(year: YearSummary) = openStory(isExample = false) { stats(year.year) }

    fun openExample() = openStory(isExample = true) { calculate { example() } }

    private fun openStory(isExample: Boolean, find: suspend () -> WrappedStats?) {
        viewModelScope.launch {
            val stats = find()
            if (stage != Stage.Home) return@launch
            if (stats != null) stage = Stage.Story(stats, isExample) else problem = CollectProblem.STATISTICS
        }
    }

    suspend fun stats(year: Int): WrappedStats? = calculate { stats(it, year) }

    suspend fun prices(year: Int?): PriceReport? = calculate { prices(it, year) }

    suspend fun products(year: Int?): List<ProductHistory> = calculate { productHistories(it, year) }.orEmpty()

    /** Null only when something went wrong. */
    suspend fun insights(year: Int?): Insights? = calculate { insights(it, year) }

    /** Newest first. */
    suspend fun receipts(year: Int?): List<SavedReceipt> = withContext(Dispatchers.Default) {
        archive.receipts
            .mapNotNull { receipt -> Format.date(receipt.date)?.let { receipt to it } }
            .filter { year == null || it.second.year == year }
            .sortedByDescending { it.second.toInstant() }
            .map { it.first }
    }

    suspend fun examplePrices(): PriceReport? = calculate { examplePrices() }

    suspend fun exampleProducts(): List<ProductHistory> = calculate { exampleProducts() }.orEmpty()

    suspend fun align(months: List<PriceReport.Month>, official: List<PriceReport.Month>): OfficialPrices? =
        calculate { align(months, official) }

    /** The seven leaderboard scores of every saved year, for groups of friends. */
    suspend fun scoresByYear(): Map<String, Map<String, Double>> = buildMap {
        for (year in years) stats(year.year)?.let { put("${year.year}", Board.scores(it)) }
    }

    /** Empty until everything is imported, because every month is shared once. */
    suspend fun pricesToShare(): List<PricePoint> = if (isComplete) calculate { pricesToShare(it) }.orEmpty() else emptyList()

    fun clear() {
        viewModelScope.launch {
            problem = try {
                turn.withLock { archive.clear() }
                null
            } catch (_: java.io.IOException) {
                CollectProblem.STORAGE
            }
            added = null
            refreshYears()
        }
    }

    /** Handles events one by one, in the order in which they came. */
    fun report(session: Stage.Shop, event: CollectEvent) {
        events.trySend(session to event)
    }

    private suspend fun handle(session: Stage.Shop, event: CollectEvent) {
        if (stage !== session) return
        try {
            when (event) {
                is CollectEvent.Progress -> progress = event.part
                is CollectEvent.Batch -> added = (added ?: 0) + archive.add(event.receipts)
                is CollectEvent.Stores -> archive.addStores(event.stores)
                is CollectEvent.Products -> archive.addDetails(event.details)
                is CollectEvent.Failed -> finish(session, event.problem)
                is CollectEvent.Done -> {
                    archive.finish(event.missing)
                    added = added ?: 0
                    finish(session, if (archive.receipts.isEmpty()) CollectProblem.EMPTY else null)
                }
            }
        } catch (stopped: CancellationException) {
            throw stopped
        } catch (_: Exception) {
            finish(session, CollectProblem.STORAGE)
        }
    }

    /** Also after a problem: whatever was saved before it can already be viewed. */
    private fun finish(session: Stage.Shop, problem: CollectProblem?) {
        // People can stop the import while the last receipts are being saved.
        if (stage !== session) return
        this.problem = problem
        refreshYears()
        stage = Stage.Home
    }
}
