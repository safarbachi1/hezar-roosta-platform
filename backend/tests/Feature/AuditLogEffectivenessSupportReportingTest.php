<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\IAM\Models\AuditLog;
use App\Modules\Projects\Models\Project;
use App\Support\AuditLogger;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AuditLogEffectivenessSupportReportingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_audit_log_hash_chain_integrity_and_tamper_detection(): void
    {
        $admin = User::where('email', 'admin@hezarroosta.ir')->firstOrFail();
        Sanctum::actingAs($admin);

        $res = $this->getJson('/api/v1/iam/audit-logs')->assertStatus(200);
        $res->assertJsonPath('meta.chain_integrity.valid', true);

        // Tamper with an audit log record directly in DB and verify chain detects tampering
        $log = AuditLog::firstOrFail();
        $log->action = 'tampered.action';
        $log->save();

        $check = AuditLogger::verifyChain();
        $this->assertFalse($check['valid']);
        $this->assertEquals($log->id, $check['broken_at_id']);
    }

    public function test_effectiveness_endpoints_and_summary(): void
    {
        $evaluator = User::where('email', 'evaluator@hezarroosta.ir')->firstOrFail();
        $project = Project::where('code', 'PRJ-AGRI-1405-01')->firstOrFail();

        Sanctum::actingAs($evaluator);

        $this->postJson("/api/v1/projects/{$project->id}/effectiveness/baseline", [
            'baseline_income_rial' => 90000000,
            'baseline_jobs' => 5,
            'baseline_output_qty' => 1.5,
            'output_unit' => 'ton',
        ])->assertStatus(201);

        $this->postJson("/api/v1/projects/{$project->id}/effectiveness/evaluations", [
            'outputs_summary' => 'تولید ۵ تن گیاه دارویی فرآوری‌شده',
            'income_before' => 90000000,
            'income_after' => 210000000,
            'jobs_created' => 18,
            'continuity_months' => 6,
            'continuity_score' => 82,
            'external_dependency_pct' => 20,
            'stakeholder_feedback_score' => 89,
        ])->assertStatus(201)
            ->assertJsonPath('data.self_reliance_verdict', 'self_reliant');

        $this->getJson("/api/v1/projects/{$project->id}/effectiveness")
            ->assertStatus(200)
            ->assertJsonPath('data.computed_metrics.latest_self_reliance_verdict', 'self_reliant');

        $this->getJson('/api/v1/analytics/effectiveness-summary')
            ->assertStatus(200)
            ->assertJsonPath('data.evaluated_projects', 2);
    }

    public function test_support_ticketing_sla_and_notifications(): void
    {
        $pm = User::where('email', 'pm.agri@hezarroosta.ir')->firstOrFail();
        $support = User::where('email', 'support@hezarroosta.ir')->firstOrFail();

        Sanctum::actingAs($pm);
        $ticketRes = $this->postJson('/api/v1/tickets', [
            'category' => 'technical',
            'priority' => 'urgent',
            'subject' => 'خطای فوری دسترسی میدانی',
            'description' => 'نیاز به بررسی فوری حساب مجری',
        ]);
        $ticketRes->assertStatus(201)->assertJsonPath('data.priority', 'urgent');
        $ticketId = (int) $ticketRes->json('data.id');

        Sanctum::actingAs($support);
        $this->postJson("/api/v1/tickets/{$ticketId}/assign", [
            'assignee_id' => $support->id,
        ])->assertStatus(200)->assertJsonPath('data.status', 'assigned');

        $this->postJson("/api/v1/tickets/{$ticketId}/messages", [
            'body' => 'در حال پیگیری هستیم.',
        ])->assertStatus(201);

        $this->patchJson("/api/v1/tickets/{$ticketId}/status", [
            'status' => 'resolved',
        ])->assertStatus(200)->assertJsonPath('data.status', 'resolved');

        $this->getJson('/api/v1/tickets/metrics/sla')
            ->assertStatus(200)
            ->assertJsonStructure(['data' => ['total_tickets', 'overdue_tickets', 'on_time_rate_pct']]);

        $notifs = $this->getJson('/api/v1/notifications')->assertStatus(200);
        $notifId = $notifs->json('data.0.id');
        $this->postJson("/api/v1/notifications/{$notifId}/read")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'read');
    }

    public function test_reporting_exports_and_ai_proxy_and_openapi(): void
    {
        $repGilan = User::where('email', 'rep.gilan@hezarroosta.ir')->firstOrFail();
        Sanctum::actingAs($repGilan);

        $this->getJson('/api/v1/reports/dashboard')->assertStatus(200);

        $jsonExport = $this->getJson('/api/v1/reports/export?type=projects&format=json')->assertStatus(200);
        $this->assertStringNotContainsString('budget_rial', $jsonExport->getContent());

        $csvExport = $this->get('/api/v1/reports/export?type=villages&format=csv');
        $csvExport->assertStatus(200);
        $this->assertStringContainsString('text/csv', (string) $csvExport->headers->get('Content-Type'));

        $this->postJson('/api/v1/ai/assistant/query', [
            'query' => 'وضعیت پروژه‌های استان گیلان چیست؟',
        ])->assertStatus(200)
            ->assertJsonStructure(['data' => ['answer', 'sources', 'confidence', 'reasons', 'uncertainty_warning']]);

        $admin = User::where('email', 'admin@hezarroosta.ir')->firstOrFail();
        Sanctum::actingAs($admin);
        $this->postJson('/api/v1/ai/anomalies/scan')
            ->assertStatus(200)
            ->assertJsonStructure(['data' => ['scanned_reports', 'anomalies_count', 'anomalies']]);

        $this->getJson('/api/v1/openapi.json')
            ->assertStatus(200)
            ->assertJsonPath('openapi', '3.0.3');
    }
}
