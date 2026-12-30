package com.jillevdt.bonjaar

import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith

/** On a phone, because Android has its own Dutch names and number formats. */
@RunWith(AndroidJUnit4::class)
class FormatTest {
    private fun String.plainSpaces() = replace('\u00a0', ' ')

    @Test fun writesNumbersInDutch() {
        assertEquals("€ 1.782", Format.euro(1782.4, cents = false).plainSpaces())
        assertEquals("€ 12,46", Format.euro(12.455).plainSpaces())
        assertEquals("2,4", Format.decimal(2.36))
        assertEquals("11%", Format.percent(0.112))
        assertEquals("−3,1%", Format.signedPercent(-0.0312))
        assertEquals("0%", Format.signedPercent(-0.0001))
        assertEquals("Boodschappen werden 3,1% duurder", Format.priceHeadline("Boodschappen", 0.031))
    }

    @Test fun writesDatesInDutchTime() {
        assertEquals("1 januari 2026", Format.fullDay("2025-12-31T23:30:00.000Z"))
        assertEquals("23 februari", Format.day("2026-02-23T12:00:00Z"))
        assertEquals("maart 2026", Format.month("2026-03"))
        assertEquals("jul ’26", Format.axisMonth("2026-07"))
        assertEquals("", Format.fullDay("geen datum"))
    }

    @Test fun findsProductsWithoutAccents() {
        assertEquals(true, search("creme  FRA")("Crème fraîche"))
        assertEquals(false, search("creme kaas")("Crème fraîche"))
    }
}
