package ir.hezarroosta.field.data.remote

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

@Serializable
data class ApiEnvelope<T>(
    val success: Boolean,
    val data: T? = null,
    val meta: ApiMetaDto? = null,
    val error: ApiErrorDto? = null
)

@Serializable
data class ApiMetaDto(
    val page: Int? = null,
    @SerialName("per_page") val perPage: Int? = null,
    val total: Int? = null,
    @SerialName("is_demo") val isDemo: Boolean? = null
)

@Serializable
data class ApiErrorDto(
    val code: String = "UNKNOWN_ERROR",
    val message: String = "",
    val details: JsonElement? = null
)

@Serializable
data class LoginRequestDto(
    val email: String,
    val password: String,
    @SerialName("mfa_code") val mfaCode: String? = null
)

@Serializable
data class LoginUserDto(
    val id: Long,
    val name: String,
    val email: String
)

@Serializable
data class LoginDataDto(
    val token: String? = null,
    @SerialName("mfa_required") val mfaRequired: Boolean = false,
    val user: LoginUserDto? = null,
    val roles: List<String> = emptyList(),
    val scopes: List<String> = emptyList()
)

@Serializable
data class VillageDto(
    val id: Long,
    val code: String,
    val name: String,
    @SerialName("province_name") val provinceName: String,
    @SerialName("county_name") val countyName: String = "",
    val sector: String,
    val population: Int = 0,
    @SerialName("composite_score") val compositeScore: Double = 0.0,
    val latitude: Double = 0.0,
    val longitude: Double = 0.0,
    @SerialName("dossier_summary") val dossierSummary: String = "",
    @SerialName("is_demo") val isDemo: Boolean = false,
    @SerialName("record_version") val recordVersion: Int = 1
)

@Serializable
data class ProjectDto(
    val id: Long,
    @SerialName("village_id") val villageId: Long,
    @SerialName("company_id") val companyId: Long,
    @SerialName("company_name") val companyName: String = "",
    val title: String,
    val sector: String,
    val status: String,
    @SerialName("physical_progress_pct") val physicalProgressPct: Double = 0.0,
    @SerialName("allocated_budget_rials") val allocatedBudgetRials: Long = 0L,
    @SerialName("spent_budget_rials") val spentBudgetRials: Long = 0L,
    @SerialName("assigned_role") val assignedRole: String = "executor",
    @SerialName("is_demo") val isDemo: Boolean = false,
    @SerialName("record_version") val recordVersion: Int = 1,
    @SerialName("updated_at") val updatedAt: String = ""
)

@Serializable
data class MilestoneDto(
    val id: Long,
    @SerialName("project_id") val projectId: Long,
    val title: String,
    @SerialName("sequence_order") val sequenceOrder: Int,
    @SerialName("target_pct") val targetPct: Double,
    @SerialName("actual_pct") val actualPct: Double = 0.0,
    @SerialName("due_date") val dueDate: String = "",
    val status: String = "pending",
    @SerialName("record_version") val recordVersion: Int = 1
)

@Serializable
data class BootstrapDataDto(
    val villages: List<VillageDto> = emptyList(),
    val projects: List<ProjectDto> = emptyList(),
    val milestones: List<MilestoneDto> = emptyList(),
    @SerialName("server_time") val serverTime: String = "",
    @SerialName("is_demo") val isDemo: Boolean = false
)

@Serializable
data class ReportPayloadDto(
    @SerialName("project_id") val projectId: Long,
    @SerialName("village_id") val villageId: Long,
    @SerialName("milestone_id") val milestoneId: Long? = null,
    @SerialName("physical_progress") val physicalProgress: Double,
    @SerialName("financial_spent") val financialSpent: Long,
    val notes: String,
    @SerialName("photo_sha256") val photoSha256: String? = null
)

@Serializable
data class SyncPushItemDto(
    @SerialName("client_uuid") val clientUuid: String,
    @SerialName("entity_type") val entityType: String = "field_report",
    @SerialName("expected_version") val expectedVersion: Int,
    val payload: ReportPayloadDto,
    @SerialName("gps_lat") val gpsLat: Double? = null,
    @SerialName("gps_lng") val gpsLng: Double? = null,
    @SerialName("captured_at") val capturedAt: String
)

@Serializable
data class SyncPushRequestDto(
    val items: List<SyncPushItemDto>
)

@Serializable
data class SyncedItemAckDto(
    @SerialName("client_uuid") val clientUuid: String,
    @SerialName("server_report_id") val serverReportId: Long? = null,
    @SerialName("new_version") val newVersion: Int
)

@Serializable
data class SyncConflictItemDto(
    @SerialName("client_uuid") val clientUuid: String,
    @SerialName("entity_type") val entityType: String = "field_report",
    @SerialName("entity_id") val entityId: Long,
    @SerialName("expected_version") val expectedVersion: Int,
    @SerialName("server_version") val serverVersion: Int,
    val reason: String,
    @SerialName("server_payload") val serverPayload: JsonElement? = null
)

@Serializable
data class SyncPushDataDto(
    val synced: List<SyncedItemAckDto> = emptyList(),
    @SerialName("duplicate_ignored") val duplicateIgnored: List<String> = emptyList(),
    val conflicts: List<SyncConflictItemDto> = emptyList()
)

@Serializable
data class SyncConflictsListDto(
    val conflicts: List<SyncConflictItemDto> = emptyList()
)

@Serializable
data class ResolveConflictRequestDto(
    @SerialName("resolution_strategy") val resolutionStrategy: String,
    val note: String = ""
)
