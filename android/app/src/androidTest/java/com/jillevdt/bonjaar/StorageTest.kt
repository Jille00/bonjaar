package com.jillevdt.bonjaar

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class StorageTest {
    private val folder = File(InstrumentationRegistry.getInstrumentation().targetContext.cacheDir, "storage-test")

    @Before fun create() = assertTrue(folder.mkdirs())
    @After fun remove() = assertTrue(folder.deleteRecursively())

    private fun receipt(id: String, isPartial: Boolean? = null, icons: List<String>? = null) = SavedReceipt(
        id, "2026-03-01T12:00:00Z", 3.5, 0.0, null,
        listOf(SavedReceipt.Product(7, "AH MELK", 1.0, 3.5, null, null, null, icons)), isPartial,
    )

    @Test fun savesEncryptedAndReadsItBack() = runBlocking {
        val archive = ReceiptArchive(folder)
        archive.load()
        assertEquals(2, archive.add(listOf(receipt("a"), receipt("b", isPartial = true))))
        assertFalse(File(folder, "receipts.json").readBytes().decodeToString().contains("MELK"))

        val again = ReceiptArchive(folder)
        again.load()
        assertEquals(archive.receipts, again.receipts)
        assertFalse(again.isComplete)
        // A receipt without its products is replaced, and a complete one stays.
        assertEquals(1, again.add(listOf(receipt("b"), receipt("a", isPartial = true), receipt("c"))))
        assertTrue(again.receipts.none { it.isPartial == true })
    }

    @Test fun addsDetailsAndStores() = runBlocking {
        val archive = ReceiptArchive(folder)
        archive.add(listOf(receipt("a")))
        assertEquals(listOf(7L), archive.productIds)
        archive.addDetails(listOf(ProductDetail(7, "AH Halfvolle melk", "Zuivel", "1 l", "AH", listOf("NUTRISCORE_B"))))
        archive.addStores(mapOf("a" to SavedReceipt.Store("Straat", "Utrecht", "3533GH")))
        assertEquals("AH Halfvolle melk", archive.receipts[0].products[0].name)
        assertEquals("Utrecht", archive.receipts[0].store?.city)
        assertTrue(archive.productIds.isEmpty())
    }

    @Test fun keepsADamagedFileUntilEverythingIsCleared() = runBlocking {
        File(folder, "receipts.json").writeBytes(ByteArray(500) { it.toByte() })
        val archive = ReceiptArchive(folder)
        archive.load()
        assertTrue(archive.isDamaged)
        assertFalse(archive.isLocked)
        archive.add(listOf(receipt("a")))
        assertEquals(2, folder.listFiles()?.size)
        archive.clear()
        assertEquals(0, folder.listFiles()?.size)
        assertTrue(archive.receipts.isEmpty())
    }

    @Test fun findsNothingWithoutAFile() = assertNull(Vault.read(File(folder, "nothing")))
}
