package ir.hezarroosta.field

import ir.hezarroosta.field.data.local.FieldReportDraftDao
import ir.hezarroosta.field.data.local.FieldReportDraftEntity
import ir.hezarroosta.field.data.local.ProjectDao
import ir.hezarroosta.field.data.local.ProjectEntity
import ir.hezarroosta.field.data.local.SyncAuditDao
import ir.hezarroosta.field.data.local.SyncAuditEntity
import ir.hezarroosta.field.data.local.SyncConflictDao
import ir.hezarroosta.field.data.local.SyncConflictEntity
import ir.hezarroosta.field.data.local.SyncStatus
import ir.hezarroosta.field.data.remote.BootstrapDataDto
import ir.hezarroosta.field.data.remote.HezarRoostaApi
import ir.hezarroosta.field.data.remote.LoginDataDto
import ir.hezarroosta.field.data.remote.LoginRequestDto
import ir.hezarroosta.field.data.remote.ResolveConflictRequestDto
import ir.hezarroosta.field.data.remote.SyncConflictItemDto
import ir.hezarroosta.field.data.remote.SyncPushApiOutcome
import ir.hezarroosta.field.data.remote.SyncPushDataDto
import ir.hezarroosta.field.data.remote.SyncPushRequestDto
import ir.hezarroosta.field.data.remote.SyncedItemAckDto
import ir.hezarroosta.field.domain.OutboxSyncEngine
import ir.hezarroosta.field.domain.OutboxSyncResult
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ConflictPreservationTest {

    @Test
    fun `server 409 conflict marks record CONFLICT and preserves local data without overwriting`() = runTest {
        val draftDao = FakeDraftDao()
        val projectDao = FakeProjectDao()
        val conflictDao = FakeConflictDao()
        val auditDao = FakeAuditDao()

        val clientUuid = "550e8400-e29b-41d4-a716-446655440001"
        val idempotencyKey = "550e8400-e29b-41d4-a716-446655440002"
        val originalDraft = FieldReportDraftEntity(
            clientUuid = clientUuid,
            projectId = 201L,
            villageId = 101L,
            physicalProgress = 68.5,
            financialSpent = 950_000_000L,
            notes = "نصب سیستم آبیاری بخش شرقی با حضور دهیار",
            gpsLat = 35.0431,
            gpsLng = 46.3562,
            photoLocalPath = "/data/user/0/ir.hezarroosta.field/files/evidence/photo_1.jpg",
            photoSha256 = "abc123",
            capturedAt = "2026-12-07T09:15:00Z",
            expectedVersion = 3,
            syncStatus = SyncStatus.PENDING,
            idempotencyKey = idempotencyKey
        )
        draftDao.upsert(originalDraft)

        val serverPayload = buildJsonObject {
            put("physical_progress", 60.0)
            put("financial_spent", 800_000_000L)
            put("notes", "گزارش قبلی ناظر")
        }

        val fakeApi = object : FakeApi() {
            override suspend fun pushSyncBatch(
                idempotencyKey: String,
                request: SyncPushRequestDto
            ): SyncPushApiOutcome {
                assertEquals(originalDraft.idempotencyKey, idempotencyKey)
                return SyncPushApiOutcome.ConflictHttp409(
                    conflicts = listOf(
                        SyncConflictItemDto(
                            clientUuid = clientUuid,
                            entityType = "field_report",
                            entityId = 201L,
                            expectedVersion = 3,
                            serverVersion = 5,
                            reason = "نسخه رکورد پروژه روی سرور به ۵ تغییر یافته است",
                            serverPayload = serverPayload
                        )
                    ),
                    message = "تعارض نسخه"
                )
            }
        }

        val engine = OutboxSyncEngine(draftDao, projectDao, conflictDao, auditDao, fakeApi)
        val result = engine.syncPendingOutbox()

        assertTrue(result is OutboxSyncResult.Completed)
        assertEquals(1, (result as OutboxSyncResult.Completed).conflictCount)

        val storedDraft = draftDao.getByUuid(clientUuid)
        assertNotNull(storedDraft)
        assertEquals(SyncStatus.CONFLICT, storedDraft!!.syncStatus)
        // Crucial assertion: local user values MUST NOT be overwritten!
        assertEquals(68.5, storedDraft.physicalProgress, 0.0001)
        assertEquals(950_000_000L, storedDraft.financialSpent)
        assertEquals("نصب سیستم آبیاری بخش شرقی با حضور دهیار", storedDraft.notes)
        assertEquals(35.0431, storedDraft.gpsLat!!, 0.0001)
        assertEquals(46.3562, storedDraft.gpsLng!!, 0.0001)
        assertEquals("/data/user/0/ir.hezarroosta.field/files/evidence/photo_1.jpg", storedDraft.photoLocalPath)

        val openConflict = conflictDao.getOpenByClientUuid(clientUuid)
        assertNotNull(openConflict)
        assertEquals(3, openConflict!!.expectedVersion)
        assertEquals(5, openConflict.serverVersion)
        assertEquals("OPEN", openConflict.resolutionStatus)
        assertTrue(openConflict.localPayloadJson.contains("68.5"))
        assertTrue(openConflict.serverPayloadJson.contains("60.0"))
        assertTrue(auditDao.events.any { it.eventType == "CONFLICT_DETECTED" })
    }

    @Test
    fun `duplicate_ignored response marks record SYNCED idempotently`() = runTest {
        val draftDao = FakeDraftDao()
        val projectDao = FakeProjectDao()
        val conflictDao = FakeConflictDao()
        val auditDao = FakeAuditDao()

        val clientUuid = "550e8400-e29b-41d4-a716-446655440099"
        draftDao.upsert(
            FieldReportDraftEntity(
                clientUuid = clientUuid,
                projectId = 201L,
                villageId = 101L,
                physicalProgress = 50.0,
                financialSpent = 200_000_000L,
                notes = "گزارش تکراری",
                gpsLat = 35.1,
                gpsLng = 46.2,
                photoLocalPath = null,
                capturedAt = "2026-12-07T10:00:00Z",
                expectedVersion = 1,
                syncStatus = SyncStatus.PENDING,
                idempotencyKey = "550e8400-e29b-41d4-a716-446655440100"
            )
        )

        val fakeApi = object : FakeApi() {
            override suspend fun pushSyncBatch(
                idempotencyKey: String,
                request: SyncPushRequestDto
            ): SyncPushApiOutcome {
                return SyncPushApiOutcome.Success(
                    SyncPushDataDto(
                        synced = emptyList(),
                        duplicateIgnored = listOf(clientUuid),
                        conflicts = emptyList()
                    )
                )
            }
        }

        val engine = OutboxSyncEngine(draftDao, projectDao, conflictDao, auditDao, fakeApi)
        val result = engine.syncPendingOutbox() as OutboxSyncResult.Completed

        assertEquals(1, result.duplicateIgnoredCount)
        assertEquals(SyncStatus.SYNCED, draftDao.getByUuid(clientUuid)!!.syncStatus)
        assertTrue(auditDao.events.any { it.eventType == "DUPLICATE_IGNORED" })
    }

    @Test
    fun `synced response updates draft to SYNCED and advances project version`() = runTest {
        val draftDao = FakeDraftDao()
        val projectDao = FakeProjectDao()
        val conflictDao = FakeConflictDao()
        val auditDao = FakeAuditDao()

        projectDao.upsertAll(
            listOf(
                ProjectEntity(
                    id = 201L,
                    villageId = 101L,
                    companyId = 1L,
                    companyName = "شرکت نمونه",
                    title = "پروژه آزمایشی",
                    sector = "کشاورزی",
                    status = "in_progress",
                    physicalProgressPct = 40.0,
                    allocatedBudgetRials = 1_000_000_000L,
                    spentBudgetRials = 300_000_000L,
                    assignedRole = "executor",
                    recordVersion = 1,
                    updatedAt = "2026-12-07T07:00:00Z"
                )
            )
        )

        val clientUuid = "550e8400-e29b-41d4-a716-446655440200"
        draftDao.upsert(
            FieldReportDraftEntity(
                clientUuid = clientUuid,
                projectId = 201L,
                villageId = 101L,
                physicalProgress = 55.0,
                financialSpent = 450_000_000L,
                notes = "پیشرفت فاز دوم",
                gpsLat = 35.1,
                gpsLng = 46.2,
                photoLocalPath = null,
                capturedAt = "2026-12-07T10:00:00Z",
                expectedVersion = 1,
                syncStatus = SyncStatus.PENDING,
                idempotencyKey = "550e8400-e29b-41d4-a716-446655440201"
            )
        )

        val fakeApi = object : FakeApi() {
            override suspend fun pushSyncBatch(
                idempotencyKey: String,
                request: SyncPushRequestDto
            ): SyncPushApiOutcome {
                return SyncPushApiOutcome.Success(
                    SyncPushDataDto(
                        synced = listOf(SyncedItemAckDto(clientUuid, serverReportId = 88L, newVersion = 2)),
                        duplicateIgnored = emptyList(),
                        conflicts = emptyList()
                    )
                )
            }
        }

        val engine = OutboxSyncEngine(draftDao, projectDao, conflictDao, auditDao, fakeApi)
        val result = engine.syncPendingOutbox() as OutboxSyncResult.Completed

        assertEquals(1, result.syncedCount)
        val synced = draftDao.getByUuid(clientUuid)!!
        assertEquals(SyncStatus.SYNCED, synced.syncStatus)
        assertEquals(88L, synced.serverReportId)
        assertEquals(2, synced.serverVersionAfterSync)
        assertEquals(2, projectDao.getById(201L)!!.recordVersion)
    }

    private open class FakeApi : HezarRoostaApi {
        override suspend fun login(request: LoginRequestDto): Result<LoginDataDto> =
            Result.failure(UnsupportedOperationException())

        override suspend fun bootstrap(): Result<BootstrapDataDto> =
            Result.failure(UnsupportedOperationException())

        override suspend fun pushSyncBatch(
            idempotencyKey: String,
            request: SyncPushRequestDto
        ): SyncPushApiOutcome = throw UnsupportedOperationException()

        override suspend fun getConflicts(): Result<List<SyncConflictItemDto>> =
            Result.success(emptyList())

        override suspend fun resolveConflict(
            conflictId: Long,
            request: ResolveConflictRequestDto
        ): Result<Unit> = Result.success(Unit)
    }

    private class FakeDraftDao : FieldReportDraftDao {
        private val store = linkedMapOf<String, FieldReportDraftEntity>()
        private val flow = MutableStateFlow<List<FieldReportDraftEntity>>(emptyList())

        override fun observeAll(): Flow<List<FieldReportDraftEntity>> = flow
        override suspend fun getByStatuses(statuses: List<SyncStatus>): List<FieldReportDraftEntity> =
            store.values.filter { it.syncStatus in statuses }

        override suspend fun getByUuid(clientUuid: String): FieldReportDraftEntity? = store[clientUuid]

        override suspend fun upsert(draft: FieldReportDraftEntity) {
            store[draft.clientUuid] = draft
            flow.value = store.values.toList()
        }

        override suspend fun update(draft: FieldReportDraftEntity) {
            store[draft.clientUuid] = draft
            flow.value = store.values.toList()
        }

        override fun observePendingCount(): Flow<Int> =
            flow.map { list -> list.count { it.syncStatus in listOf(SyncStatus.PENDING, SyncStatus.SYNCING, SyncStatus.FAILED) } }

        override fun observeConflictCount(): Flow<Int> =
            flow.map { list -> list.count { it.syncStatus == SyncStatus.CONFLICT } }
    }

    private class FakeProjectDao : ProjectDao {
        private val store = linkedMapOf<Long, ProjectEntity>()
        private val flow = MutableStateFlow<List<ProjectEntity>>(emptyList())

        override fun observeAll(): Flow<List<ProjectEntity>> = flow
        override suspend fun getById(id: Long): ProjectEntity? = store[id]
        override suspend fun updateProgressAndVersion(
            projectId: Long,
            newVersion: Int,
            progressPct: Double,
            spentRials: Long,
            updatedAt: String
        ) {
            store[projectId]?.let { existing ->
                store[projectId] = existing.copy(
                    recordVersion = newVersion,
                    physicalProgressPct = progressPct,
                    spentBudgetRials = spentRials,
                    updatedAt = updatedAt
                )
            }
            flow.value = store.values.toList()
        }

        override suspend fun upsertAll(items: List<ProjectEntity>) {
            items.forEach { store[it.id] = it }
            flow.value = store.values.toList()
        }
    }

    private class FakeConflictDao : SyncConflictDao {
        private val store = mutableListOf<SyncConflictEntity>()
        private val flow = MutableStateFlow<List<SyncConflictEntity>>(emptyList())
        private var seq = 1L

        override fun observeAll(): Flow<List<SyncConflictEntity>> = flow
        override suspend fun getOpenByClientUuid(clientUuid: String): SyncConflictEntity? =
            store.firstOrNull { it.clientUuid == clientUuid && it.resolutionStatus == "OPEN" }

        override suspend fun insert(conflict: SyncConflictEntity): Long {
            val saved = if (conflict.id == 0L) conflict.copy(id = seq++) else conflict
            store.add(saved)
            flow.value = store.toList()
            return saved.id
        }

        override suspend fun updateResolutionStatus(conflictId: Long, status: String) {
            val idx = store.indexOfFirst { it.id == conflictId }
            if (idx >= 0) {
                store[idx] = store[idx].copy(resolutionStatus = status)
                flow.value = store.toList()
            }
        }
    }

    private class FakeAuditDao : SyncAuditDao {
        val events = mutableListOf<SyncAuditEntity>()
        private val flow = MutableStateFlow<List<SyncAuditEntity>>(emptyList())

        override fun observeRecent(): Flow<List<SyncAuditEntity>> = flow
        override suspend fun insert(audit: SyncAuditEntity): Long {
            val saved = audit.copy(id = (events.size + 1).toLong())
            events.add(saved)
            flow.value = events.toList()
            return saved.id
        }
    }
}
