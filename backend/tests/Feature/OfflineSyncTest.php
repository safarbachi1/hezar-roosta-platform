<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Projects\Models\Project;
use App\Modules\Projects\Models\ProjectReport;
use App\Modules\Sync\Models\SyncConflict;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OfflineSyncTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_sync_bootstrap_and_idempotency_and_duplicate_uuid(): void
    {
        $executor = User::where('email', 'executor.agri@hezarroosta.ir')->firstOrFail();
        $project = Project::where('executor_id', $executor->id)->where('status', 'in_progress')->firstOrFail();

        Sanctum::actingAs($executor);

        $this->getJson('/api/v1/sync/bootstrap')
            ->assertStatus(200)
            ->assertJsonStructure(['data' => ['server_time', 'villages', 'projects', 'milestones', 'scoring_criteria']]);

        // Missing Idempotency-Key must fail
        $this->postJson('/api/v1/sync/push', [
            'items' => [[
                'client_uuid' => 'uuid-missing-key',
                'entity_type' => 'project_report',
                'entity_id' => $project->id,
                'expected_version' => $project->record_version,
                'payload' => ['summary' => 'تست', 'physical_progress' => 65, 'financial_spent' => 0],
            ]],
        ])->assertStatus(422)->assertJsonPath('error.code', 'IDEMPOTENCY_KEY_REQUIRED');

        $clientUuid = (string) Str::uuid();
        $idemKey1 = (string) Str::uuid();

        $payload = [
            'items' => [[
                'client_uuid' => $clientUuid,
                'entity_type' => 'project_report',
                'entity_id' => $project->id,
                'expected_version' => $project->record_version,
                'payload' => [
                    'summary' => 'ثبت آفلاین پیشرفت فاز آبیاری',
                    'physical_progress' => 68.0,
                    'financial_spent' => 50000000,
                ],
                'gps_lat' => 29.7989,
                'gps_lng' => 52.3267,
                'captured_at' => now()->toIso8601String(),
            ]],
        ];

        $first = $this->withHeaders(['Idempotency-Key' => $idemKey1])
            ->postJson('/api/v1/sync/push', $payload);
        $first->assertStatus(200)
            ->assertJsonCount(1, 'data.synced')
            ->assertJsonPath('data.idempotent_replay', false);

        // Replay with same Idempotency-Key returns cached response without duplicate insert
        $replay = $this->withHeaders(['Idempotency-Key' => $idemKey1])
            ->postJson('/api/v1/sync/push', $payload);
        $replay->assertStatus(200)
            ->assertJsonPath('data.idempotent_replay', true);

        // Different Idempotency-Key but same client_uuid goes to duplicate_ignored
        $idemKey2 = (string) Str::uuid();
        $dup = $this->withHeaders(['Idempotency-Key' => $idemKey2])
            ->postJson('/api/v1/sync/push', $payload);
        $dup->assertStatus(200)
            ->assertJsonCount(0, 'data.synced')
            ->assertJsonCount(1, 'data.duplicate_ignored');

        $this->assertEquals(1, ProjectReport::where('client_uuid', $clientUuid)->count());
    }

    public function test_version_conflict_records_sync_conflict_without_silent_overwrite(): void
    {
        $executor = User::where('email', 'executor.agri@hezarroosta.ir')->firstOrFail();
        $supervisor = User::where('email', 'supervisor.north@hezarroosta.ir')->firstOrFail();
        $project = Project::where('executor_id', $executor->id)->where('status', 'in_progress')->firstOrFail();

        Sanctum::actingAs($executor);

        $staleVersion = max(1, $project->record_version - 1);
        $conflictUuid = (string) Str::uuid();
        $idemKey = (string) Str::uuid();

        $res = $this->withHeaders(['Idempotency-Key' => $idemKey])
            ->postJson('/api/v1/sync/push', [
                'items' => [[
                    'client_uuid' => $conflictUuid,
                    'entity_type' => 'project_report',
                    'entity_id' => $project->id,
                    'expected_version' => $staleVersion,
                    'payload' => [
                        'summary' => 'گزارش با نسخه قدیمی',
                        'physical_progress' => 70.0,
                        'financial_spent' => 10000000,
                    ],
                ]],
            ]);

        $res->assertStatus(409)
            ->assertJsonPath('error.code', 'VERSION_CONFLICT')
            ->assertJsonCount(1, 'data.conflicts');

        // Must NOT silently insert into project_reports
        $this->assertDatabaseMissing('project_reports', ['client_uuid' => $conflictUuid]);
        // Must record in sync_conflicts
        $this->assertDatabaseHas('sync_conflicts', [
            'client_uuid' => $conflictUuid,
            'entity_id' => $project->id,
            'status' => 'pending',
        ]);

        $conflict = SyncConflict::where('client_uuid', $conflictUuid)->firstOrFail();

        // Supervisor resolves conflict
        Sanctum::actingAs($supervisor);
        $this->getJson('/api/v1/sync/conflicts')->assertStatus(200);

        $this->postJson("/api/v1/sync/conflicts/{$conflict->id}/resolve", [
            'resolution' => 'accepted_client',
            'resolution_notes' => 'داده میدانی پس از بررسی تأیید شد.',
        ])->assertStatus(200)
            ->assertJsonPath('data.status', 'accepted_client');

        $this->assertDatabaseHas('project_reports', ['client_uuid' => $conflictUuid]);
    }
}
