package ir.hezarroosta.field.data.local

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

enum class SyncStatus {
    PENDING,
    SYNCING,
    SYNCED,
    CONFLICT,
    FAILED
}

@Entity(tableName = "villages")
data class VillageEntity(
    @PrimaryKey val id: Long,
    val code: String,
    val name: String,
    @ColumnInfo(name = "province_name") val provinceName: String,
    @ColumnInfo(name = "county_name") val countyName: String,
    val sector: String,
    val population: Int,
    @ColumnInfo(name = "composite_score") val compositeScore: Double,
    val latitude: Double,
    val longitude: Double,
    @ColumnInfo(name = "dossier_summary") val dossierSummary: String,
    @ColumnInfo(name = "is_demo") val isDemo: Boolean = false,
    @ColumnInfo(name = "record_version") val recordVersion: Int = 1,
    @ColumnInfo(name = "synced_at") val syncedAt: String
)

@Entity(
    tableName = "projects",
    indices = [Index("village_id")]
)
data class ProjectEntity(
    @PrimaryKey val id: Long,
    @ColumnInfo(name = "village_id") val villageId: Long,
    @ColumnInfo(name = "company_id") val companyId: Long,
    @ColumnInfo(name = "company_name") val companyName: String,
    val title: String,
    val sector: String,
    val status: String,
    @ColumnInfo(name = "physical_progress_pct") val physicalProgressPct: Double,
    @ColumnInfo(name = "allocated_budget_rials") val allocatedBudgetRials: Long,
    @ColumnInfo(name = "spent_budget_rials") val spentBudgetRials: Long,
    @ColumnInfo(name = "assigned_role") val assignedRole: String,
    @ColumnInfo(name = "is_demo") val isDemo: Boolean = false,
    @ColumnInfo(name = "record_version") val recordVersion: Int = 1,
    @ColumnInfo(name = "updated_at") val updatedAt: String
)

@Entity(
    tableName = "milestones",
    indices = [Index("project_id")],
    foreignKeys = [
        ForeignKey(
            entity = ProjectEntity::class,
            parentColumns = ["id"],
            childColumns = ["project_id"],
            onDelete = ForeignKey.CASCADE
        )
    ]
)
data class MilestoneEntity(
    @PrimaryKey val id: Long,
    @ColumnInfo(name = "project_id") val projectId: Long,
    val title: String,
    @ColumnInfo(name = "sequence_order") val sequenceOrder: Int,
    @ColumnInfo(name = "target_pct") val targetPct: Double,
    @ColumnInfo(name = "actual_pct") val actualPct: Double,
    @ColumnInfo(name = "due_date") val dueDate: String,
    val status: String,
    @ColumnInfo(name = "record_version") val recordVersion: Int = 1
)

/**
 * Offline-first outbox entity for field progress & financial reports.
 * `clientUuid` and `idempotencyKey` guarantee safe, idempotent retries under intermittent connectivity.
 */
@Entity(
    tableName = "field_report_drafts",
    indices = [Index("project_id"), Index("sync_status")]
)
data class FieldReportDraftEntity(
    @PrimaryKey
    @ColumnInfo(name = "client_uuid")
    val clientUuid: String,
    @ColumnInfo(name = "project_id") val projectId: Long,
    @ColumnInfo(name = "village_id") val villageId: Long,
    @ColumnInfo(name = "milestone_id") val milestoneId: Long? = null,
    @ColumnInfo(name = "physical_progress") val physicalProgress: Double,
    @ColumnInfo(name = "financial_spent") val financialSpent: Long,
    val notes: String,
    @ColumnInfo(name = "gps_lat") val gpsLat: Double?,
    @ColumnInfo(name = "gps_lng") val gpsLng: Double?,
    @ColumnInfo(name = "gps_accuracy_meters") val gpsAccuracyMeters: Float? = null,
    @ColumnInfo(name = "photo_local_path") val photoLocalPath: String?,
    @ColumnInfo(name = "photo_sha256") val photoSha256: String? = null,
    @ColumnInfo(name = "captured_at") val capturedAt: String,
    @ColumnInfo(name = "expected_version") val expectedVersion: Int,
    @ColumnInfo(name = "sync_status") val syncStatus: SyncStatus = SyncStatus.PENDING,
    @ColumnInfo(name = "retry_count") val retryCount: Int = 0,
    @ColumnInfo(name = "last_error") val lastError: String? = null,
    @ColumnInfo(name = "idempotency_key") val idempotencyKey: String,
    @ColumnInfo(name = "server_report_id") val serverReportId: Long? = null,
    @ColumnInfo(name = "server_version_after_sync") val serverVersionAfterSync: Int? = null
)

@Entity(
    tableName = "sync_conflicts",
    indices = [Index("client_uuid"), Index("resolution_status")]
)
data class SyncConflictEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0L,
    @ColumnInfo(name = "client_uuid") val clientUuid: String,
    @ColumnInfo(name = "entity_type") val entityType: String = "field_report",
    @ColumnInfo(name = "entity_id") val entityId: Long,
    @ColumnInfo(name = "local_payload_json") val localPayloadJson: String,
    @ColumnInfo(name = "server_payload_json") val serverPayloadJson: String,
    @ColumnInfo(name = "expected_version") val expectedVersion: Int,
    @ColumnInfo(name = "server_version") val serverVersion: Int,
    @ColumnInfo(name = "conflict_reason") val conflictReason: String,
    @ColumnInfo(name = "resolution_status") val resolutionStatus: String = "OPEN",
    @ColumnInfo(name = "detected_at") val detectedAt: String
)

@Entity(
    tableName = "sync_audits",
    indices = [Index("client_uuid")]
)
data class SyncAuditEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0L,
    @ColumnInfo(name = "client_uuid") val clientUuid: String? = null,
    @ColumnInfo(name = "event_type") val eventType: String,
    @ColumnInfo(name = "idempotency_key") val idempotencyKey: String? = null,
    val details: String,
    @ColumnInfo(name = "created_at") val createdAt: String
)
