package com.jillevdt.bonjaar

import android.content.Context
import androidx.concurrent.futures.await
import androidx.javascriptengine.JavaScriptIsolate
import androidx.javascriptengine.JavaScriptSandbox
import java.time.Instant
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.encodeToString
import kotlinx.serialization.serializer

/**
 * Runs the website's own statistics code, so both always show the same numbers. It runs in Android's
 * JavaScript sandbox: a process of its own, without access to the internet or to files. An app can
 * have one sandbox at a time, so use the engine of BonjaarApp.
 */
class StatsEngine(private val context: Context) {
    class ScriptError(message: String) : Exception(message)

    private val turn = Mutex()
    private var sandbox: JavaScriptSandbox? = null
    private var isolate: JavaScriptIsolate? = null

    /** The receipts that the script has now. */
    private var known: List<SavedReceipt>? = null

    /** Returns null when there are no receipts for the year. */
    suspend fun stats(receipts: List<SavedReceipt>, year: Int): WrappedStats? = run("computeStats(payloadForYear(saved, $year))", receipts)

    suspend fun years(receipts: List<SavedReceipt>): List<YearSummary> = run("summarizeYears(saved)", receipts)

    suspend fun example(): WrappedStats = run("computeStats(samplePayload())")

    /** Of one year, or of all years together. Returns null with too little to compare. */
    suspend fun prices(receipts: List<SavedReceipt>, year: Int?): PriceReport? = run("comparePrices(${period(year)})", receipts)

    suspend fun productHistories(receipts: List<SavedReceipt>, year: Int?): List<ProductHistory> =
        run("productHistories(${period(year)})", receipts)

    /** Of one year, or of all years together. */
    suspend fun insights(receipts: List<SavedReceipt>, year: Int?): Insights = run("summarizePurchases(${period(year)})", receipts)

    /** Returns null when the official figures don't cover the same months. */
    suspend fun align(months: List<PriceReport.Month>, official: List<PriceReport.Month>): OfficialPrices? =
        run("alignOfficial(${json.encodeToString(months)}, ${json.encodeToString(official)})")

    suspend fun pricesToShare(receipts: List<SavedReceipt>): List<PricePoint> = run("pricesToShare(saved, \"${Instant.now()}\")", receipts)

    suspend fun examplePrices(): PriceReport? = run("comparePrices(samplePayload().receipts)")

    suspend fun exampleProducts(): List<ProductHistory> = run("productHistories(samplePayload().receipts)")

    private fun period(year: Int?) = if (year == null) "saved" else "payloadForYear(saved, $year).receipts"

    private suspend inline fun <reified Result> run(expression: String, receipts: List<SavedReceipt>? = null): Result {
        val text = evaluate(expression, receipts)
        return withContext(Dispatchers.Default) { json.decodeFromString(serializer<Result>(), text) }
    }

    private suspend fun evaluate(expression: String, receipts: List<SavedReceipt>?): String = turn.withLock {
        withContext(Dispatchers.Default) {
            try {
                attempt(expression, receipts)
            } catch (stopped: CancellationException) {
                throw stopped
            } catch (_: Exception) {
                // Android stops the sandbox when it needs the memory, so a new one gets a chance.
                close()
                try {
                    attempt(expression, receipts)
                } catch (error: Exception) {
                    if (error !is CancellationException) close()
                    throw error
                }
            }
        }
    }

    private suspend fun attempt(expression: String, receipts: List<SavedReceipt>?): String {
        val isolate = isolate ?: open()
        // Every change makes a new list.
        if (receipts != null && receipts !== known) {
            // A string inside a string: JSON.parse is much faster than having the script read an object.
            val text = json.encodeToString(json.encodeToString(ListSerializer(SavedReceipt.serializer()), receipts))
            isolate.evaluateJavaScriptAsync("globalThis.saved = withDate(JSON.parse($text)); ''").await()
            known = receipts
        }
        return isolate.evaluateJavaScriptAsync("JSON.stringify($expression)").await()
            .ifEmpty { throw ScriptError("No result for ${expression.substringBefore('(')}") }
    }

    private suspend fun open(): JavaScriptIsolate {
        if (!JavaScriptSandbox.isSupported()) throw ScriptError("This WebView has no sandbox")
        val sandbox = JavaScriptSandbox.createConnectedInstanceAsync(context).await().also { sandbox = it }
        // Without this one, thousands of receipts don't fit.
        if (!sandbox.isFeatureSupported(JavaScriptSandbox.JS_FEATURE_EVALUATE_WITHOUT_TRANSACTION_LIMIT)) {
            throw ScriptError("This WebView is too old")
        }
        val script = context.assets.open("wrapped.js").use { it.readBytes().decodeToString() }
        return sandbox.createIsolate().also {
            it.evaluateJavaScriptAsync("$script\n;''").await()
            isolate = it
        }
    }

    private fun close() {
        sandbox?.close()
        sandbox = null
        isolate = null
        known = null
    }
}
