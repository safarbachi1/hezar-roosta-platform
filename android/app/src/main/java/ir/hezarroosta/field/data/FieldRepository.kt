package ir.hezarroosta.field.data

import android.content.Context
import ir.hezarroosta.field.data.local.AppDatabase
import ir.hezarroosta.field.data.local.FieldReportDraftEntity
import ir.hezarroosta.field.data.local.MilestoneEntity
import ir.hezarroosta.field.data.local.ProjectEntity
import ir.hezarroosta.field.data.local.SyncAuditEntity
import ir.hezarroosta.field.data.local.SyncConflictEntity
import ir.hezarroosta.field.data.local.SyncStatus
import ir.hezarroosta.field.data.local.VillageEntity
import ir.hezarroosta.field.data.remote.HezarRoostaApi
import ir.hezarroosta.field.data.remote.LoginDataDto
import ir.hezarroosta.field.data.remote.LoginRequestDto
import ir.hezarroosta.field.data.remote.ResolveConflictRequestDto
import ir.hezarroosta.field.domain.FieldReportInput
import ir.hezarroosta.field.domain.FieldReportValidator
import ir.hezarroosta.field.domain.IdempotencyKeyGenerator
import ir.hezarroosta.field.domain.OutboxSyncEngine
import ir.hezarroosta.field.domain.OutboxSyncResult
import ir.hezarroosta.field.domain.SyncEvent
import ir.hezarroosta.field.domain.SyncStateMachine
import ir.hezarroosta.field.security.CachedAuthSession
import ir.hezarroosta.field.security.KeystoreManager
import ir.hezarroosta.field.sync.OutboxSyncWorker
import kotlinx.coroutines.flow.Flow
import java.time.Instant

sealed class SaveReportOutcome {
    data class Enqueued(val draft: FieldReportDraftEntity, val warnings: List<String>) : SaveReportOutcome()
    data class ValidationFailed(val errors: List<String>) : SaveReportOutcome()
}

class FieldRepository(
    private val appContext: Context,
    private val db: AppDatabase,
    private val api: HezarRoostaApi,
    private val keystoreManager: KeystoreManager,
    private val workEnqueuer: (Context) -> Unit = { OutboxSyncWorker.enqueueImmediateSync(it) }
) {
    private val villageDao = db.villageDao()
    private val projectDao = db.projectDao()
    private val milestoneDao = db.milestoneDao()
    private val draftDao = db.fieldReportDraftDao()
    private val conflictDao = db.syncConflictDao()
    private val auditDao = db.syncAuditDao()

    private val syncEngine = OutboxSyncEngine(
        draftDao = draftDao,
        projectDao = projectDao,
        conflictDao = conflictDao,
        auditDao = auditDao,
        api = api
    )

    fun observeVillages(): Flow<List<VillageEntity>> = villageDao.observeAll()
    fun observeProjects(): Flow<List<ProjectEntity>> = projectDao.observeAll()
    fun observeMilestones(): Flow<List<MilestoneEntity>> = milestoneDao.observeAll()
    fun observeDrafts(): Flow<List<FieldReportDraftEntity>> = draftDao.observeAll()
    fun observeConflicts(): Flow<List<SyncConflictEntity>> = conflictDao.observeAll()
    fun observeAuditHistory(): Flow<List<SyncAuditEntity>> = auditDao.observeRecent()
    fun observePendingCount(): Flow<Int> = draftDao.observePendingCount()
    fun observeConflictCount(): Flow<Int> = draftDao.observeConflictCount()

    fun getCachedSession(): CachedAuthSession? = keystoreManager.getCachedSession()

    suspend fun loginOnline(
        email: String,
        password: String,
        mfaCode: String?
    ): Result<LoginDataDto> {
        val result = api.login(
            LoginRequestDto(
                email = email.trim(),
                password = password,
                mfaCode = mfaCode?.trim()?.takeIf { it.isNotEmpty() }
            )
        )
        result.onSuccess { data ->
            val token = data.token
            val user = data.user
            if (!data.mfaRequired && !token.isNullOrBlank() && user != null) {
                keystoreManager.saveAuthSession(
                    CachedAuthSession(
                        token = token,
                        userId = user.id,
                        username = user.email,
                        fullName = user.name,
                        role = data.roles.firstOrNull() ?: "field_officer",
                        mfaVerified = true,
                        lastLoginAt = Instant.now().toString()
                    )
                )
            }
        }
        return result
    }

    suspend fun unlockOfflineSession(): Result<CachedAuthSession> {
        val session = keystoreManager.getCachedSession()
            ?: return Result.failure(IllegalStateException("نشست آفلاین رمزنگاری‌شده یافت نشد"))
        auditDao.insert(
            SyncAuditEntity(
                eventType = "OFFLINE_UNLOCK",
                details = "بازگشایی نشست آفلاین برای ${session.fullName} (${session.role})",
                createdAt = Instant.now().toString()
            )
        )
        return Result.success(session)
    }

    fun logout() {
        keystoreManager.clearSession()
    }

    suspend fun refreshBootstrap(): Result<Unit> {
        val result = api.bootstrap()
        result.onSuccess { dto ->
            val now = dto.serverTime.ifBlank { Instant.now().toString() }
            villageDao.upsertAll(
                dto.villages.map { v ->
                    VillageEntity(
                        id = v.id,
                        code = v.code,
                        name = v.name,
                        provinceName = v.provinceName,
                        countyName = v.countyName,
                        sector = v.sector,
                        population = v.population,
                        compositeScore = v.compositeScore,
                        latitude = v.latitude,
                        longitude = v.longitude,
                        dossierSummary = v.dossierSummary,
                        isDemo = v.isDemo || dto.isDemo,
                        recordVersion = v.recordVersion,
                        syncedAt = now
                    )
                }
            )
            projectDao.upsertAll(
                dto.projects.map { p ->
                    ProjectEntity(
                        id = p.id,
                        villageId = p.villageId,
                        companyId = p.companyId,
                        companyName = p.companyName,
                        title = p.title,
                        sector = p.sector,
                        status = p.status,
                        physicalProgressPct = p.physicalProgressPct,
                        allocatedBudgetRials = p.allocatedBudgetRials,
                        spentBudgetRials = p.spentBudgetRials,
                        assignedRole = p.assignedRole,
                        isDemo = p.isDemo || dto.isDemo,
                        recordVersion = p.recordVersion,
                        updatedAt = p.updatedAt.ifBlank { now }
                    )
                }
            )
            milestoneDao.upsertAll(
                dto.milestones.map { m ->
                    MilestoneEntity(
                        id = m.id,
                        projectId = m.projectId,
                        title = m.title,
                        sequenceOrder = m.sequenceOrder,
                        targetPct = m.targetPct,
                        actualPct = m.actualPct,
                        dueDate = m.dueDate,
                        status = m.status,
                        recordVersion = m.recordVersion
                    )
                }
            )
            auditDao.insert(
                SyncAuditEntity(
                    eventType = "BOOTSTRAP",
                    details = "دریافت ${dto.villages.size} روستا و ${dto.projects.size} پروژه از سرور",
                    createdAt = Instant.now().toString()
                )
            )
        }
        return result.map { Unit }
    }

    /**
     * Seeds labeled Demo records (`isDemo = true`) strictly for offline preview/testing when no live
     * backend is reachable, per AGENTS.md section 4.
     */
    suspend fun loadDemoSeedIfEmpty() {
        val now = Instant.now().toString()
        val demoVillages = listOf(
            VillageEntity(
                id = 101L,
                code = "V-KR-0101",
                name = "سراوک (داده آزمایشی)",
                provinceName = "کرمانشاه",
                countyName = "پاوه",
                sector = "کشاورزی",
                population = 1420,
                compositeScore = 86.4,
                latitude = 35.0431,
                longitude = 46.3562,
                dossierSummary = "ظرفیت باغداری دیم و قنات احیاپذیر — داده آزمایشی (Demo)",
                isDemo = true,
                recordVersion = 1,
                syncedAt = now
            ),
            VillageEntity(
                id = 102L,
                code = "V-GL-0102",
                name = "میانکاله شرقی (داده آزمایشی)",
                provinceName = "گلستان",
                countyName = "بندرگز",
                sector = "شیلات",
                population = 980,
                compositeScore = 82.1,
                latitude = 36.7745,
                longitude = 53.9491,
                dossierSummary = "استخر پرورش ماهی و زنجیره سرد محلی — داده آزمایشی (Demo)",
                isDemo = true,
                recordVersion = 1,
                syncedAt = now
            )
        )
        val demoProjects = listOf(
            ProjectEntity(
                id = 201L,
                villageId = 101L,
                companyId = 1L,
                companyName = "کشت و صنعت مردمی (Demo)",
                title = "سامانه آبیاری قطره‌ای باغات گردو",
                sector = "کشاورزی",
                status = "in_progress",
                physicalProgressPct = 45.0,
                allocatedBudgetRials = 3_200_000_000L,
                spentBudgetRials = 1_400_000_000L,
                assignedRole = "executor",
                isDemo = true,
                recordVersion = 3,
                updatedAt = now
            ),
            ProjectEntity(
                id = 202L,
                villageId = 102L,
                companyId = 3L,
                companyName = "آبزیان اقتصاد مردمی (Demo)",
                title = "احداث حوضچه تکثیر و بسته‌بندی سرد",
                sector = "شیلات",
                status = "in_progress",
                physicalProgressPct = 30.0,
                allocatedBudgetRials = 4_500_000_000L,
                spentBudgetRials = 1_100_000_000L,
                assignedRole = "supervisor",
                isDemo = true,
                recordVersion = 2,
                updatedAt = now
            )
        )
        val demoMilestones = listOf(
            MilestoneEntity(
                id = 301L,
                projectId = 201L,
                title = "لوله‌گذاری اصلی و فیلتراسیون",
                sequenceOrder = 1,
                targetPct = 40.0,
                actualPct = 40.0,
                dueDate = "1405-08-30",
                status = "completed",
                recordVersion = 1
            ),
            MilestoneEntity(
                id = 302L,
                projectId = 201L,
                title = "نصب قطره‌چکان‌ها و تست فشار",
                sequenceOrder = 2,
                targetPct = 80.0,
                actualPct = 45.0,
                dueDate = "1405-10-15",
                status = "in_progress",
                recordVersion = 1
            )
        )
        villageDao.upsertAll(demoVillages)
        projectDao.upsertAll(demoProjects)
        milestoneDao.upsertAll(demoMilestones)
    }

    suspend fun saveAndEnqueueFieldReport(
        projectId: Long,
        villageId: Long,
        milestoneId: Long?,
        physicalProgress: Double,
        financialSpent: Long,
        notes: String,
        gpsLat: Double?,
        gpsLng: Double?,
        gpsAccuracyMeters: Float?,
        photoLocalPath: String?,
        photoSha256: String?,
        clientUuidOverride: String? = null
    ): SaveReportOutcome {
        val validation = FieldReportValidator.validate(
            FieldReportInput(
                projectId = projectId,
                villageId = villageId,
                physicalProgress = physicalProgress,
                financialSpent = financialSpent,
                notes = notes,
                gpsLat = gpsLat,
                gpsLng = gpsLng
            )
        )
        if (!validation.isValid) {
            return SaveReportOutcome.ValidationFailed(validation.errors)
        }

        val project = projectDao.getById(projectId)
        val expectedVersion = project?.recordVersion ?: 1
        val clientUuid = clientUuidOverride ?: IdempotencyKeyGenerator.newUuidV4()
        val idempotencyKey = IdempotencyKeyGenerator.newUuidV4()
        val now = Instant.now().toString()

        val draft = FieldReportDraftEntity(
            clientUuid = clientUuid,
            projectId = projectId,
            villageId = villageId,
            milestoneId = milestoneId,
            physicalProgress = physicalProgress,
            financialSpent = financialSpent,
            notes = notes.trim(),
            gpsLat = gpsLat,
            gpsLng = gpsLng,
            gpsAccuracyMeters = gpsAccuracyMeters,
            photoLocalPath = photoLocalPath,
            photoSha256 = photoSha256,
            capturedAt = now,
            expectedVersion = expectedVersion,
            syncStatus = SyncStatus.PENDING,
            retryCount = 0,
            lastError = null,
            idempotencyKey = idempotencyKey
        )

        draftDao.upsert(draft)
        auditDao.insert(
            SyncAuditEntity(
                clientUuid = draft.clientUuid,
                eventType = "ENQUEUED",
                idempotencyKey = draft.idempotencyKey,
                details = "ذخیره آفلاین در Room و ثبت در صف WorkManager (پروژه $projectId)",
                createdAt = now
            )
        )
        workEnqueuer(appContext)
        return SaveReportOutcome.Enqueued(draft, validation.warnings)
    }

    suspend fun retryDraft(clientUuid: String) {
        val draft = draftDao.getByUuid(clientUuid) ?: return
        if (draft.syncStatus == SyncStatus.FAILED) {
            val updated = SyncStateMachine.transition(draft, SyncEvent.ManualRetry)
            draftDao.update(updated)
            auditDao.insert(
                SyncAuditEntity(
                    clientUuid = updated.clientUuid,
                    eventType = "RETRY_SCHEDULED",
                    idempotencyKey = updated.idempotencyKey,
                    details = "تلاش مجدد دستی توسط کاربر",
                    createdAt = Instant.now().toString()
                )
            )
            workEnqueuer(appContext)
        }
    }

    suspend fun syncNow(): OutboxSyncResult = syncEngine.syncPendingOutbox()

    suspend fun resolveConflictAcceptServer(conflict: SyncConflictEntity) {
        val draft = draftDao.getByUuid(conflict.clientUuid)
        if (draft != null && draft.syncStatus == SyncStatus.CONFLICT) {
            draftDao.update(
                draft.copy(
                    syncStatus = SyncStatus.SYNCED,
                    serverVersionAfterSync = conflict.serverVersion,
                    lastError = "حل تعارض: پذیرش نسخه سرور"
                )
            )
        }
        conflictDao.updateResolutionStatus(conflict.id, "KEEP_SERVER")
        runCatching {
            api.resolveConflict(
                conflict.id,
                ResolveConflictRequestDto(
                    resolutionStrategy = "keep_server",
                    note = "Accepted server version ${conflict.serverVersion} from field device"
                )
            )
        }
        auditDao.insert(
            SyncAuditEntity(
                clientUuid = conflict.clientUuid,
                eventType = "CONFLICT_RESOLVED_SERVER",
                details = "پذیرش نسخه سرور (${conflict.serverVersion}) بدون بازنویسی",
                createdAt = Instant.now().toString()
            )
        )
    }

    suspend fun resolveConflictRequeueLocal(conflict: SyncConflictEntity) {
        val draft = draftDao.getByUuid(conflict.clientUuid) ?: return
        if (draft.syncStatus != SyncStatus.CONFLICT) return

        val newKey = IdempotencyKeyGenerator.newUuidV4()
        val updated = SyncStateMachine.transition(
            draft,
            SyncEvent.ResolveConflictForRetry(
                newExpectedVersion = conflict.serverVersion,
                newIdempotencyKey = newKey
            )
        )
        draftDao.update(updated)
        conflictDao.updateResolutionStatus(conflict.id, "RETRY_WITH_NEW_VERSION")
        auditDao.insert(
            SyncAuditEntity(
                clientUuid = updated.clientUuid,
                eventType = "CONFLICT_REQUEUED_LOCAL",
                idempotencyKey = newKey,
                details = "صف‌بندی مجدد نسخه محلی با نسخه پایه جدید ${conflict.serverVersion}",
                createdAt = Instant.now().toString()
            )
        )
        workEnqueuer(appContext)
    }
}
