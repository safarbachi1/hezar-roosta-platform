package ir.hezarroosta.field.security

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.security.KeyStore
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * Abstract AES-GCM crypto engine enabling hardware-backed Android Keystore in production
 * and deterministic software AES-GCM encryption in JVM unit tests.
 */
interface CryptoEngine {
    fun encrypt(keyAlias: String, plaintext: ByteArray): ByteArray
    fun decrypt(keyAlias: String, ivAndCiphertext: ByteArray): ByteArray
}

/**
 * Persistence abstraction for storing encrypted key-value payloads.
 */
interface SecretStorage {
    fun putString(key: String, value: String)
    fun getString(key: String): String?
    fun remove(key: String)
    fun clear()
}

/**
 * Production CryptoEngine backed by Android Keystore (`AES/GCM/NoPadding`, 256-bit key).
 */
class AndroidKeystoreCryptoEngine : CryptoEngine {

    private fun getOrCreateSecretKey(alias: String): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        val existing = keyStore.getKey(alias, null) as? SecretKey
        if (existing != null) return existing

        val keyGenerator = KeyGenerator.getInstance(
            KeyProperties.KEY_ALGORITHM_AES,
            ANDROID_KEYSTORE
        )
        val spec = KeyGenParameterSpec.Builder(
            alias,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(KEY_SIZE_BITS)
            .setRandomizedEncryptionRequired(true)
            .build()
        keyGenerator.init(spec)
        return keyGenerator.generateKey()
    }

    override fun encrypt(keyAlias: String, plaintext: ByteArray): ByteArray {
        val key = getOrCreateSecretKey(keyAlias)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, key)
        val iv = cipher.iv
        require(iv.size == GCM_IV_LENGTH_BYTES) { "Unexpected GCM IV length: ${iv.size}" }
        val ciphertext = cipher.doFinal(plaintext)
        return ByteArray(iv.size + ciphertext.size).apply {
            System.arraycopy(iv, 0, this, 0, iv.size)
            System.arraycopy(ciphertext, 0, this, iv.size, ciphertext.size)
        }
    }

    override fun decrypt(keyAlias: String, ivAndCiphertext: ByteArray): ByteArray {
        require(ivAndCiphertext.size > GCM_IV_LENGTH_BYTES) {
            "Corrupted encrypted payload"
        }
        val key = getOrCreateSecretKey(keyAlias)
        val iv = ivAndCiphertext.copyOfRange(0, GCM_IV_LENGTH_BYTES)
        val ciphertext = ivAndCiphertext.copyOfRange(GCM_IV_LENGTH_BYTES, ivAndCiphertext.size)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        val gcmSpec = GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv)
        cipher.init(Cipher.DECRYPT_MODE, key, gcmSpec)
        return cipher.doFinal(ciphertext)
    }

    companion object {
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
        private const val KEY_SIZE_BITS = 256
        private const val GCM_IV_LENGTH_BYTES = 12
        private const val GCM_TAG_LENGTH_BITS = 128
    }
}

/**
 * In-memory software AES/GCM/NoPadding CryptoEngine for JVM unit tests (no Android Keystore daemon required).
 */
class InMemoryAesGcmCryptoEngine(
    private val random: SecureRandom = SecureRandom()
) : CryptoEngine {
    private val keys = mutableMapOf<String, SecretKey>()

    private fun getOrCreateKey(alias: String): SecretKey =
        keys.getOrPut(alias) {
            val raw = ByteArray(32).also { random.nextBytes(it) }
            SecretKeySpec(raw, "AES")
        }

    override fun encrypt(keyAlias: String, plaintext: ByteArray): ByteArray {
        val key = getOrCreateKey(keyAlias)
        val iv = ByteArray(12).also { random.nextBytes(it) }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(128, iv))
        val ciphertext = cipher.doFinal(plaintext)
        return ByteArray(iv.size + ciphertext.size).apply {
            System.arraycopy(iv, 0, this, 0, iv.size)
            System.arraycopy(ciphertext, 0, this, iv.size, ciphertext.size)
        }
    }

    override fun decrypt(keyAlias: String, ivAndCiphertext: ByteArray): ByteArray {
        require(ivAndCiphertext.size > 12) { "Corrupted encrypted payload" }
        val key = getOrCreateKey(keyAlias)
        val iv = ivAndCiphertext.copyOfRange(0, 12)
        val ciphertext = ivAndCiphertext.copyOfRange(12, ivAndCiphertext.size)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, iv))
        return cipher.doFinal(ciphertext)
    }
}

class SharedPrefsSecretStorage(
    private val prefs: SharedPreferences
) : SecretStorage {
    override fun putString(key: String, value: String) {
        prefs.edit().putString(key, value).apply()
    }

    override fun getString(key: String): String? = prefs.getString(key, null)

    override fun remove(key: String) {
        prefs.edit().remove(key).apply()
    }

    override fun clear() {
        prefs.edit().clear().apply()
    }
}

class InMemorySecretStorage : SecretStorage {
    private val map = mutableMapOf<String, String>()
    override fun putString(key: String, value: String) {
        map[key] = value
    }

    override fun getString(key: String): String? = map[key]

    override fun remove(key: String) {
        map.remove(key)
    }

    override fun clear() {
        map.clear()
    }
}

data class CachedAuthSession(
    val token: String,
    val userId: Long,
    val username: String,
    val fullName: String,
    val role: String,
    val mfaVerified: Boolean,
    val lastLoginAt: String
)

/**
 * Protects sensitive field credentials (Sanctum bearer token, cached offline session metadata,
 * and Room/SQLCipher database passphrase) using Android Keystore AES/GCM/NoPadding.
 */
class KeystoreManager(
    private val cryptoEngine: CryptoEngine,
    private val secretStorage: SecretStorage,
    private val secureRandom: SecureRandom = SecureRandom()
) {

    fun saveAuthSession(session: CachedAuthSession) {
        encryptAndStore(TOKEN_ALIAS, KEY_AUTH_TOKEN, session.token.toByteArray(Charsets.UTF_8))
        val metadata = listOf(
            session.userId.toString(),
            session.username,
            session.fullName,
            session.role,
            session.mfaVerified.toString(),
            session.lastLoginAt
        ).joinToString(METADATA_DELIMITER)
        encryptAndStore(SESSION_ALIAS, KEY_SESSION_META, metadata.toByteArray(Charsets.UTF_8))
    }

    fun getAuthToken(): String? {
        val raw = decryptFromStore(TOKEN_ALIAS, KEY_AUTH_TOKEN) ?: return null
        return raw.toString(Charsets.UTF_8)
    }

    fun getCachedSession(): CachedAuthSession? {
        val token = getAuthToken() ?: return null
        val metaBytes = decryptFromStore(SESSION_ALIAS, KEY_SESSION_META) ?: return null
        val parts = metaBytes.toString(Charsets.UTF_8).split(METADATA_DELIMITER)
        if (parts.size < 6) return null
        return CachedAuthSession(
            token = token,
            userId = parts[0].toLongOrNull() ?: return null,
            username = parts[1],
            fullName = parts[2],
            role = parts[3],
            mfaVerified = parts[4].toBooleanStrictOrNull() ?: false,
            lastLoginAt = parts[5]
        )
    }

    fun isOfflineSessionAvailable(): Boolean = getCachedSession() != null

    fun clearSession() {
        secretStorage.remove(KEY_AUTH_TOKEN)
        secretStorage.remove(KEY_SESSION_META)
    }

    /**
     * Generates and seals a 256-bit (32-byte) database encryption passphrase under Android Keystore.
     * Callers should zero the returned ByteArray once passed to the SQLite/SQLCipher opener.
     */
    fun getOrCreateDatabasePassphrase(): ByteArray {
        val existing = decryptFromStore(DB_PASSPHRASE_ALIAS, KEY_DB_PASSPHRASE)
        if (existing != null && existing.size == DB_PASSPHRASE_LENGTH_BYTES) {
            return existing
        }
        val freshKey = ByteArray(DB_PASSPHRASE_LENGTH_BYTES).also { secureRandom.nextBytes(it) }
        encryptAndStore(DB_PASSPHRASE_ALIAS, KEY_DB_PASSPHRASE, freshKey)
        return freshKey.copyOf()
    }

    private fun encryptAndStore(alias: String, storageKey: String, plaintext: ByteArray) {
        val sealed = cryptoEngine.encrypt(alias, plaintext)
        val encoded = Base64.getEncoder().encodeToString(sealed)
        secretStorage.putString(storageKey, encoded)
    }

    private fun decryptFromStore(alias: String, storageKey: String): ByteArray? {
        val encoded = secretStorage.getString(storageKey) ?: return null
        val sealed = runCatching { Base64.getDecoder().decode(encoded) }.getOrNull() ?: return null
        return runCatching { cryptoEngine.decrypt(alias, sealed) }.getOrNull()
    }

    companion object {
        private const val PREFS_NAME = "hezar_roosta_encrypted_vault"
        private const val TOKEN_ALIAS = "hezar_roosta_auth_token_aes_gcm"
        private const val SESSION_ALIAS = "hezar_roosta_session_meta_aes_gcm"
        private const val DB_PASSPHRASE_ALIAS = "hezar_roosta_room_db_key_aes_gcm"
        private const val KEY_AUTH_TOKEN = "sealed_auth_token"
        private const val KEY_SESSION_META = "sealed_session_meta"
        private const val KEY_DB_PASSPHRASE = "sealed_db_passphrase"
        private const val METADATA_DELIMITER = "\u001F"
        private const val DB_PASSPHRASE_LENGTH_BYTES = 32

        fun create(context: Context): KeystoreManager {
            val prefs = context.applicationContext.getSharedPreferences(
                PREFS_NAME,
                Context.MODE_PRIVATE
            )
            return KeystoreManager(
                cryptoEngine = AndroidKeystoreCryptoEngine(),
                secretStorage = SharedPrefsSecretStorage(prefs)
            )
        }
    }
}
