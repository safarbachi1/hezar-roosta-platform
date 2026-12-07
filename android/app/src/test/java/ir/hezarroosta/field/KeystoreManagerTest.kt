package ir.hezarroosta.field

import ir.hezarroosta.field.security.CachedAuthSession
import ir.hezarroosta.field.security.InMemoryAesGcmCryptoEngine
import ir.hezarroosta.field.security.InMemorySecretStorage
import ir.hezarroosta.field.security.KeystoreManager
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class KeystoreManagerTest {

    @Test
    fun `auth token and session are encrypted at rest and decrypted cleanly`() {
        val storage = InMemorySecretStorage()
        val manager = KeystoreManager(
            cryptoEngine = InMemoryAesGcmCryptoEngine(),
            secretStorage = storage
        )

        val session = CachedAuthSession(
            token = "sanctum-secret-token-xyz-123",
            userId = 42L,
            username = "officer@hezarroosta.ir",
            fullName = "مهندس رضایی",
            role = "supervisor",
            mfaVerified = true,
            lastLoginAt = "2026-12-07T07:50:00Z"
        )

        manager.saveAuthSession(session)

        val rawStoredToken = storage.getString("sealed_auth_token")
        assertNotNull(rawStoredToken)
        assertNotEquals(session.token, rawStoredToken)
        assertFalse(rawStoredToken!!.contains("sanctum-secret-token"))

        assertEquals(session.token, manager.getAuthToken())
        assertEquals(session, manager.getCachedSession())
        assertTrue(manager.isOfflineSessionAvailable())

        manager.clearSession()
        assertNull(manager.getAuthToken())
        assertFalse(manager.isOfflineSessionAvailable())
    }

    @Test
    fun `database passphrase is 256-bit and persists across calls`() {
        val storage = InMemorySecretStorage()
        val manager = KeystoreManager(
            cryptoEngine = InMemoryAesGcmCryptoEngine(),
            secretStorage = storage
        )

        val first = manager.getOrCreateDatabasePassphrase()
        val second = manager.getOrCreateDatabasePassphrase()

        assertEquals(32, first.size)
        assertArrayEquals(first, second)
    }
}
