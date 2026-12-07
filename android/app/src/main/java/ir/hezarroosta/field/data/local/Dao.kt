package ir.hezarroosta.field.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import kotlinx.coroutines.flow.Flow

@Dao
interface VillageDao {
    @Query("SELECT * FROM villages ORDER BY composite_score DESC, name ASC")
    fun observeAll(): Flow<List<VillageEntity>>

    @Query("SELECT * FROM villages WHERE id = :id LIMIT 1")
    suspend fun getById(id: Long): VillageEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(items: List<VillageEntity>)
}

@Dao
interface ProjectDao {
    @Query("SELECT * FROM projects ORDER BY updated_at DESC")
    fun observeAll(): Flow<List<ProjectEntity>>

    @Query("SELECT * FROM projects WHERE id = :id LIMIT 1")
    suspend fun getById(id: Long): ProjectEntity?

    @Query("UPDATE projects SET record_version = :newVersion, physical_progress_pct = :progressPct, spent_budget_rials = :spentRials, updated_at = :updatedAt WHERE id = :projectId")
    suspend fun updateProgressAndVersion(
        projectId: Long,
        newVersion: Int,
        progressPct: Double,
        spentRials: Long,
        updatedAt: String
    )

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(items: List<ProjectEntity>)
}

@Dao
interface MilestoneDao {
    @Query("SELECT * FROM milestones WHERE project_id = :projectId ORDER BY sequence_order ASC")
    fun observeByProject(projectId: Long): Flow<List<MilestoneEntity>>

    @Query("SELECT * FROM milestones ORDER BY project_id ASC, sequence_order ASC")
    fun observeAll(): Flow<List<MilestoneEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(items: List<MilestoneEntity>)
}

@Dao
interface FieldReportDraftDao {
    @Query("SELECT * FROM field_report_drafts ORDER BY captured_at DESC")
    fun observeAll(): Flow<List<FieldReportDraftEntity>>

    @Query("SELECT * FROM field_report_drafts WHERE sync_status IN (:statuses) ORDER BY captured_at ASC")
    suspend fun getByStatuses(statuses: List<SyncStatus>): List<FieldReportDraftEntity>

    @Query("SELECT * FROM field_report_drafts WHERE client_uuid = :clientUuid LIMIT 1")
    suspend fun getByUuid(clientUuid: String): FieldReportDraftEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(draft: FieldReportDraftEntity)

    @Update
    suspend fun update(draft: FieldReportDraftEntity)

    @Query("SELECT COUNT(*) FROM field_report_drafts WHERE sync_status IN ('PENDING', 'SYNCING', 'FAILED')")
    fun observePendingCount(): Flow<Int>

    @Query("SELECT COUNT(*) FROM field_report_drafts WHERE sync_status = 'CONFLICT'")
    fun observeConflictCount(): Flow<Int>
}

@Dao
interface SyncConflictDao {
    @Query("SELECT * FROM sync_conflicts ORDER BY detected_at DESC")
    fun observeAll(): Flow<List<SyncConflictEntity>>

    @Query("SELECT * FROM sync_conflicts WHERE client_uuid = :clientUuid AND resolution_status = 'OPEN' LIMIT 1")
    suspend fun getOpenByClientUuid(clientUuid: String): SyncConflictEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(conflict: SyncConflictEntity): Long

    @Query("UPDATE sync_conflicts SET resolution_status = :status WHERE id = :conflictId")
    suspend fun updateResolutionStatus(conflictId: Long, status: String)
}

@Dao
interface SyncAuditDao {
    @Query("SELECT * FROM sync_audits ORDER BY id DESC LIMIT 100")
    fun observeRecent(): Flow<List<SyncAuditEntity>>

    @Insert
    suspend fun insert(audit: SyncAuditEntity): Long
}
