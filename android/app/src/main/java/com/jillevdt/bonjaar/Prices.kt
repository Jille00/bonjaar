package com.jillevdt.bonjaar

import java.util.UUID
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray

/** What everyone's prices say together. See SharedPrices in lib/prices/rules.ts. */
@Serializable
data class SharedPrices(val people: Int, val report: PriceReport?)

private fun pricesProblem(code: String) = Problem(
    when (code) {
        "invalid" -> "Deze prijzen kunnen we niet gebruiken. Haal nieuwe bonnen op en probeer het nog eens."
        "busy" -> "Dat waren veel pogingen. Probeer het over een uur opnieuw."
        "crowd" -> "Vanaf dit netwerk is vandaag al genoeg gedeeld. Probeer het morgen opnieuw."
        else -> "De gedeelde prijzen zijn even niet bereikbaar. Probeer het later opnieuw."
    },
)

/** Shares prices with the website, once per month and only when people ask for it. */
object PricePool {
    @Serializable private data class Reply(val months: List<String>)
    @Serializable private data class Official(val months: List<PriceReport.Month>)

    /** A random key makes sure that every month counts once. It differs from the one of the leaderboard. */
    @Serializable private data class Sharing(val key: String, val months: List<String>)

    private val sharing = Secret("prijzen", Sharing.serializer())
    private var official: List<PriceReport.Month>? = null

    /** The food prices of Statistics Netherlands. Empty when they can't be reached, because they are an extra. */
    suspend fun loadOfficial(): List<PriceReport.Month> = official ?: try {
        json.decodeFromString<Official>(Site.call("GET", "cbs")).months.also { official = it }
    } catch (_: SiteProblem) {
        emptyList()
    } catch (_: IllegalArgumentException) {
        emptyList()
    }

    fun notYetShared(points: List<PricePoint>): List<PricePoint> {
        val months = sharing.value?.months.orEmpty().toSet()
        return points.filter { it.month !in months }
    }

    suspend fun load(year: Int?): SharedPrices = decode(call("GET", mapOf("year" to year)))

    suspend fun share(points: List<PricePoint>) {
        // Saved first, so that a lost answer doesn't make someone count twice.
        sharing.read()
        val key = sharing.value?.key ?: UUID.randomUUID().toString().also { sharing.save(Sharing(it, emptyList())) }
        var problem: Problem? = null
        for ((year, part) in points.groupBy { it.month.take(4) }.toSortedMap()) {
            try {
                val answer = call("POST", body = buildJsonObject {
                    put("key", key)
                    put("year", year.toIntOrNull() ?: 0)
                    putJsonArray("points") {
                        for (point in part) addJsonObject {
                            put("id", point.id)
                            put("name", point.name)
                            put("category", point.category)
                            put("month", point.month)
                            put("cents", point.cents)
                        }
                    }
                })
                sharing.save(Sharing(key, decode<Reply>(answer).months))
            } catch (error: Problem) {
                // The other years can still arrive.
                problem = problem ?: error
            }
        }
        problem?.let { throw it }
    }

    private inline fun <reified Result> decode(answer: String): Result =
        runCatching { json.decodeFromString<Result>(answer) }.getOrElse { throw pricesProblem("unavailable") }

    private suspend fun call(method: String, query: Map<String, Any?> = emptyMap(), body: JsonObject? = null): String = try {
        Site.call(method, "prijzen", query, body)
    } catch (problem: SiteProblem) {
        throw pricesProblem(problem.code)
    }
}
