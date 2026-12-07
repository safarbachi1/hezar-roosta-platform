package ir.hezarroosta.field

import ir.hezarroosta.field.domain.IdempotencyKeyGenerator
import ir.hezarroosta.field.domain.SyncEvent
import ir.hezarroosta.field.domain.SyncStateMachine
import ir.hezarroosta.field.data.local.FieldReportDraftEntity
import ir.hezarroosta.field.data.local.SyncStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class IdempotencyAndUuidTest {

    private val uuidV4Regex = Regex(
        "^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$",
        RegexOption.IGNORE_CASE
    )

    @Test
    fun `newUuidV4 generates valid RFC 4122 version 4 UUIDs`() {
        val generated = (1..25).map { IdempotencyKeyGenerator.newUuidV4() }
        generated.forEach { uuid ->
            assertTrue("Expected valid UUID v4 but got $uuid", uuidV4Regex.matches(uuid))
        }
        assertEquals("All generated UUIDs must be unique", 25, generated.toSet().size)
    }

    @Test
    fun `clientUuid and idempotencyKey remain identical across transient failure retries`() {
        val clientUuid = IdempotencyKeyGenerator.newUuidV4()
        val idempotencyKey = IdempotencyKeyGenerator.newUuidV4()
        assertNotEquals(clientUuid, idempotencyKey)

        val initial = FieldReportDraftEntity(
            clientUuid = clientUuid,
            projectId = 201L,
            villageId = 101L,
            physicalProgress = 42.0,
            financialSpent = 500_000_000L,
            notes = "گزارش آزمایشی مزرعه",
            gpsLat = 35.12,
            gpsLng = 46.41,
            photoLocalPath = null,
            capturedAt = "2026-12-07T08:00:00Z",
            expectedVersion = 2,
            syncStatus = SyncStatus.PENDING,
            idempotencyKey = idempotencyKey
        )

        val syncing = SyncStateMachine.transition(initial, SyncEvent.BeginUpload)
        val retried = SyncStateMachine.transition(syncing, SyncEvent.TransientFailure("Timeout"))

        assertEquals(SyncStatus.PENDING, retried.syncStatus)
        assertEquals(1, retried.retryCount)
        assertEquals(clientUuid, retried.clientUuid)
        assertEquals(idempotencyKey, retried.idempotencyKey)
    }
}
