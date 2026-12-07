package ir.hezarroosta.field

import ir.hezarroosta.field.data.local.FieldReportDraftEntity
import ir.hezarroosta.field.data.local.SyncStatus
import ir.hezarroosta.field.domain.SyncEvent
import ir.hezarroosta.field.domain.SyncStateMachine
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SyncStateMachineTest {

    private fun baseDraft(status: SyncStatus = SyncStatus.PENDING) = FieldReportDraftEntity(
        clientUuid = "550e8400-e29b-41d4-a716-446655440010",
        projectId = 10L,
        villageId = 20L,
        physicalProgress = 35.0,
        financialSpent = 100_000L,
        notes = "تست ماشین وضعیت",
        gpsLat = 35.0,
        gpsLng = 51.0,
        photoLocalPath = null,
        capturedAt = "2026-12-07T08:00:00Z",
        expectedVersion = 1,
        syncStatus = status,
        idempotencyKey = "550e8400-e29b-41d4-a716-446655440011"
    )

    @Test
    fun `happy path transitions PENDING to SYNCING to SYNCED`() {
        val syncing = SyncStateMachine.transition(baseDraft(), SyncEvent.BeginUpload)
        assertEquals(SyncStatus.SYNCING, syncing.syncStatus)

        val synced = SyncStateMachine.transition(syncing, SyncEvent.ServerSynced(serverReportId = 77L, newVersion = 2))
        assertEquals(SyncStatus.SYNCED, synced.syncStatus)
        assertEquals(77L, synced.serverReportId)
        assertEquals(2, synced.serverVersionAfterSync)
    }

    @Test
    fun `transient failures escalate to FAILED after MAX_RETRY_COUNT`() {
        var current = baseDraft()
        repeat(SyncStateMachine.MAX_RETRY_COUNT - 1) { attempt ->
            current = SyncStateMachine.transition(current, SyncEvent.BeginUpload)
            current = SyncStateMachine.transition(current, SyncEvent.TransientFailure("Network timeout #$attempt"))
            assertEquals(SyncStatus.PENDING, current.syncStatus)
            assertEquals(attempt + 1, current.retryCount)
        }

        current = SyncStateMachine.transition(current, SyncEvent.BeginUpload)
        current = SyncStateMachine.transition(current, SyncEvent.TransientFailure("Final timeout"))
        assertEquals(SyncStatus.FAILED, current.syncStatus)
        assertEquals(SyncStateMachine.MAX_RETRY_COUNT, current.retryCount)

        val retried = SyncStateMachine.transition(current, SyncEvent.ManualRetry)
        assertEquals(SyncStatus.PENDING, retried.syncStatus)
        assertEquals(0, retried.retryCount)
    }

    @Test
    fun `conflict can transition back to PENDING only with newer version and idempotency key`() {
        val syncing = SyncStateMachine.transition(baseDraft(), SyncEvent.BeginUpload)
        val conflicted = SyncStateMachine.transition(syncing, SyncEvent.ServerConflict("Version mismatch"))
        assertEquals(SyncStatus.CONFLICT, conflicted.syncStatus)

        val requeued = SyncStateMachine.transition(
            conflicted,
            SyncEvent.ResolveConflictForRetry(
                newExpectedVersion = 4,
                newIdempotencyKey = "550e8400-e29b-41d4-a716-446655440999"
            )
        )
        assertEquals(SyncStatus.PENDING, requeued.syncStatus)
        assertEquals(4, requeued.expectedVersion)
        assertEquals("550e8400-e29b-41d4-a716-446655440999", requeued.idempotencyKey)
    }

    @Test(expected = IllegalStateException::class)
    fun `terminal SYNCED status rejects transition to SYNCING`() {
        val synced = baseDraft(SyncStatus.SYNCED)
        SyncStateMachine.transition(synced, SyncEvent.BeginUpload)
    }

    @Test
    fun `canTransition enforces state graph invariants`() {
        assertTrue(SyncStateMachine.canTransition(SyncStatus.PENDING, SyncStatus.SYNCING))
        assertFalse(SyncStateMachine.canTransition(SyncStatus.PENDING, SyncStatus.SYNCED))
        assertFalse(SyncStateMachine.canTransition(SyncStatus.CONFLICT, SyncStatus.SYNCED))
        assertFalse(SyncStateMachine.canTransition(SyncStatus.SYNCED, SyncStatus.CONFLICT))
    }
}
