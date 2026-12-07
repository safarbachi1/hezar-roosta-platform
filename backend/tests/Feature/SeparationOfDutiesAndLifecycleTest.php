<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\IAM\Models\Organization;
use App\Modules\Projects\Models\Project;
use App\Modules\Villages\Models\Village;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SeparationOfDutiesAndLifecycleTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_full_project_lifecycle_and_sod_enforcement(): void
    {
        $agriOrg = Organization::where('slug', 'agri-company')->firstOrFail();
        $village = Village::where('code', 'VIL-FRS-01')->firstOrFail();
        $pm = User::where('email', 'pm.agri@hezarroosta.ir')->firstOrFail();
        $ceo = User::where('email', 'ceo.agri@hezarroosta.ir')->firstOrFail();
        $executor = User::where('email', 'executor.agri@hezarroosta.ir')->firstOrFail();
        $supervisor = User::where('email', 'supervisor.north@hezarroosta.ir')->firstOrFail();

        // 1. Company PM creates draft project (<= 5B threshold)
        Sanctum::actingAs($pm);
        $createRes = $this->postJson('/api/v1/projects', [
            'company_id' => $agriOrg->id,
            'village_id' => $village->id,
            'sector' => 'agriculture',
            'title' => 'طرح آزمایشی آبیاری نوین قلات',
            'objectives' => 'کاهش ۴۰ درصدی مصرف آب باغات',
            'budget_rial' => 3000000000,
            'executor_id' => $executor->id,
            'supervisor_id' => $supervisor->id,
        ]);
        $createRes->assertStatus(201)->assertJsonPath('data.status', 'draft');
        $projectId = (int) $createRes->json('data.id');

        // AI evaluation persisted
        $this->postJson("/api/v1/projects/{$projectId}/ai-evaluate")
            ->assertStatus(200)
            ->assertJsonPath('data.project_id', $projectId)
            ->assertJsonPath('data.version', 1);

        // 2. PM submits
        $this->postJson("/api/v1/projects/{$projectId}/transition", ['action' => 'submit'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'submitted');

        // SoD: Executor CANNOT approve own project
        Sanctum::actingAs($executor);
        $this->postJson("/api/v1/projects/{$projectId}/transition", ['action' => 'approve'])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'SOD_VIOLATION');

        // 3. Company CEO approves (within 5B threshold)
        Sanctum::actingAs($ceo);
        $this->postJson("/api/v1/projects/{$projectId}/transition", ['action' => 'approve'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'approved');

        // 4. Executor starts project & submits progress report
        Sanctum::actingAs($executor);
        $this->postJson("/api/v1/projects/{$projectId}/transition", ['action' => 'start'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'in_progress');

        $reportRes = $this->postJson("/api/v1/projects/{$projectId}/reports", [
            'report_type' => 'periodic',
            'summary' => 'نصب لوله‌های اصلی آبیاری قطره‌ای انجام شد.',
            'physical_progress' => 45.0,
            'financial_spent' => 1100000000,
            'gps_lat' => 29.7989,
            'gps_lng' => 52.3267,
        ]);
        $reportRes->assertStatus(201);
        $reportId = (int) $reportRes->json('data.id');

        // SoD: Executor CANNOT inspect/approve their own report
        $this->postJson("/api/v1/reports/{$reportId}/inspect", [
            'decision' => 'approved',
            'notes' => 'تأیید خودی غیرمجاز',
        ])->assertStatus(403)
            ->assertJsonPath('error.code', 'SOD_VIOLATION');

        // 5. Supervisor inspects report & logs discrepancy -> revision -> resume -> complete
        Sanctum::actingAs($supervisor);
        $this->postJson("/api/v1/reports/{$reportId}/inspect", [
            'decision' => 'approved',
            'notes' => 'بازدید میدانی انجام و تأیید گردید.',
        ])->assertStatus(200)
            ->assertJsonPath('data.inspection_status', 'approved');

        $this->postJson("/api/v1/projects/{$projectId}/discrepancies", [
            'report_id' => $reportId,
            'assignee_id' => $executor->id,
            'severity' => 'medium',
            'title' => 'تنظیم فشار خط فرعی',
            'description' => 'شیر تنظیم فشار انتهای خط نصب شود.',
            'due_date' => now()->addDays(5)->toDateString(),
        ])->assertStatus(201);

        $this->postJson("/api/v1/projects/{$projectId}/transition", [
            'action' => 'request_revision',
            'reason' => 'رفع مغایرت شیر فشار الزامی است',
        ])->assertStatus(200)
            ->assertJsonPath('data.status', 'revision_requested');

        $this->postJson("/api/v1/projects/{$projectId}/transition", ['action' => 'resume'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'in_progress');

        // SoD: Executor CANNOT complete/finalize project
        Sanctum::actingAs($executor);
        $this->postJson("/api/v1/projects/{$projectId}/transition", ['action' => 'complete'])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'SOD_VIOLATION');

        // Supervisor completes project
        Sanctum::actingAs($supervisor);
        $this->postJson("/api/v1/projects/{$projectId}/transition", ['action' => 'complete'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.progress_pct', 100);
    }

    public function test_high_budget_project_requires_holding_approval(): void
    {
        $agriOrg = Organization::where('slug', 'agri-company')->firstOrFail();
        $village = Village::where('code', 'VIL-FRS-01')->firstOrFail();
        $ceo = User::where('email', 'ceo.agri@hezarroosta.ir')->firstOrFail();
        $holdingExec = User::where('email', 'exec@hezarroosta.ir')->firstOrFail();

        Sanctum::actingAs($ceo);
        $res = $this->postJson('/api/v1/projects', [
            'company_id' => $agriOrg->id,
            'village_id' => $village->id,
            'sector' => 'agriculture',
            'title' => 'مجتمع بزرگ صنایع تبدیلی بالای سقف',
            'objectives' => 'طرح کلان',
            'budget_rial' => 9000000000,
        ])->assertStatus(201);

        $pid = (int) $res->json('data.id');
        $this->postJson("/api/v1/projects/{$pid}/transition", ['action' => 'submit'])->assertStatus(200);

        // Company CEO cannot approve above 5B threshold
        $this->postJson("/api/v1/projects/{$pid}/transition", ['action' => 'approve'])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'HOLDING_APPROVAL_REQUIRED');

        // Holding Exec approves
        Sanctum::actingAs($holdingExec);
        $this->postJson("/api/v1/projects/{$pid}/transition", ['action' => 'approve'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'approved');
    }
}
