package com.jillevdt.bonjaar

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** Skips fields that a newer website sends. A missing value counts as null. */
val json = Json {
    ignoreUnknownKeys = true
    explicitNulls = false
}

/** The result of computeStats in lib/wrapped/stats.ts. See types.ts for what each field means. */
@Serializable
data class WrappedStats(
    val year: Int,
    val missing: Int,
    val visits: Int,
    val daysBetweenVisits: Double,
    val busiestMonth: Month,
    val visitsChange: Int?,
    val hours: List<Int>,
    val topWeekday: String,
    val topHour: Int,
    val topProducts: List<Product>,
    val uniqueProducts: Int,
    val categories: List<Category>,
    val spent: Double,
    val averageReceipt: Double,
    val biggestReceipt: BiggestReceipt,
    val saved: Double,
    val savedShare: Double,
    val stores: Stores?,
    val prices: Prices?,
    val choices: Choices,
    val comparison: Comparison?,
    val persona: Persona,
) {
    @Serializable data class Month(val name: String, val visits: Int)
    @Serializable data class Product(val name: String, val quantity: Double)
    @Serializable data class Category(val name: String, val share: Double)
    @Serializable data class BiggestReceipt(val total: Double, val date: String)
    @Serializable data class Persona(val name: String, val reason: String)
    @Serializable
    data class Stores(val count: Int, val favorite: Favorite, val dots: List<Dot>, val offMap: Int) {
        @Serializable data class Favorite(val street: String, val city: String, val visits: Int)
        @Serializable data class Dot(val x: Double, val y: Double, val visits: Int)
    }
    @Serializable data class PriceChange(val name: String, val from: Double, val to: Double)
    @Serializable data class Prices(val change: Double, val products: Int, val up: PriceChange?, val down: PriceChange?)
    @Serializable data class Choices(val bags: Double, val organicShare: Double, val goodScoreShare: Double?)

    /** Pairs hold last year's number first and this year's second. */
    @Serializable
    data class Comparison(
        val until: String,
        val visits: List<Double>,
        val spent: List<Double>,
        val averageReceipt: List<Double>,
        val savedShare: List<Double>?,
        val uniqueProducts: List<Double>?,
        val started: List<String>?,
        val stopped: List<String>?,
    )
}

/** See PriceReport in lib/wrapped/types.ts. Months look like "2026-03". */
@Serializable
data class PriceReport(
    val change: Double,
    val extra: Double?,
    val months: List<Month>,
    val categories: List<Category>,
    val items: List<Item>,
) {
    @Serializable data class Month(val month: String, val index: Double)
    @Serializable data class Category(val name: String, val change: Double, val products: Int)
    @Serializable
    data class Item(
        val name: String,
        val from: Double,
        val to: Double,
        val since: String,
        val until: String,
        val points: List<ProductHistory.Point>,
    )
}

/** The last known price of every month in which a product was seen, oldest first. */
@Serializable
data class ProductHistory(val name: String, val points: List<Point>) {
    @Serializable data class Point(val month: String, val cents: Int)
}

/** Food prices according to Statistics Netherlands. See OfficialPrices in lib/wrapped/types.ts. */
@Serializable
data class OfficialPrices(val months: List<PriceReport.Month>, val until: String, val change: Double, val ownChange: Double)

/** One price that someone shares. See pricesToShare in lib/wrapped/prices.ts. */
@Serializable
data class PricePoint(val id: Long, val name: String, val category: String?, val month: String, val cents: Int)

/** See Insights in lib/wrapped/types.ts. */
@Serializable
data class Insights(
    val visits: Int,
    val spent: Double,
    val saved: Double,
    val months: List<Month>,
    val categories: List<Category>,
    val uncategorized: Double,
    val brands: List<Category>,
    val stores: List<Store>,
    val products: List<Product>,
    val bags: Bags,
    val deposit: Double,
    val organic: Organic?,
    val nutriScore: NutriScore?,
    val detailed: Boolean,
) {
    @Serializable data class Month(val month: String, val spent: Double, val visits: Int)
    @Serializable data class Category(val name: String, val spent: Double, val share: Double)
    @Serializable data class Store(val street: String, val city: String, val spent: Double, val visits: Int)

    /** The unit is "stuk", "kilo" or "liter". */
    @Serializable data class History(val unit: String, val approximate: Boolean, val points: List<ProductHistory.Point>)
    @Serializable
    data class Product(
        val name: String,
        val category: String?,
        val size: String?,
        val brand: String?,
        val organic: Boolean,
        val nutriScore: String?,
        val quantity: Double,
        val spent: Double,
        val receipts: Int,
        val first: String,
        val last: String,
        val history: History,
    )
    @Serializable
    data class NutriScore(val products: Int, val shares: Map<String, Double>) {
        /** The share with an A or a B. */
        val good get() = (shares["A"] ?: 0.0) + (shares["B"] ?: 0.0)
    }
    @Serializable data class Bags(val count: Double, val spent: Double)
    @Serializable data class Organic(val products: Int, val share: Double, val spent: Double, val spentShare: Double)
}

/** See YearSummary in lib/wrapped/archive.ts. */
@Serializable
data class YearSummary(val year: Int, val visits: Int, val spent: Double, val since: String?)
