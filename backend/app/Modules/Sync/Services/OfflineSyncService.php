<?php

namespace App\Modules\Sync\Services;

use App\Models\User;
use App\Modules\Projects\Models\Project;
use App\Modules\Projects\Models\ProjectReport;
use App\Modules\Sync\Models\IdempotencyKey;
use App\Modules\Sync\Models\SyncConflict;
use App\Support\AbacScope;
use App\Support\AuditLogger;
use Illuminate\Http\Request;

class OfflineSyncService
{
    public function push(array $items, string $idempotencyKey, User $user, AbacScope $scope, Request $request): array
    {
        $requestHash = hash('sha256', json_encode($items) ?: '');

        $existingKey = IdempotencyKey::query()
            ->where('key', $idempotencyKey)
            ->where('user_id', $user->id)
            ->first();

        if ($existingKey) {
            $decoded = json_decode($existingKey->response_body, true);
            if (is_array($decoded)) {
                $decoded['idempotent_replay'] = true;

                return [
                    'status' => $existingKey->response_status,
                    'payload' => $decoded,
                ];
            }
        }

        $synced = [];
        $duplicateIgnored = [];
        $conflicts = [];

        foreach ($items as $item) {
            $clientUuid = (string) $item['client_uuid'];
            $entityType = (string) $item['entity_type'];
            $expectedVersion = (int) $item['expected_version'];
            $payload = (array) ($item['payload'] ?? []);

            if ($entityType === 'project_report') {
                $projectId = (int) ($item['entity_id'] ?? $payload['project_id'] ?? 0);
                $project = Project::find($projectId);

                if (! $project || ! $scope->canAccessProject($project)) {
                    return [
                        'status' => 403,
                        'forbidden' => true,
                        'message' => 'ارسال همگام‌سازی برای پروژه خارج از محدوده مجاز نیست.',
                    ];
                }

                if (ProjectReport::where('client_uuid', $clientUuid)->exists()) {
                    $duplicateIgnored[] = [
                        'client_uuid' => $clientUuid,
                        'reason' => 'duplicate_client_uuid',
                    ];
                    continue;
                }

                if ($expectedVersion !== (int) $project->record_version) {
                    $conflict = SyncConflict::create([
                        'user_id' => $user->id,
                        'client_uuid' => $clientUuid,
                        'entity_type' => $entityType,
                        'entity_id' => $project->id,
                        'expected_version' => $expectedVersion,
                        'actual_version' => $project->record_version,
                        'client_payload' => array_merge($payload, [
                            'gps_lat' => $item['gps_lat'] ?? null,
                            'gps_lng' => $item['gps_lng'] ?? null,
                            'captured_at' => $item['captured_at'] ?? null,
                        ]),
                        'server_snapshot' => [
                            'project_id' => $project->id,
                            'status' => $project->status,
                            'progress_pct' => $project->progress_pct,
                            'record_version' => $project->record_version,
                        ],
                        'status' => 'pending',
                        'is_demo' => false,
                    ]);

                    $conflicts[] = [
                        'conflict_id' => $conflict->id,
                        'client_uuid' => $clientUuid,
                        'entity_type' => $entityType,
                        'entity_id' => $project->id,
                        'expected_version' => $expectedVersion,
                        'actual_version' => $project->record_version,
                    ];
                    continue;
                }

                $report = ProjectReport::create([
                    'project_id' => $project->id,
                    'milestone_id' => $payload['milestone_id'] ?? null,
                    'submitted_by' => $user->id,
                    'report_type' => $payload['report_type'] ?? 'daily',
                    'summary' => (string) ($payload['summary'] ?? 'گزارش آفلاین میدانی'),
                    'physical_progress' => (float) ($payload['physical_progress'] ?? 0),
                    'financial_spent' => (int) ($payload['financial_spent'] ?? 0),
                    'gps_lat' => $item['gps_lat'] ?? ($payload['gps_lat'] ?? null),
                    'gps_lng' => $item['gps_lng'] ?? ($payload['gps_lng'] ?? null),
                    'attachments' => $payload['attachments'] ?? [],
                    'inspection_status' => 'pending',
                    'client_uuid' => $clientUuid,
                    'record_version' => 1,
                    'recorded_at' => $item['captured_at'] ?? now(),
                    'is_demo' => false,
                ]);

                $synced[] = [
                    'client_uuid' => $clientUuid,
                    'entity_type' => $entityType,
                    'server_id' => $report->id,
                ];
            }
        }

        $hasOnlyConflicts = count($conflicts) > 0 && count($synced) === 0 && count($duplicateIgnored) === 0;
        $httpStatus = $hasOnlyConflicts ? 409 : 200;

        $result = [
            'synced' => $synced,
            'duplicate_ignored' => $duplicateIgnored,
            'conflicts' => $conflicts,
            'idempotent_replay' => false,
        ];

        IdempotencyKey::create([
            'key' => $idempotencyKey,
            'user_id' => $user->id,
            'endpoint' => '/api/v1/sync/push',
            'request_hash' => $requestHash,
            'response_status' => $httpStatus,
            'response_body' => json_encode($result, JSON_UNESCAPED_UNICODE),
            'expires_at' => now()->addDays(7),
        ]);

        AuditLogger::log('sync.push', $user->id, 'sync_batch', null, [
            'idempotency_key' => $idempotencyKey,
            'synced_count' => count($synced),
            'duplicate_count' => count($duplicateIgnored),
            'conflict_count' => count($conflicts),
        ], $request, $httpStatus);

        return [
            'status' => $httpStatus,
            'payload' => $result,
        ];
    }
}
