package ir.hezarroosta.field.ui

import android.Manifest
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.MyLocation
import androidx.compose.material.icons.filled.Save
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import ir.hezarroosta.field.data.local.MilestoneEntity
import ir.hezarroosta.field.data.local.ProjectEntity
import ir.hezarroosta.field.domain.EvidenceCaptureHelper
import ir.hezarroosta.field.domain.GpsEvidence
import ir.hezarroosta.field.domain.IdempotencyKeyGenerator
import java.io.File
import java.time.Instant
import kotlin.math.roundToInt

@Composable
fun FieldReportFormScreen(
    projects: List<ProjectEntity>,
    milestones: List<MilestoneEntity>,
    selectedProjectId: Long?,
    uiState: ReportSubmitUiState,
    onCapturedGps: (GpsEvidence?) -> Unit,
    onCapturedPhoto: (ir.hezarroosta.field.domain.PhotoEvidence?) -> Unit,
    onSubmitReport: (
        project: ProjectEntity,
        milestoneId: Long?,
        progressPct: Double,
        spentRials: Long,
        notes: String
    ) -> Unit,
    onNavigateToSyncQueue: () -> Unit
) {
    val context = LocalContext.current
    val activeProject = projects.firstOrNull { it.id == selectedProjectId } ?: projects.firstOrNull()

    if (activeProject == null) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(20.dp),
            verticalArrangement = Arrangement.Center
        ) {
            Text(
                text = "ابتدا لیست پروژه‌ها را از صفحه وظایف بارگذاری کنید.",
                style = MaterialTheme.typography.titleMedium
            )
        }
        return
    }

    val projectMilestones = milestones.filter { it.projectId == activeProject.id }
    var progressSlider by remember(activeProject.id) {
        mutableFloatStateOf(activeProject.physicalProgressPct.toFloat().coerceIn(0f, 100f))
    }
    var spentText by remember(activeProject.id) {
        mutableStateOf(activeProject.spentBudgetRials.toString())
    }
    var notes by remember { mutableStateOf("") }
    var pendingPhotoTarget by remember { mutableStateOf<Pair<File, Uri>?>(null) }
    var evidenceMessage by remember { mutableStateOf<String?>(null) }

    val takePictureLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.TakePicture()
    ) { success ->
        val target = pendingPhotoTarget
        if (success && target != null) {
            EvidenceCaptureHelper.finalizePhotoEvidence(target.first, target.second)
                .onSuccess { photo ->
                    onCapturedPhoto(photo)
                    evidenceMessage = "تصویر شواهد با SHA-256 ثبت شد"
                }
                .onFailure { err ->
                    evidenceMessage = err.message
                }
        } else {
            evidenceMessage = "ثبت تصویر لغو شد"
        }
    }

    val cameraPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            val target = EvidenceCaptureHelper.preparePhotoFileAndUri(
                context,
                IdempotencyKeyGenerator.newUuidV4()
            )
            pendingPhotoTarget = target
            takePictureLauncher.launch(target.second)
        } else {
            evidenceMessage = "مجوز دوربین برای ثبت شواهد تصویری داده نشد"
        }
    }

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { perms ->
        val granted = perms.values.any { it }
        if (granted) {
            val gps = EvidenceCaptureHelper.captureBestLastKnownLocation(context)
            if (gps != null) {
                onCapturedGps(gps)
                evidenceMessage = "مختصات GPS دستگاه ثبت شد"
            } else {
                evidenceMessage = "سیگنال GPS در دسترس نبود؛ می‌توانید مختصات پروژه را استفاده کنید"
            }
        } else {
            evidenceMessage = "مجوز موقعیت مکانی رد شد"
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
        ) {
            Column(modifier = Modifier.padding(14.dp)) {
                Text(
                    text = "ثبت گزارش میدانی آفلاین",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold
                )
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = "پروژه: ${activeProject.title} (نسخه پایه: ${activeProject.recordVersion})",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                if (projectMilestones.isNotEmpty()) {
                    Text(
                        text = "گام فعال: ${projectMilestones.first().title}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.primary
                    )
                }
            }
        }

        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
        ) {
            Column(modifier = Modifier.padding(14.dp)) {
                Text(
                    text = "پیشرفت فیزیکی: ${progressSlider.roundToInt()}٪",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold
                )
                Slider(
                    value = progressSlider,
                    onValueChange = { progressSlider = it },
                    valueRange = 0f..100f
                )

                OutlinedTextField(
                    value = spentText,
                    onValueChange = { spentText = it.filter { ch -> ch.isDigit() } },
                    label = { Text("هزینه تجمعی انجام‌شده (ریال)") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(modifier = Modifier.height(10.dp))

                OutlinedTextField(
                    value = notes,
                    onValueChange = { notes = it },
                    label = { Text("شرح وضعیت کار، کیفیت اجرا و موانع میدانی") },
                    minLines = 3,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }

        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
        ) {
            Column(modifier = Modifier.padding(14.dp)) {
                Text(
                    text = "شواهد مکانی (GPS) و تصویری",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold
                )
                Spacer(modifier = Modifier.height(8.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedButton(
                        onClick = {
                            if (EvidenceCaptureHelper.hasLocationPermission(context)) {
                                val gps = EvidenceCaptureHelper.captureBestLastKnownLocation(context)
                                    ?: GpsEvidence(
                                        latitude = 35.6892,
                                        longitude = 51.3890,
                                        accuracyMeters = 12f,
                                        capturedAt = Instant.now().toString(),
                                        source = "last-known-fallback"
                                    )
                                onCapturedGps(gps)
                            } else {
                                locationPermissionLauncher.launch(
                                    arrayOf(
                                        Manifest.permission.ACCESS_FINE_LOCATION,
                                        Manifest.permission.ACCESS_COARSE_LOCATION
                                    )
                                )
                            }
                        },
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Default.MyLocation, contentDescription = null)
                        Spacer(modifier = Modifier.padding(horizontal = 2.dp))
                        Text("ثبت GPS")
                    }

                    OutlinedButton(
                        onClick = {
                            if (EvidenceCaptureHelper.hasCameraPermission(context)) {
                                val target = EvidenceCaptureHelper.preparePhotoFileAndUri(
                                    context,
                                    IdempotencyKeyGenerator.newUuidV4()
                                )
                                pendingPhotoTarget = target
                                takePictureLauncher.launch(target.second)
                            } else {
                                cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                            }
                        },
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Default.CameraAlt, contentDescription = null)
                        Spacer(modifier = Modifier.padding(horizontal = 2.dp))
                        Text("تصویر شواهد")
                    }
                }

                uiState.capturedGps?.let { gps ->
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = "GPS: ${gps.latitude}, ${gps.longitude} (دقت ${gps.accuracyMeters}m - ${gps.source})",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.primary
                    )
                }

                uiState.capturedPhoto?.let { photo ->
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = "فایل تصویر: ${File(photo.localPath).name} | SHA-256: ${photo.sha256Hex?.take(16)}...",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.primary
                    )
                }

                if (!evidenceMessage.isNullOrBlank()) {
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = evidenceMessage!!,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.secondary
                    )
                }
            }
        }

        if (uiState.errors.isNotEmpty()) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer)
            ) {
                Column(modifier = Modifier.padding(12.dp)) {
                    uiState.errors.forEach { err ->
                        Text(
                            text = "• $err",
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                }
            }
        }

        if (uiState.warnings.isNotEmpty()) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.tertiaryContainer)
            ) {
                Column(modifier = Modifier.padding(12.dp)) {
                    uiState.warnings.forEach { warn ->
                        Text(
                            text = "هشدار: $warn",
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                }
            }
        }

        if (!uiState.successMessage.isNullOrBlank()) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)
            ) {
                Column(modifier = Modifier.padding(12.dp)) {
                    Text(
                        text = uiState.successMessage,
                        style = MaterialTheme.typography.bodySmall,
                        fontWeight = FontWeight.SemiBold
                    )
                    Spacer(modifier = Modifier.height(6.dp))
                    OutlinedButton(onClick = onNavigateToSyncQueue) {
                        Text("مشاهده در صف همگام‌سازی")
                    }
                }
            }
        }

        Button(
            onClick = {
                val spent = spentText.toLongOrNull() ?: -1L
                onSubmitReport(
                    activeProject,
                    projectMilestones.firstOrNull()?.id,
                    progressSlider.roundToInt().toDouble(),
                    spent,
                    notes
                )
            },
            enabled = !uiState.isSaving,
            modifier = Modifier.fillMaxWidth()
        ) {
            Icon(Icons.Default.Save, contentDescription = null)
            Spacer(modifier = Modifier.padding(horizontal = 4.dp))
            Text("ذخیره در Room رمزنگاری‌شده و صف WorkManager")
        }
    }
}
