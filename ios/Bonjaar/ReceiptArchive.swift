import Foundation

/// The same shape as SavedReceipt in lib/wrapped/archive.ts.
struct SavedReceipt: Codable, Identifiable {
    struct Product: Codable {
        let id: Int
        let name: String
        let quantity: Double
        let amount: Double
        let category: String?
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
    let products: [Product]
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
