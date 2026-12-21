import Foundation
import Security

/// Something secret that stays on this phone, such as a key that can change what people shared.
struct Secret<Value: Codable> {
    private let name: String
    private var isRead = false
    private(set) var value: Value?

    init(_ name: String) {
        self.name = name
        try? read()
    }

    /// Throws when there may be a value that we can't see now, so that a new key never replaces it.
    mutating func read() throws {
        guard !isRead else { return }
        value = try Keychain.read(name).flatMap { try? JSONDecoder().decode(Value.self, from: $0) }
        isRead = true
    }

    mutating func save(_ new: Value?) throws {
        try read()
        Keychain.save(try new.map { try JSONEncoder().encode($0) }, name)
        value = new
    }
}

/// Falls back to UserDefaults, where older versions kept everything. A copy there is always the
/// newest one, because it's removed as soon as the keychain has it.
private enum Keychain {
    struct Unreadable: LocalizedError {
        var errorDescription: String? { "Je gegevens op deze telefoon zijn nu niet te lezen. Probeer het zo opnieuw." }
    }

    private static func query(_ name: String) -> [CFString: Any] {
        [
            kSecClass: kSecClassGenericPassword,
            kSecAttrService: "com.jillevdt.bonjaar",
            kSecAttrAccount: name,
        ]
    }

    static func read(_ name: String) throws -> Data? {
        if let old = UserDefaults.standard.data(forKey: name) {
            save(old, name)
            return old
        }
        var found: CFTypeRef?
        let status = SecItemCopyMatching(query(name).merging([kSecReturnData: true]) { $1 } as CFDictionary, &found)
        switch status {
        case errSecSuccess: return found as? Data
        // Without the entitlement the keychain never works, so nothing can be in it.
        case errSecItemNotFound, errSecMissingEntitlement: return nil
        default: throw Unreadable()
        }
    }

    static func save(_ data: Data?, _ name: String) {
        guard let data else {
            SecItemDelete(query(name) as CFDictionary)
            UserDefaults.standard.removeObject(forKey: name)
            return
        }
        let values: [CFString: Any] = [
            kSecValueData: data,
            kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        var status = SecItemUpdate(query(name) as CFDictionary, values as CFDictionary)
        if status == errSecItemNotFound {
            status = SecItemAdd(query(name).merging(values) { $1 } as CFDictionary, nil)
        }
        if status == errSecSuccess {
            UserDefaults.standard.removeObject(forKey: name)
        } else {
            UserDefaults.standard.set(data, forKey: name)
        }
    }
}
