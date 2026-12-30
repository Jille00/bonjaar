package com.jillevdt.bonjaar

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.io.File
import java.io.FileNotFoundException
import java.security.KeyStore
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec
import kotlinx.serialization.KSerializer

/**
 * Encrypts what stays on this phone. The master key lives in the Android Keystore and never leaves it.
 * Every file gets a new key of its own, because the Keystore is slow with large files.
 */
object Vault {
    /** The file can never be read again, for example because its key is gone. */
    class DamagedException(cause: Throwable? = null) : Exception(cause)

    private const val ALIAS = "bonjaar"
    private const val STORE = "AndroidKeyStore"
    private const val ALGORITHM = "AES/GCM/NoPadding"
    private const val NONCE = 12
    private const val TAG = 16
    private const val KEY = 32
    private const val HEADER = NONCE + KEY + TAG

    private fun savedKey(): SecretKey? =
        KeyStore.getInstance(STORE).apply { load(null) }.getKey(ALIAS, null) as SecretKey?

    private fun masterKey(): SecretKey = savedKey() ?: KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE).run {
        init(
            KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(KEY * 8)
                .build(),
        )
        generateKey()
    }

    private fun seal(data: ByteArray, key: SecretKey): ByteArray =
        Cipher.getInstance(ALGORITHM).run {
            init(Cipher.ENCRYPT_MODE, key)
            iv + doFinal(data)
        }

    private fun open(data: ByteArray, from: Int, until: Int, key: SecretKey): ByteArray =
        Cipher.getInstance(ALGORITHM).run {
            init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(TAG * 8, data, from, NONCE))
            doFinal(data, from + NONCE, until - from - NONCE)
        }

    /** Replaces the file in one go, so that a crash leaves the old one. */
    @Synchronized
    fun write(file: File, data: ByteArray) {
        val key = KeyGenerator.getInstance("AES").run {
            init(KEY * 8)
            generateKey()
        }
        val sealed = seal(key.encoded, masterKey()) to seal(data, key)
        val atomic = AtomicFile(file)
        val stream = atomic.startWrite()
        try {
            stream.write(sealed.first)
            stream.write(sealed.second)
            atomic.finishWrite(stream)
        } catch (error: Exception) {
            atomic.failWrite(stream)
            throw error
        }
    }

    /** Returns null when there is no file. Other errors than DamagedException may pass, so try those again later. */
    @Synchronized
    fun read(file: File): ByteArray? {
        val data = try {
            AtomicFile(file).readFully()
        } catch (error: FileNotFoundException) {
            // Also thrown when the file is there but can't be opened.
            if (file.exists()) throw error
            return null
        }
        if (data.size < HEADER + NONCE + TAG) throw DamagedException()
        val master = savedKey() ?: throw DamagedException()
        return try {
            open(data, HEADER, data.size, SecretKeySpec(open(data, 0, HEADER, master), "AES"))
        } catch (error: AEADBadTagException) {
            throw DamagedException(error)
        } catch (error: KeyPermanentlyInvalidatedException) {
            throw DamagedException(error)
        }
    }
}

/** Something secret that stays on this phone, such as a key that can change what people shared. */
class Secret<Value : Any>(name: String, private val serializer: KSerializer<Value>) {
    class Unreadable : Exception("Je gegevens op deze telefoon zijn nu niet te lezen. Probeer het zo opnieuw.")

    private val file = File(BonjaarApp.instance.noBackupFilesDir, "$name.secret")
    private var isRead = false
    var value: Value? by mutableStateOf(null)
        private set

    init {
        try {
            read()
        } catch (_: Unreadable) {
            // The next read tries again.
        }
    }

    /** Throws when there may be a value that we can't see now, so that a new key never replaces it. */
    fun read() {
        if (isRead) return
        value = try {
            Vault.read(file)?.let { json.decodeFromString(serializer, it.decodeToString()) }
        } catch (_: Vault.DamagedException) {
            null
        } catch (_: IllegalArgumentException) {
            null
        } catch (_: Exception) {
            throw Unreadable()
        }
        isRead = true
    }

    fun save(new: Value?) {
        read()
        if (new == null) AtomicFile(file).delete()
        else Vault.write(file, json.encodeToString(serializer, new).encodeToByteArray())
        value = new
    }
}
