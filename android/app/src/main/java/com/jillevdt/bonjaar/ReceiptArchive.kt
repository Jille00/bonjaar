package com.jillevdt.bonjaar

import android.util.AtomicFile
import java.io.File
import java.io.IOException
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable

/** The same shape as SavedReceipt in lib/wrapped/archive.ts. */
@Serializable
data class SavedReceipt(
    val id: String,
    val date: String,
    val total: Double,
    val discount: Double,
    val store: Store?,
    val products: List<Product>,
    /** Set when the products and the discount couldn't be loaded. The next import tries again. */
    val isPartial: Boolean?,
) {
    @Serializable
    data class Product(
        val id: Long,
        val name: String,
        val quantity: Double,
        val amount: Double,
        val category: String?,
        /** The pack, such as "ca. 275 g". */
        val size: String?,
        val brand: String?,
        /** The webshop's labels, such as "ORGANIC". Null until the product was looked up. */
        val icons: List<String>?,
    )

    @Serializable data class Store(val street: String, val city: String, val postalCode: String)
}

/** What the webshop knows about one till product. Only the labels are set, to none, when it doesn't have it. */
@Serializable
data class ProductDetail(
    val id: Long,
    val name: String?,
    val category: String?,
    val size: String?,
    val brand: String?,
    val icons: List<String>,
)

/**
 * All imported receipts, in one encrypted file on this phone that is left out of backups. Use it from
 * one place at a time: every change replaces the whole file.
 */
class ReceiptArchive(private val folder: File) {
    @Serializable
    private data class Contents(
        val receipts: List<SavedReceipt> = emptyList(),
        /** False while an import is unfinished, so older years may still be missing. */
        val isComplete: Boolean = false,
        /** In milliseconds since 1970. */
        val updatedAt: Long? = null,
        /** Receipts that the last import couldn't load. */
        val missing: Int = 0,
    )

    class LockedException : IOException()

    private val file = File(folder, "receipts.json")
    @Volatile private var contents = Contents()

    /** True when there is a file that can't be opened now. Nothing is saved until it can, because that would replace it. */
    var isLocked = false
        private set

    /** True when the file was opened but made no sense. It's kept next to the new one. */
    var isDamaged = false
        private set

    /** A new list after every change. */
    val receipts get() = contents.receipts
    val isComplete get() = contents.isComplete
    val updatedAt get() = contents.updatedAt
    val missing get() = contents.missing

    /** Call again when `isLocked`. */
    suspend fun load() = withContext(Dispatchers.IO) {
        isLocked = false
        try {
            val data = Vault.read(file) ?: return@withContext
            contents = json.decodeFromString(Contents.serializer(), data.decodeToString())
        } catch (_: Vault.DamagedException) {
            setAside()
        } catch (_: IllegalArgumentException) {
            setAside()
        } catch (_: Exception) {
            isLocked = true
        }
    }

    private fun setAside() {
        isDamaged = true
        if (!file.renameTo(File(folder, "$DAMAGED${UUID.randomUUID()}.json"))) isLocked = true
    }

    /** Returns how many receipts are new. A receipt that was saved without its products gets replaced. */
    suspend fun add(batch: List<SavedReceipt>): Int {
        val all = LinkedHashMap<String, SavedReceipt>()
        receipts.associateByTo(all) { it.id }
        val before = all.size
        for (receipt in batch) {
            val old = all[receipt.id]
            if (old == null || old.isPartial == true) all[receipt.id] = receipt
        }
        save(contents.copy(receipts = all.values.toList(), isComplete = false))
        return all.size - before
    }

    /** Fills in the stores of receipts that were saved without one. */
    suspend fun addStores(stores: Map<String, SavedReceipt.Store>) {
        if (receipts.none { it.store == null && it.id in stores }) return
        save(contents.copy(receipts = receipts.map { if (it.store == null) it.copy(store = stores[it.id]) else it }))
    }

    /** Products that were never looked up in the webshop, most bought first. */
    val productIds: List<Long>
        get() = receipts.flatMap { it.products }
            .filter { it.id > 0 && it.icons == null }
            .groupingBy { it.id }.eachCount().entries
            .sortedByDescending { it.value }.map { it.key }

    /** Fills in the details of products on receipts that were saved without them. */
    suspend fun addDetails(details: List<ProductDetail>) {
        if (details.isEmpty()) return
        val byId = details.associateBy { it.id }
        fun update(product: SavedReceipt.Product): SavedReceipt.Product {
            val detail = byId[product.id] ?: return product
            if (detail.name == null) return product.copy(icons = detail.icons)
            return product.copy(
                icons = detail.icons,
                name = detail.name,
                category = detail.category ?: product.category,
                size = detail.size,
                brand = detail.brand,
            )
        }
        save(contents.copy(receipts = receipts.map { it.copy(products = it.products.map(::update)) }))
    }

    suspend fun finish(missing: Int) =
        save(contents.copy(isComplete = true, missing = missing, updatedAt = System.currentTimeMillis()))

    suspend fun clear() = withContext(Dispatchers.IO) {
        AtomicFile(file).delete()
        folder.listFiles { found -> found.name.startsWith(DAMAGED) }?.forEach { it.delete() }
        if (file.exists()) throw IOException("The receipts are still there")
        contents = Contents()
        isLocked = false
        isDamaged = false
    }

    private suspend fun save(new: Contents) = withContext(Dispatchers.IO) {
        if (isLocked) throw LockedException()
        Vault.write(file, json.encodeToString(Contents.serializer(), new).encodeToByteArray())
        contents = new
    }

    private companion object {
        const val DAMAGED = "receipts-damaged-"
    }
}
