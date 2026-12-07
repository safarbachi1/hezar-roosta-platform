package ir.hezarroosta.field.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudUpload
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AssistChip
import androidx.compose.material3.AssistChipDefaults
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import ir.hezarroosta.field.data.local.FieldReportDraftEntity
import ir.hezarroosta.field.data.local.SyncAuditEntity
import ir.hezarroosta.field.data.local.SyncConflictEntity
import ir.hezarroosta.field.data.local.SyncStatus

@Composable
fun SyncQueueScreen(
    drafts: List<FieldReportDraftEntity>,
    conflicts: List<SyncConflictEntity>,
    auditHistory: List<SyncAuditEntity>,
    onSyncNow: () -> Unit,
    onRetryDraft: (String) -> Unit,
    onResolveAcceptServer: (SyncConflictEntity) -> Unit,
    onResolveRequeueLocal: (SyncConflictEntity) -> Unit
) {
    val openConflicts = conflicts.filter { it.resolutionStatus == "OPEN" }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "صف همگام‌سازی و تعارضات (Outbox)",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold
                )
                Button(onClick = onSyncNow) {
                    Icon(Icons.Default.CloudUpload, contentDescription = null)
                    Spacer(modifier = Modifier.padding(horizontal = 2.dp))
                    Text("ارسال فوری")
                }
            }
        }

        if (openConflicts.isNotEmpty()) {
            item {
                Text(
                    text = "تعارضات نیازمند تصمیم (${openConflicts.size})",
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.error,
                    fontWeight = FontWeight.Bold
                )
            }
            items(openConflicts, key = { it.id }) { conflict ->
                ConflictResolutionCard(
                    conflict = conflict,
                    onAcceptServer = { onResolveAcceptServer(conflict) },
                    onRequeueLocal = { onResolveRequeueLocal(conflict) }
                )
            }
        }

        item {
            Text(
                text = "اقلام Outbox (${drafts.size})",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold
            )
        }

        if (drafts.isEmpty()) {
            item {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Text(
                        text = "هنوز هیچ گزارش آفلاینی در صف ثبت نشده است.",
                        modifier = Modifier.padding(16.dp),
                        style = MaterialTheme.typography.bodyMedium
                    )
                }
            }
        } else {
            items(drafts, key = { it.clientUuid }) { draft ->
                OutboxDraftCard(
                    draft = draft,
                    onRetry = { onRetryDraft(draft.clientUuid) }
                )
            }
        }

        item {
            Text(
                text = "تاریخچه ممیزی همگام‌سازی (${auditHistory.size})",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold
            )
        }

        items(auditHistory.take(20), key = { it.id }) { audit ->
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
            ) {
                Column(modifier = Modifier.padding(10.dp)) {
                    Text(
                        text = "${audit.eventType} — ${audit.createdAt}",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = audit.details,
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
        }
    }
}

@Composable
private fun OutboxDraftCard(
    draft: FieldReportDraftEntity,
    onRetry: () -> Unit
) {
    val statusLabel = when (draft.syncStatus) {
        SyncStatus.PENDING -> "در انتظار ارسال"
        SyncStatus.SYNCING -> "در حال ارسال..."
        SyncStatus.SYNCED -> "همگام‌شده"
        SyncStatus.CONFLICT -> "تعارض نسخه"
        SyncStatus.FAILED -> "خطا در ارسال"
    }
    val statusColor = when (draft.syncStatus) {
        SyncStatus.PENDING -> MaterialTheme.colorScheme.tertiaryContainer
        SyncStatus.SYNCING -> MaterialTheme.colorScheme.secondaryContainer
        SyncStatus.SYNCED -> MaterialTheme.colorScheme.primaryContainer
        SyncStatus.CONFLICT, SyncStatus.FAILED -> MaterialTheme.colorScheme.errorContainer
    }

    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "پروژه #${draft.projectId} — پیشرفت ${draft.physicalProgress}%",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold
                )
                AssistChip(
                    onClick = {},
                    label = { Text(statusLabel) },
                    colors = AssistChipDefaults.assistChipColors(containerColor = statusColor)
                )
            }
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = draft.notes,
                style = MaterialTheme.typography.bodySmall
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = "UUID: ${draft.clientUuid.take(12)}... | نسخه پایه: ${draft.expectedVersion} | تلاش: ${draft.retryCount}",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            if (!draft.lastError.isNullOrBlank()) {
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = "پیام: ${draft.lastError}",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.error
                )
            }
            if (draft.syncStatus == SyncStatus.FAILED) {
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedButton(onClick = onRetry) {
                    Icon(Icons.Default.Refresh, contentDescription = null)
                    Spacer(modifier = Modifier.padding(horizontal = 2.dp))
                    Text("تلاش مجدد")
                }
            }
        }
    }
}

@Composable
private fun ConflictResolutionCard(
    conflict: SyncConflictEntity,
    onAcceptServer: () -> Unit,
    onRequeueLocal: () -> Unit
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Default.Warning, contentDescription = null, tint = MaterialTheme.colorScheme.error)
                Spacer(modifier = Modifier.padding(horizontal = 4.dp))
                Text(
                    text = "تعارض نسخه (${conflict.expectedVersion} در برابر سرور ${conflict.serverVersion})",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold
                )
            }
            Spacer(modifier = Modifier.height(6.dp))
            Text(
                text = "دلیل: ${conflict.conflictReason}",
                style = MaterialTheme.typography.bodySmall
            )
            Spacer(modifier = Modifier.height(6.dp))
            Text(
                text = "داده محلی محفوظ: ${conflict.localPayloadJson}",
                style = MaterialTheme.typography.labelSmall
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = "داده سرور: ${conflict.serverPayloadJson}",
                style = MaterialTheme.typography.labelSmall
            )
            Spacer(modifier = Modifier.height(10.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = onAcceptServer,
                    modifier = Modifier.weight(1f)
                ) {
                    Text("پذیرش سرور")
                }
                Button(
                    onClick = onRequeueLocal,
                    modifier = Modifier.weight(1f)
                ) {
                    Text("ارسال مجدد محلی")
                }
            }
        }
    }
}
