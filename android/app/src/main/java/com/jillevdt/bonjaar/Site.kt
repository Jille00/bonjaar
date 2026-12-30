package com.jillevdt.bonjaar

import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject

/** The code that the website gives for what went wrong. See lib/respond.ts. */
class SiteProblem(val code: String) : Exception(code)

/** Talks to the API of the website. Receipts never pass through here, only what people chose to share. */
object Site {
    @Serializable private data class Failure(val problem: String)

    /** The public address, also for links that people share. */
    const val ADDRESS = "https://bonjaar.vercel.app"

    /** Can be a local website while developing. */
    private val server = BuildConfig.SITE.ifEmpty { ADDRESS }

    suspend fun call(
        method: String, path: String, query: Map<String, Any?> = emptyMap(), body: JsonObject? = null,
    ): String = withContext(Dispatchers.IO) {
        val parameters = query.filterValues { it != null }.map { (key, value) -> "$key=${URLEncoder.encode("$value", "UTF-8")}" }
        val url = URL("$server/api/$path${if (parameters.isEmpty()) "" else parameters.joinToString("&", "?")}")
        val (status, answer) = try {
            send(url.openConnection() as HttpURLConnection, method, body)
        } catch (stopped: CancellationException) {
            throw stopped
        } catch (_: Exception) {
            throw SiteProblem("unavailable")
        }
        if (status == 200) return@withContext answer
        throw SiteProblem(runCatching { json.decodeFromString(Failure.serializer(), answer).problem }.getOrDefault("unavailable"))
    }

    private fun send(connection: HttpURLConnection, method: String, body: JsonObject?): Pair<Int, String> = try {
        connection.requestMethod = method
        connection.connectTimeout = 20_000
        connection.readTimeout = 20_000
        connection.useCaches = false
        if (body != null) {
            connection.doOutput = true
            connection.setRequestProperty("content-type", "application/json")
            connection.outputStream.use { it.write(body.toString().encodeToByteArray()) }
        }
        val status = connection.responseCode
        val stream = if (status < 400) connection.inputStream else connection.errorStream
        status to stream?.use { it.readBytes().decodeToString() }.orEmpty()
    } finally {
        connection.disconnect()
    }
}
