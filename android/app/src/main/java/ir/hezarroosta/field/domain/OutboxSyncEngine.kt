package ir.hezarroosta.field.domain

import ir.hezarroosta.field.data.local.FieldReportDraftDao
import ir.hezarroosta.field.data.local.FieldReportDraftEntity
import ir.hezarroosta.field.data.local.ProjectDao
import ir.hezarroosta.field.data.local.SyncAuditDao
import ir.hezarroosta.field.data.local.SyncAuditEntity
import ir.hezarroosta.field.data.local.SyncConflictDao
import ir.hezarroosta.field.data.local.SyncConflictEntity
import ir.hezarroosta.field.data.local.SyncStatus
import ir.hezarroosta.field.data.remote.HezarRoostaApi
import ir.hezarroosta.field.data.remote.OkHttpHezarRoostaApi
import ir.hezarroosta.field.data.remote.ReportPayloadDto
import ir.hezarroosta.field.data.remote.SyncConflictItemDto
import ir.hezarroosta.field.data.remote.SyncPushApiOutcome
import ir.hezarroosta.field.data.remote.SyncPushItemDto
import ir.hezarroosta.field.data.remote.SyncPushRequestDto
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.IOException
import java.time.Instant

sealed class OutboxSyncResult {
    data class Completed(
        val syncedCount: Int,
        val duplicateIgnoredCount: Int,
        val conflictCount: Int,
        val failedCount: Int
    ) : OutboxSyncResult()

    data class RetryNeeded(val reason: String) : OutboxSyncResult()
}

/**
 * Coordinates transactional offline outbox synchronization:
 * - Preserves `client_uuid` and `Idempotency-Key` across retries
 * - Treats `duplicate_ignored` idempotently as `SYNCED`
 * - Preserves local data non-destructively in `CONFLICT` + `sync_conflicts` on version mismatch or HTTP 409
 */
class OutboxSyncEngine(
    private val draftDao: FieldReportDraftDao,
    private val projectDao: ProjectDao,
    private val conflictDao: SyncConflictDao,
    private val auditDao: SyncAuditDao,
    private val api: HezarRoostaApi,
    private val json: Json = OkHttpHezarRoostaApi.defaultJson,
    private val clock: () -> String = { Instant.now().toString() }
) {

    suspend fun syncPendingOutbox(): OutboxSyncResult {
        val pending = draftDao.getByStatuses(listOf(SyncStatus.PENDING))
        if (pending.isEmpty()) {
            return OutboxSyncResult.Completed(0, 0, 0, 0)
        }

        // Send batch per distinct idempotencyKey or single batch key; each item carries its own client_uuid,
        // while each draft keeps its stable idempotencyKey across retries.
        var syncedCount = 0
        var duplicateCount = 0
        var conflictCount = 0
        var failedCount = 0
        var shouldRetryWorker = false
        var retryReason = ""

        for (draft in pending) {
            val syncingDraft = SyncStateMachine.transition(draft, SyncEvent.BeginUpload)
            draftDao.update(syncingDraft)
            auditDao.insert(
                SyncAuditEntity(
                    clientUuid = syncingDraft.clientUuid,
                    eventType = "SYNC_STARTED",
                    idempotencyKey = syncingDraft.idempotencyKey,
                    details = "شروع ارسال گزارش پروژه ${syncingDraft.projectId} (نسخه ${syncingDraft.expectedVersion})",
                    createdAt = clock()
                )
            )

            val pushItem = toPushItemDto(syncingDraft)
            val request = SyncPushRequestDto(items = listOf(pushItem))

            val outcome = try {
                api.pushSyncBatch(
                    idempotencyKey = syncingDraft.idempotencyKey,
                    request = request
                )
            } catch (io: IOException) {
                val updated = SyncStateMachine.transition(
                    syncingDraft,
                    SyncEvent.TransientFailure(io.message ?: "خطای شبکه هنگام همگام‌سازی")
                )
                draftDao.update(updated)
                auditDao.insert(
                    SyncAuditEntity(
                        clientUuid = updated.clientUuid,
                        eventType = if (updated.syncStatus == SyncStatus.FAILED) "FAILED" else "RETRY_SCHEDULED",
                        idempotencyKey = updated.idempotencyKey,
                        details = updated.lastError ?: "خطای شبکه",
                        createdAt = clock()
                    )
                )
                if (updated.syncStatus == SyncStatus.PENDING) {
                    shouldRetryWorker = true
                    retryReason = updated.lastError ?: "Network error"
                } else {
                    failedCount++
                }
                continue
            }

            when (outcome) {
                is SyncPushApiOutcome.Success -> {
                    val data = outcome.data
                    val syncedAck = data.synced.firstOrNull { it.clientUuid == syncingDraft.clientUuid }
                    val isDuplicate = syncingDraft.clientUuid in data.duplicateIgnored
                    val serverConflict = data.conflicts.firstOrNull { it.clientUuid == syncingDraft.clientUuid }

                    when {
                        syncedAck != null -> {
                            val updated = SyncStateMachine.transition(
                                syncingDraft,
                                SyncEvent.ServerSynced(
                                    serverReportId = syncedAck.serverReportId,
                                    newVersion = syncedAck.newVersion
                                )
                            )
                            draftDao.update(updated)
                            projectDao.updateProgressAndVersion(
                                projectId = updated.projectId,
                                newVersion = syncedAck.newVersion,
                                progressPct = updated.physicalProgress,
                                spentRials = updated.financialSpent,
                                updatedAt = clock()
                            )
                            auditDao.insert(
                                SyncAuditEntity(
                                    clientUuid = updated.clientUuid,
                                    eventType = "SYNCED",
                                    idempotencyKey = updated.idempotencyKey,
                                    details = "همگام‌سازی موفق (نسخه سرور: ${syncedAck.newVersion})",
                                    createdAt = clock()
                                )
                            )
                            syncedCount++
                        }

                        isDuplicate -> {
                            val updated = SyncStateMachine.transition(
                                syncingDraft,
                                SyncEvent.ServerDuplicateIgnored
                            )
                            draftDao.update(updated)
                            auditDao.insert(
                                SyncAuditEntity(
                                    clientUuid = updated.clientUuid,
                                    eventType = "DUPLICATE_IGNORED",
                                    idempotencyKey = updated.idempotencyKey,
                                    details = "درخواست تکراری توسط سرور با Idempotency-Key نادیده گرفته شد",
                                    createdAt = clock()
                                )
                            )
                            duplicateCount++
                        }

                        serverConflict != null -> {
                            recordConflict(syncingDraft, pushItem, serverConflict)
                            conflictCount++
                        }

                        else -> {
                            val updated = SyncStateMachine.transition(
                                syncingDraft,
                                SyncEvent.TransientFailure("پاسخ سرور فاقد وضعیت رکورد ${syncingDraft.clientUuid} بود")
                            )
                            draftDao.update(updated)
                            if (updated.syncStatus == SyncStatus.PENDING) {
                                shouldRetryWorker = true
                                retryReason = updated.lastError.orEmpty()
                            } else {
                                failedCount++
                            }
                        }
                    }
                }

                is SyncPushApiOutcome.ConflictHttp409 -> {
                    val dto = outcome.conflicts.firstOrNull { it.clientUuid == syncingDraft.clientUuid }
                        ?: SyncConflictItemDto(
                            clientUuid = syncingDraft.clientUuid,
                            entityType = "field_report",
                            entityId = syncingDraft.projectId,
                            expectedVersion = syncingDraft.expectedVersion,
                            serverVersion = syncingDraft.expectedVersion + 1,
                            reason = outcome.message,
                            serverPayload = null
                        )
                    recordConflict(syncingDraft, pushItem, dto)
                    conflictCount++
                }

                is SyncPushApiOutcome.HttpError -> {
                    val event = if (outcome.retryable) {
                        SyncEvent.TransientFailure("${outcome.errorCode}: ${outcome.message}")
                    } else {
                        SyncEvent.FatalFailure("${outcome.errorCode}: ${outcome.message}")
                    }
                    val updated = SyncStateMachine.transition(syncingDraft, event)
                    draftDao.update(updated)
                    auditDao.insert(
                        SyncAuditEntity(
                            clientUuid = updated.clientUuid,
                            eventType = if (updated.syncStatus == SyncStatus.FAILED) "FAILED" else "RETRY_SCHEDULED",
                            idempotencyKey = updated.idempotencyKey,
                            details = updated.lastError ?: outcome.message,
                            createdAt = clock()
                        )
                    )
                    if (updated.syncStatus == SyncStatus.PENDING) {
                        shouldRetryWorker = true
                        retryReason = outcome.message
                    } else {
                        failedCount++
                    }
                }
            }
        }

        return if (shouldRetryWorker) {
            OutboxSyncResult.RetryNeeded(retryReason)
        } else {
            OutboxSyncResult.Completed(
                syncedCount = syncedCount,
                duplicateIgnoredCount = duplicateCount,
                conflictCount = conflictCount,
                failedCount = failedCount
            )
        }
    }

    private suspend fun recordConflict(
        syncingDraft: FieldReportDraftEntity,
        pushItem: SyncPushItemDto,
        conflictDto: SyncConflictItemDto
    ) {
        val conflictedDraft = SyncStateMachine.transition(
            syncingDraft,
            SyncEvent.ServerConflict(conflictDto.reason)
        )
        draftDao.update(conflictedDraft)

        val localJson = json.encodeToString(pushItem.payload)
        val serverJson = conflictDto.serverPayload?.toString() ?: "{}"

        conflictDao.insert(
            SyncConflictEntity(
                clientUuid = conflictedDraft.clientUuid,
                entityType = conflictDto.entityType,
                entityId = conflictDto.entityId,
                localPayloadJson = localJson,
                serverPayloadJson = serverJson,
                expectedVersion = conflictDto.expectedVersion,
                serverVersion = conflictDto.serverVersion,
                conflictReason = conflictDto.reason,
                resolutionStatus = "OPEN",
                detectedAt = clock()
            )
        )

        auditDao.insert(
            SyncAuditEntity(
                clientUuid = conflictedDraft.clientUuid,
                eventType = "CONFLICT_DETECTED",
                idempotencyKey = conflictedDraft.idempotencyKey,
                details = "تعارض نسخه: انتظار ${conflictDto.expectedVersion} در برابر سرور ${conflictDto.serverVersion} (${conflictDto.reason})",
                createdAt = clock()
            )
        )
    }

    private fun toPushItemDto(draft: FieldReportDraftEntity): SyncPushItemDto {
        return SyncPushItemDto(
            clientUuid = draft.clientUuid,
            entityType = "field_report",
            expectedVersion = draft.expectedVersion,
            payload = ReportPayloadDto(
                projectId = draft.projectId,
                villageId = draft.villageId,
                milestoneId = draft.milestoneId,
                physicalProgress = draft.physicalProgress,
                financialSpent = draft.financialSpent,
                notes = draft.notes,
                photoSha256 = draft.photoSha256
            ),
            gpsLat = draft.gpsLat,
            gpsLng = draft.gpsLng,
            capturedAt = draft.capturedAt
        )
    }
}
