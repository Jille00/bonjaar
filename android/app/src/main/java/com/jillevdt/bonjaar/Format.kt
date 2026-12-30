package com.jillevdt.bonjaar

import java.math.RoundingMode
import java.text.NumberFormat
import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.Currency
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt

object Format {
    val dutch: Locale = Locale.forLanguageTag("nl-NL")
    val zone: ZoneId = ZoneId.of("Europe/Amsterdam")

    private fun formatter(pattern: String) = DateTimeFormatter.ofPattern(pattern, dutch)
    private val monthLong = formatter("MMMM yyyy")
    private val monthShort = formatter("MMM yyyy")
    private val axis = formatter("MMM ’yy")
    private val dayLong = formatter("d MMMM yyyy")
    private val dayShort = formatter("d MMMM")

    fun number(value: Int): String = NumberFormat.getIntegerInstance(dutch).format(value)

    fun decimal(value: Double, digits: Int = 1): String = NumberFormat.getNumberInstance(dutch).apply {
        minimumFractionDigits = 0
        maximumFractionDigits = digits
        roundingMode = RoundingMode.HALF_UP
    }.format(value)

    fun euro(value: Double, cents: Boolean = true): String = NumberFormat.getCurrencyInstance(dutch).apply {
        currency = Currency.getInstance("EUR")
        minimumFractionDigits = if (cents) 2 else 0
        maximumFractionDigits = if (cents) 2 else 0
        roundingMode = RoundingMode.HALF_UP
    }.format(value)

    fun percent(share: Double): String = "${if (share.isNaN()) 0 else (share * 100).roundToInt()}%"

    fun signedPercent(change: Double): String {
        val size = decimal(abs(change * 100))
        return if (size == "0") "0%" else "${if (change > 0) "+" else "−"}$size%"
    }

    /** Such as "Je vaste boodschappen werden 3,1% duurder". */
    fun priceHeadline(subject: String, change: Double): String =
        if (decimal(abs(change * 100)) == "0") "$subject bleven even duur" else "$subject werden ${movement(change)}"

    /** Such as "3,1% duurder". */
    fun movement(change: Double): String {
        val size = decimal(abs(change * 100))
        return if (size == "0") "even duur" else "$size% ${if (change > 0) "duurder" else "goedkoper"}"
    }

    fun products(count: Int): String = if (count == 1) "1 product" else "${number(count)} producten"
    fun receipts(count: Int): String = if (count == 1) "1 bon" else "${number(count)} bonnen"

    /** The first day of a month such as "2026-03". */
    private fun dateOf(month: String): LocalDate? = runCatching { LocalDate.parse("$month-01") }.getOrNull()

    /** Counts months, so that a chart can put them at equal distances. */
    fun position(month: String): Int = dateOf(month)?.let { it.year * 12 + it.monthValue - 1 } ?: 0

    fun month(month: String, short: Boolean = false): String =
        dateOf(month)?.format(if (short) monthShort else monthLong).orEmpty()

    /** Such as "jul ’26". */
    fun axisMonth(month: String): String = dateOf(month)?.format(axis).orEmpty()

    fun date(iso: String): ZonedDateTime? =
        runCatching { OffsetDateTime.parse(iso).atZoneSameInstant(zone) }.getOrNull()

    fun day(iso: String): String = date(iso)?.format(dayShort).orEmpty()
    fun day(moment: Instant): String = moment.atZone(zone).format(dayShort)

    /** Such as "12 maart 2026". */
    fun fullDay(iso: String): String = date(iso)?.format(dayLong).orEmpty()
}

fun String.capitalizedFirst(): String = replaceFirstChar { it.titlecase(Format.dutch) }

/** Every word with a capital, because the till prints streets and cities in all sorts of ways. */
fun String.capitalizedWords(): String =
    lowercase(Format.dutch).split(" ").joinToString(" ") { it.capitalizedFirst() }
