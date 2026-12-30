package com.jillevdt.bonjaar

import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/** Checks that everything the website's script returns fits in the app's own types. */
@RunWith(AndroidJUnit4::class)
class StatsEngineTest {
    private val engine = BonjaarApp.instance.engine

    @Test fun readsTheExample() = runBlocking {
        val stats = engine.example()
        assertEquals(2026, stats.year)
        assertNotNull(stats.comparison)
        assertNotNull(engine.examplePrices())
        assertTrue(engine.exampleProducts().isNotEmpty())
    }

    @Test fun countsSavedReceipts() = runBlocking {
        val milk = SavedReceipt.Product(1, "Melk ’t \"beste\"\u2028\\", 2.0, 2.5, "Zuivel", null, null, emptyList())
        val receipts = (1..12).map {
            val date = "2025-%02d-03T12:00:00Z".format(it)
            SavedReceipt("$it", date, 2.5, 0.0, SavedReceipt.Store("Straat", "Utrecht", "3533GH"), listOf(milk), null)
        }
        assertEquals(listOf(2025), engine.years(receipts).map { it.year })
        assertEquals(12, engine.stats(receipts, 2025)?.visits)
        assertNull(engine.stats(receipts, 2019))
        val insights = engine.insights(receipts, null)
        assertEquals(milk.name, insights.products.single().name)
        assertEquals(12, engine.pricesToShare(receipts).size)
        assertNull(engine.prices(receipts, 2025))
    }
}
