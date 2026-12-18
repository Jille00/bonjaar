import Foundation

/// The same shape as SavedReceipt in lib/wrapped/archive.ts.
struct SavedReceipt: Codable, Identifiable {
    struct Product: Codable {
        let id: Int
        var name: String
        let quantity: Double
        let amount: Double
        var category: String?
        /// The pack, such as "ca. 275 g". The next three are missing on receipts from older versions.
        var size: String?
        var brand: String?
        /// The webshop's labels, such as "ORGANIC". Nil until the product was looked up.
        var icons: [String]?
    }
    struct Store: Codable {
        let street: String
        let city: String
        let postalCode: String
    }
    let id: String
    let date: String
    let total: Double
    let discount: Double
    /// Missing on receipts that were saved by the first version of the import.
    var store: Store?
    var products: [Product]
}

/// What the webshop knows about one till product. Only the labels are set, to none, when it doesn't have it.
struct ProductDetail: Decodable {
    let id: Int
    let name: String?
    let category: String?
    let size: String?
    let brand: String?
    let icons: [String]
}

/// All imported receipts, in one encrypted file on this phone. The file can only be read while
/// the phone is unlocked and is left out of backups.
@MainActor
final class ReceiptArchive {
    private struct Contents: Codable {
        var receipts: [SavedReceipt] = []
        /// False while an import is unfinished, so older years may still be missing.
        var isComplete = false
        var updatedAt: Date?
        /// Receipts that the last import couldn't load. Optional, because older files don't have it.
        var missing: Int?
    }

    private var contents: Contents
    private let file: URL

    var receipts: [SavedReceipt] { contents.receipts }
    var isComplete: Bool { contents.isComplete }
    var updatedAt: Date? { contents.updatedAt }
    var missing: Int { contents.missing ?? 0 }

    init(folder: URL = .applicationSupportDirectory) {
        file = folder.appending(path: "receipts.json")
        contents = (try? Data(contentsOf: file)).flatMap { try? JSONDecoder().decode(Contents.self, from: $0) }
            ?? Contents()
    }

    func add(_ batch: [SavedReceipt]) throws {
        let saved = Set(contents.receipts.map(\.id))
        contents.receipts += batch.filter { !saved.contains($0.id) }
        contents.isComplete = false
        try save()
    }

    /// Fills in the stores of receipts that were saved without one.
    func addStores(_ stores: [String: SavedReceipt.Store]) throws {
        let missing = contents.receipts.indices.filter {
            contents.receipts[$0].store == nil && stores[contents.receipts[$0].id] != nil
        }
        guard !missing.isEmpty else { return }
        for index in missing { contents.receipts[index].store = stores[contents.receipts[index].id] }
        try save()
    }

    /// Products that were never looked up in the webshop, most bought first.
    var productIds: [Int] {
        var counts: [Int: Int] = [:]
        for product in contents.receipts.flatMap(\.products) where product.id > 0 && product.icons == nil {
            counts[product.id, default: 0] += 1
        }
        return counts.sorted { $0.value > $1.value }.map(\.key)
    }

    /// Fills in the details of products on receipts that were saved without them.
    func addDetails(_ details: [ProductDetail]) throws {
        let byId = Dictionary(details.map { ($0.id, $0) }) { first, _ in first }
        guard !byId.isEmpty else { return }
        for receipt in contents.receipts.indices {
            for index in contents.receipts[receipt].products.indices {
                guard let detail = byId[contents.receipts[receipt].products[index].id] else { continue }
                var product = contents.receipts[receipt].products[index]
                product.icons = detail.icons
                if let name = detail.name {
                    product.name = name
                    product.category = detail.category ?? product.category
                    product.size = detail.size
                    product.brand = detail.brand
                }
                contents.receipts[receipt].products[index] = product
            }
        }
        try save()
    }

    func finish(missing: Int) throws {
        contents.isComplete = true
        contents.missing = missing
        contents.updatedAt = .now
        try save()
    }

    func clear() throws {
        do {
            try FileManager.default.removeItem(at: file)
        } catch CocoaError.fileNoSuchFile {
            // Nothing was saved yet.
        }
        contents = Contents()
    }

    private func save() throws {
        try FileManager.default.createDirectory(
            at: file.deletingLastPathComponent(), withIntermediateDirectories: true
        )
        try JSONEncoder().encode(contents).write(to: file, options: [.atomic, .completeFileProtection])
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        var url = file
        try url.setResourceValues(values)
    }
}
