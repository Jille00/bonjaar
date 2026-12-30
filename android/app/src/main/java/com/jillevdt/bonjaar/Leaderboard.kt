package com.jillevdt.bonjaar

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.edit
import java.util.UUID
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.put

/** The same answers as lib/leaderboard/rules.ts on the website. */
@Serializable
data class Leaderboard(
    val year: Int,
    val people: Int,
    val boards: Map<String, List<Row>>,
    val mine: Map<String, Int>?,
    /** Only for the board of a group of friends. */
    val group: Group?,
) {
    @Serializable data class Row(val id: String, val name: String, val rank: Int, val score: Double)
    @Serializable data class Group(val code: String, val name: String)
}

enum class Board(val id: String, val label: String) {
    VISITS("visits", "Aan de kassa"),
    STORES("stores", "Winkels"),
    SAVED_SHARE("savedShare", "Korting"),
    UNIQUE_PRODUCTS("uniqueProducts", "Producten"),
    GOOD_SCORE_SHARE("goodScoreShare", "Nutri-Score"),
    ORGANIC_SHARE("organicShare", "Biologisch"),
    BAGS("bags", "Tasjes");

    fun format(score: Double): String {
        val count = Format.number(score.toInt())
        return when (this) {
            VISITS -> "$count keer"
            STORES -> if (score == 1.0) "1 winkel" else "$count winkels"
            SAVED_SHARE, ORGANIC_SHARE -> Format.percent(score)
            UNIQUE_PRODUCTS -> if (score == 1.0) "1 soort" else "$count soorten"
            GOOD_SCORE_SHARE -> "${Format.percent(score)} A of B"
            BAGS -> if (score == 1.0) "1 tasje" else "$count tasjes"
        }
    }

    fun score(stats: WrappedStats): Double = when (this) {
        VISITS -> stats.visits.toDouble()
        STORES -> (stats.stores?.count ?: 0).toDouble()
        SAVED_SHARE -> stats.savedShare
        UNIQUE_PRODUCTS -> stats.uniqueProducts.toDouble()
        GOOD_SCORE_SHARE -> stats.choices.goodScoreShare ?: 0.0
        ORGANIC_SHARE -> stats.choices.organicShare
        BAGS -> stats.choices.bags
    }

    companion object {
        fun scores(stats: WrappedStats): Map<String, Double> = entries.associate { it.id to it.score(stats) }
    }
}

/** Something that went wrong, in words for the person who uses the app. */
class Problem(message: String) : Exception(message)

private fun leaderboardProblem(code: String) = Problem(
    when (code) {
        "invalid" -> "Deze scores kunnen we niet plaatsen. Haal nieuwe bonnen op en probeer het nog eens."
        "name" -> "Deze naam kan niet. Gebruik 2 tot 20 letters, cijfers of spaties, en houd het netjes."
        "taken" -> "Deze naam is al bezet. Kies een andere."
        "busy" -> "Dat waren veel pogingen. Probeer het over een uur opnieuw."
        "group" -> "Deze groep bestaat niet. Controleer de code."
        "groupName" -> "Deze groepsnaam kan niet. Gebruik 2 tot 20 letters, cijfers of spaties, en houd het netjes."
        "full" -> "Deze groep zit vol."
        else -> "De ranglijst is even niet bereikbaar. Probeer het later opnieuw."
    },
)

/** Talks to the leaderboard and the groups on the website. Only a chosen name and seven scores are ever sent. */
object LeaderboardClient {
    /**
     * Whoever has the key can change or remove the entry, so it stays on this phone. The id and the
     * name are missing until the website confirmed them.
     */
    @Serializable private data class Membership(val key: String, val id: String? = null, val name: String? = null)
    @Serializable private data class Joined(val id: String)

    private val storage = BonjaarApp.instance.getSharedPreferences("ranglijst", Context.MODE_PRIVATE)
    private val membership = Secret("ranglijst", Membership.serializer())

    /** Names that this person reported. They stay out of sight on this phone. */
    var reported: Set<String> by mutableStateOf(storage.getStringSet("gemeld", null).orEmpty().toSet())
        private set

    val name get() = membership.value?.name
    val id get() = membership.value?.id

    private fun newKey() = UUID.randomUUID().toString()

    private inline fun <reified Result> decode(answer: String): Result =
        runCatching { json.decodeFromString<Result>(answer) }.getOrElse { throw leaderboardProblem("unavailable") }

    suspend fun load(year: Int?): Leaderboard = decode(call("GET", query = mapOf("year" to year, "id" to id)))

    suspend fun join(name: String, stats: WrappedStats): Leaderboard {
        // Saved first, so that people can still change or remove their name after a lost answer.
        membership.read()
        val current = membership.value ?: Membership(newKey())
        membership.save(current)
        val answer = call("POST", body = buildJsonObject {
            put("key", current.key)
            put("year", stats.year)
            put("name", name)
            put("scores", json.encodeToJsonElement(Board.scores(stats)))
        })
        membership.save(Membership(current.key, decode<Joined>(answer).id, name))
        return decode(answer)
    }

    suspend fun leave() {
        membership.read()
        membership.value?.let { call("DELETE", body = buildJsonObject { put("key", it.key) }) }
        membership.save(null)
    }

    suspend fun report(row: Leaderboard.Row, year: Int) {
        call("POST", "ranglijst/meld", body = buildJsonObject {
            put("year", year)
            put("id", row.id)
        })
        hide(row)
    }

    private fun hide(row: Leaderboard.Row) {
        reported = reported + row.id
        storage.edit { putStringSet("gemeld", reported) }
    }

    // Groups of friends

    /** A place in one group. The key is not the one of the public list, so the two can't be connected. */
    @Serializable
    data class SavedGroup(
        val code: String,
        val group: String,
        val id: String,
        val name: String,
        /** The scores that the group has, so that they are only sent again after a change. */
        val sent: Map<String, Map<String, Double>>,
    )
    @Serializable private data class Groups(val key: String, val list: List<SavedGroup>)

    sealed interface Target {
        data class Code(val code: String) : Target
        data class New(val group: String) : Target
    }

    private val saved = Secret("groepen", Groups.serializer())
    val groups: List<SavedGroup> get() = saved.value?.list.orEmpty()

    fun place(code: String): SavedGroup? = groups.find { it.code == code }

    suspend fun load(group: String, year: Int): Leaderboard =
        decode(call("GET", "groepen", mapOf("code" to group, "year" to year, "id" to place(group)?.id)))

    /** Joins a group or makes a new one. Also updates the scores of someone who is already in it. */
    suspend fun join(target: Target, name: String, year: Int, years: Map<String, Map<String, Double>>): Leaderboard {
        // Saved first, for the same reason as on the public list.
        saved.read()
        val key = saved.value?.key ?: newKey().also { saved.save(Groups(it, emptyList())) }
        val answer = call("POST", "groepen", body = buildJsonObject {
            put("key", key)
            put("name", name)
            put("year", year)
            put("years", json.encodeToJsonElement(years))
            when (target) {
                is Target.Code -> put("code", target.code)
                is Target.New -> put("groupName", target.group)
            }
        })
        val board = decode<Leaderboard>(answer)
        val group = board.group ?: throw leaderboardProblem("unavailable")
        val place = SavedGroup(group.code, group.name, decode<Joined>(answer).id, name, years)
        val list = if (place(group.code) == null) groups + place else groups.map { if (it.code == group.code) place else it }
        saved.save(Groups(key, list))
        return board
    }

    suspend fun leave(group: String) {
        val key = saved.value?.key ?: return
        call("DELETE", "groepen", body = buildJsonObject {
            put("key", key)
            put("code", group)
        })
        saved.save(Groups(key, groups.filter { it.code != group }))
    }

    suspend fun report(row: Leaderboard.Row, group: String) {
        call("PATCH", "groepen", body = buildJsonObject {
            put("code", group)
            put("id", row.id)
        })
        hide(row)
    }

    private suspend fun call(
        method: String, path: String = "ranglijst", query: Map<String, Any?> = emptyMap(), body: JsonObject? = null,
    ): String = try {
        Site.call(method, path, query, body)
    } catch (problem: SiteProblem) {
        throw leaderboardProblem(problem.code)
    }
}
