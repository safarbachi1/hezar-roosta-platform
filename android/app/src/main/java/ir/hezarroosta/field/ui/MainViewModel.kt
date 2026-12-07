package ir.hezarroosta.field.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import ir.hezarroosta.field.data.FieldRepository
import ir.hezarroosta.field.data.SaveReportOutcome
import ir.hezarroosta.field.data.local.FieldReportDraftEntity
import ir.hezarroosta.field.data.local.MilestoneEntity
import ir.hezarroosta.field.data.local.ProjectEntity
import ir.hezarroosta.field.data.local.SyncAuditEntity
import ir.hezarroosta.field.data.local.SyncConflictEntity
import ir.hezarroosta.field.data.local.VillageEntity
import ir.hezarroosta.field.domain.GpsEvidence
import ir.hezarroosta.field.domain.OutboxSyncResult
import ir.hezarroosta.field.domain.PhotoEvidence
import ir.hezarroosta.field.security.CachedAuthSession
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class LoginUiState(
    val isLoading: Boolean = false,
    val mfaRequired: Boolean = false,
    val errorMessage: String? = null,
    val activeSession: CachedAuthSession? = null,
    val cachedOfflineSession: CachedAuthSession? = null
)

data class ReportSubmitUiState(
    val isSaving: Boolean = false,
    val errors: List<String> = emptyList(),
    val warnings: List<String> = emptyList(),
    val successMessage: String? = null,
    val capturedGps: GpsEvidence? = null,
    val capturedPhoto: PhotoEvidence? = null
)

class MainViewModel(
    private val repository: FieldRepository
) : ViewModel() {

    private val _loginState = MutableStateFlow(
        LoginUiState(cachedOfflineSession = repository.getCachedSession())
    )
    val loginState: StateFlow<LoginUiState> = _loginState.asStateFlow()

    private val _reportState = MutableStateFlow(ReportSubmitUiState())
    val reportState: StateFlow<ReportSubmitUiState> = _reportState.asStateFlow()

    private val _statusBanner = MutableStateFlow<String?>(null)
    val statusBanner: StateFlow<String?> = _statusBanner.asStateFlow()

    val villages: StateFlow<List<VillageEntity>> = repository.observeVillages()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val projects: StateFlow<List<ProjectEntity>> = repository.observeProjects()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val milestones: StateFlow<List<MilestoneEntity>> = repository.observeMilestones()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val drafts: StateFlow<List<FieldReportDraftEntity>> = repository.observeDrafts()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val conflicts: StateFlow<List<SyncConflictEntity>> = repository.observeConflicts()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val auditHistory: StateFlow<List<SyncAuditEntity>> = repository.observeAuditHistory()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val pendingCount: StateFlow<Int> = repository.observePendingCount()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), 0)

    val conflictCount: StateFlow<Int> = repository.observeConflictCount()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), 0)

    fun login(email: String, password: String, mfaCode: String?) {
        if (email.isBlank() || password.isBlank()) {
            _loginState.value = _loginState.value.copy(
                errorMessage = "نام کاربری و رمز عبور الزامی است"
            )
            return
        }
        viewModelScope.launch {
            _loginState.value = _loginState.value.copy(isLoading = true, errorMessage = null)
            val result = repository.loginOnline(email, password, mfaCode)
            result.onSuccess { dto ->
                if (dto.mfaRequired) {
                    _loginState.value = _loginState.value.copy(
                        isLoading = false,
                        mfaRequired = true,
                        errorMessage = "کد تایید دوعاملی (MFA) را وارد کنید"
                    )
                } else {
                    val session = repository.getCachedSession()
                    _loginState.value = _loginState.value.copy(
                        isLoading = false,
                        mfaRequired = false,
                        activeSession = session,
                        cachedOfflineSession = session
                    )
                    refreshFromServerOrFallback()
                }
            }.onFailure { err ->
                _loginState.value = _loginState.value.copy(
                    isLoading = false,
                    errorMessage = "خطای اتصال یا احراز هویت: ${err.message ?: "نامشخص"}"
                )
            }
        }
    }

    fun unlockOffline() {
        viewModelScope.launch {
            repository.unlockOfflineSession().onSuccess { session ->
                _loginState.value = _loginState.value.copy(
                    activeSession = session,
                    errorMessage = null
                )
                if (villages.value.isEmpty() && projects.value.isEmpty()) {
                    repository.loadDemoSeedIfEmpty()
                }
            }.onFailure { err ->
                _loginState.value = _loginState.value.copy(
                    errorMessage = err.message
                )
            }
        }
    }

    fun enterOfflineDemoPreview() {
        viewModelScope.launch {
            repository.loadDemoSeedIfEmpty()
            _loginState.value = _loginState.value.copy(
                activeSession = CachedAuthSession(
                    token = "demo-offline-preview",
                    userId = 0L,
                    username = "demo.field@hezarroosta.ir",
                    fullName = "کارشناس میدانی آزمایشی (Demo)",
                    role = "executor",
                    mfaVerified = false,
                    lastLoginAt = "offline-demo"
                ),
                errorMessage = null
            )
            _statusBanner.value = "حالت پیش‌نمایش آفلاین با داده آزمایشی (Demo) فعال شد"
        }
    }

    fun logout() {
        repository.logout()
        _loginState.value = LoginUiState(cachedOfflineSession = null)
    }

    fun refreshFromServerOrFallback() {
        viewModelScope.launch {
            repository.refreshBootstrap().onSuccess {
                _statusBanner.value = "داده‌های روستاها و پروژه‌ها با سرور همگام شد"
            }.onFailure {
                if (villages.value.isEmpty()) {
                    repository.loadDemoSeedIfEmpty()
                    _statusBanner.value = "سرور در دسترس نیست؛ داده آزمایشی (Demo) بارگذاری شد"
                } else {
                    _statusBanner.value = "حالت آفلاین: نمایش داده‌های ذخیره‌شده محلی"
                }
            }
        }
    }

    fun setCapturedGps(gps: GpsEvidence?) {
        _reportState.value = _reportState.value.copy(capturedGps = gps)
    }

    fun setCapturedPhoto(photo: PhotoEvidence?) {
        _reportState.value = _reportState.value.copy(capturedPhoto = photo)
    }

    fun clearReportFeedback() {
        _reportState.value = _reportState.value.copy(
            errors = emptyList(),
            warnings = emptyList(),
            successMessage = null
        )
    }

    fun submitFieldReport(
        project: ProjectEntity,
        milestoneId: Long?,
        progressPct: Double,
        spentRials: Long,
        notes: String
    ) {
        viewModelScope.launch {
            _reportState.value = _reportState.value.copy(
                isSaving = true,
                errors = emptyList(),
                warnings = emptyList(),
                successMessage = null
            )
            val gps = _reportState.value.capturedGps
            val photo = _reportState.value.capturedPhoto

            when (
                val outcome = repository.saveAndEnqueueFieldReport(
                    projectId = project.id,
                    villageId = project.villageId,
                    milestoneId = milestoneId,
                    physicalProgress = progressPct,
                    financialSpent = spentRials,
                    notes = notes,
                    gpsLat = gps?.latitude,
                    gpsLng = gps?.longitude,
                    gpsAccuracyMeters = gps?.accuracyMeters,
                    photoLocalPath = photo?.localPath,
                    photoSha256 = photo?.sha256Hex
                )
            ) {
                is SaveReportOutcome.ValidationFailed -> {
                    _reportState.value = _reportState.value.copy(
                        isSaving = false,
                        errors = outcome.errors
                    )
                }

                is SaveReportOutcome.Enqueued -> {
                    _reportState.value = ReportSubmitUiState(
                        isSaving = false,
                        warnings = outcome.warnings,
                        successMessage = "گزارش با شناسه ${outcome.draft.clientUuid.take(8)}... در دیتابیس رمزنگاری‌شده ذخیره و در صف WorkManager قرار گرفت."
                    )
                }
            }
        }
    }

    fun triggerSyncNow() {
        viewModelScope.launch {
            val result = repository.syncNow()
            _statusBanner.value = when (result) {
                is OutboxSyncResult.Completed ->
                    "همگام‌سازی انجام شد: ${result.syncedCount} موفق، ${result.duplicateIgnoredCount} تکراری، ${result.conflictCount} تعارض"
                is OutboxSyncResult.RetryNeeded ->
                    "خطای موقت همگام‌سازی (${result.reason})؛ تلاش مجدد در پس‌زمینه زمان‌بندی شد"
            }
        }
    }

    fun retryDraft(clientUuid: String) {
        viewModelScope.launch {
            repository.retryDraft(clientUuid)
            _statusBanner.value = "گزارش دوباره در صف ارسال قرار گرفت"
        }
    }

    fun resolveConflictAcceptServer(conflict: SyncConflictEntity) {
        viewModelScope.launch {
            repository.resolveConflictAcceptServer(conflict)
            _statusBanner.value = "تعارض با پذیرش نسخه سرور بسته شد"
        }
    }

    fun resolveConflictRequeueLocal(conflict: SyncConflictEntity) {
        viewModelScope.launch {
            repository.resolveConflictRequeueLocal(conflict)
            _statusBanner.value = "نسخه محلی با نسخه پایه جدید در صف همگام‌سازی قرار گرفت"
        }
    }

    fun dismissBanner() {
        _statusBanner.value = null
    }

    class Factory(private val repository: FieldRepository) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            return MainViewModel(repository) as T
        }
    }
}
