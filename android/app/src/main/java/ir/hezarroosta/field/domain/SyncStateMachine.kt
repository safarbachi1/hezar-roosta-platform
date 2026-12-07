package ir.hezarroosta.field.domain

import ir.hezarroosta.field.data.local.FieldReportDraftEntity
import ir.hezarroosta.field.data.local.SyncStatus
import java.util.UUID

sealed class SyncEvent {
    data object BeginUpload : SyncEvent()
    data class ServerSynced(val serverReportId: Long?, val newVersion: Int) : SyncEvent()
    data object ServerDuplicateIgnored : SyncEvent()
    data class ServerConflict(val reason: String) : SyncEvent()
    data class TransientFailure(val errorMessage: String) : SyncEvent()
    data class FatalFailure(val errorMessage: String) : SyncEvent()
    data object ManualRetry : SyncEvent()
    data class ResolveConflictForRetry(val newExpectedVersion: Int, val newIdempotencyKey: String) : SyncEvent()
}

/**
 * Deterministic state machine enforcing safe, non-destructive offline outbox transitions.
 * `SYNCED` is terminal; `CONFLICT` never overwrites local user input and only returns to `PENDING`
 * when explicitly resolved with an updated `expectedVersion` and fresh `idempotencyKey`.
 */
object SyncStateMachine {

    const val MAX_RETRY_COUNT = 5

    private val allowedTransitions: Map<SyncStatus, Set<SyncStatus>> = mapOf(
        SyncStatus.PENDING to setOf(SyncStatus.SYNCING),
        SyncStatus.SYNCING to setOf(
            SyncStatus.SYNCED,
            SyncStatus.CONFLICT,
            SyncStatus.PENDING,
            SyncStatus.FAILED
        ),
        SyncStatus.FAILED to setOf(SyncStatus.PENDING),
        SyncStatus.CONFLICT to setOf(SyncStatus.PENDING),
        SyncStatus.SYNCED to emptySet()
    )

    fun canTransition(from: SyncStatus, to: SyncStatus): Boolean {
        return allowedTransitions[from]?.contains(to) == true
    }

    fun transition(draft: FieldReportDraftEntity, event: SyncEvent): FieldReportDraftEntity {
        return when (event) {
            is SyncEvent.BeginUpload -> {
                requireTransition(draft.syncStatus, SyncStatus.SYNCING)
                draft.copy(
                    syncStatus = SyncStatus.SYNCING,
                    lastError = null
                )
            }

            is SyncEvent.ServerSynced -> {
                requireTransition(draft.syncStatus, SyncStatus.SYNCED)
                draft.copy(
                    syncStatus = SyncStatus.SYNCED,
                    serverReportId = event.serverReportId ?: draft.serverReportId,
                    serverVersionAfterSync = event.newVersion,
                    lastError = null
                )
            }

            is SyncEvent.ServerDuplicateIgnored -> {
                requireTransition(draft.syncStatus, SyncStatus.SYNCED)
                draft.copy(
                    syncStatus = SyncStatus.SYNCED,
                    lastError = null
                )
            }

            is SyncEvent.ServerConflict -> {
                requireTransition(draft.syncStatus, SyncStatus.CONFLICT)
                // Preserves physicalProgress, financialSpent, notes, gps, and photoLocalPath intact.
                draft.copy(
                    syncStatus = SyncStatus.CONFLICT,
                    lastError = event.reason
                )
            }

            is SyncEvent.TransientFailure -> {
                val nextRetry = draft.retryCount + 1
                val targetStatus = if (nextRetry >= MAX_RETRY_COUNT) {
                    SyncStatus.FAILED
                } else {
                    SyncStatus.PENDING
                }
                requireTransition(draft.syncStatus, targetStatus)
                draft.copy(
                    syncStatus = targetStatus,
                    retryCount = nextRetry,
                    lastError = event.errorMessage
                )
            }

            is SyncEvent.FatalFailure -> {
                requireTransition(draft.syncStatus, SyncStatus.FAILED)
                draft.copy(
                    syncStatus = SyncStatus.FAILED,
                    retryCount = draft.retryCount + 1,
                    lastError = event.errorMessage
                )
            }

            is SyncEvent.ManualRetry -> {
                requireTransition(draft.syncStatus, SyncStatus.PENDING)
                draft.copy(
                    syncStatus = SyncStatus.PENDING,
                    retryCount = 0,
                    lastError = null
                )
            }

            is SyncEvent.ResolveConflictForRetry -> {
                requireTransition(draft.syncStatus, SyncStatus.PENDING)
                require(event.newExpectedVersion > draft.expectedVersion) {
                    "New expectedVersion (${event.newExpectedVersion}) must exceed previous (${draft.expectedVersion})"
                }
                draft.copy(
                    syncStatus = SyncStatus.PENDING,
                    expectedVersion = event.newExpectedVersion,
                    idempotencyKey = event.newIdempotencyKey,
                    retryCount = 0,
                    lastError = null
                )
            }
        }
    }

    private fun requireTransition(from: SyncStatus, to: SyncStatus) {
        if (!canTransition(from, to)) {
            throw IllegalStateException("Illegal outbox state transition: $from -> $to")
        }
    }
}

/**
 * Generates RFC 4122 UUID v4 identifiers for outbox `client_uuid` and `Idempotency-Key` headers.
 */
object IdempotencyKeyGenerator {
    fun newUuidV4(): String = UUID.randomUUID().toString()
}
