package com.jillevdt.bonjaar

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.builtins.ListSerializer
import org.junit.Assume.assumeNotNull
import org.junit.Test
import org.junit.runner.RunWith

/** Not a test: fills the app with made-up receipts, for working on the screens. See the README. */
@RunWith(AndroidJUnit4::class)
class SeedTest {
    @Test fun fillTheApp() = runBlocking {
        val path = InstrumentationRegistry.getArguments().getString("receipts")
        assumeNotNull(path)
        val archive = ReceiptArchive(InstrumentationRegistry.getInstrumentation().targetContext.noBackupFilesDir)
        archive.load()
        archive.clear()
        archive.add(json.decodeFromString(ListSerializer(SavedReceipt.serializer()), File(path!!).readText()))
        archive.finish(0)
    }
}
