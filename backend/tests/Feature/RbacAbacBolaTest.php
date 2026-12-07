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

class RbacAbacBolaTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_company_a_cannot_access_or_edit_company_b_project_bola_protection(): void
    {
        $agriCeo = User::where('email', 'ceo.agri@hezarroosta.ir')->firstOrFail();
        $livestockOrg = Organization::where('slug', 'livestock-company')->firstOrFail();
        $livestockProject = Project::where('company_id', $livestockOrg->id)->firstOrFail();

        Sanctum::actingAs($agriCeo);

        // Cannot view Company B project
        $this->getJson("/api/v1/projects/{$livestockProject->id}")
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'FORBIDDEN_SCOPE');

        // Cannot edit Company B project
        $this->putJson("/api/v1/projects/{$livestockProject->id}", [
            'title' => 'تغییر غیرمجاز عنوان پروژه',
        ])->assertStatus(403)
            ->assertJsonPath('error.code', 'FORBIDDEN_SCOPE');

        // Cannot filter by Company B id
        $this->getJson("/api/v1/projects?company_id={$livestockOrg->id}")
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'FORBIDDEN_SCOPE');

        // Cannot create project under Company B
        $village = Village::firstOrFail();
        $this->postJson('/api/v1/projects', [
            'company_id' => $livestockOrg->id,
            'village_id' => $village->id,
            'sector' => 'livestock',
            'title' => 'پروژه غیرمجاز برای شرکت دیگر',
            'objectives' => 'تست BOLA',
            'budget_rial' => 1000000000,
        ])->assertStatus(403)
            ->assertJsonPath('error.code', 'FORBIDDEN_SCOPE');
    }

    public function test_provincial_rep_a_cannot_view_province_b_confidential_projects_or_villages(): void
    {
        $repGilan = User::where('email', 'rep.gilan@hezarroosta.ir')->firstOrFail();
        $confidentialFarsProject = Project::where('classification', 'confidential')->firstOrFail();
        $farsVillage = Village::where('code', 'VIL-FRS-01')->firstOrFail();

        Sanctum::actingAs($repGilan);

        // Cannot view confidential project in Province B (Fars)
        $this->getJson("/api/v1/projects/{$confidentialFarsProject->id}")
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'FORBIDDEN_SCOPE');

        // Confidential project from Province B must not appear in list
        $list = $this->getJson('/api/v1/projects')->assertStatus(200);
        $ids = collect($list->json('data'))->pluck('id')->all();
        $this->assertNotContains($confidentialFarsProject->id, $ids);

        // Cannot view village in Province B
        $this->getJson("/api/v1/villages/{$farsVillage->id}")
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'FORBIDDEN_SCOPE');
    }

    public function test_holding_exec_can_access_projects_across_companies_and_provinces(): void
    {
        $holdingExec = User::where('email', 'exec@hezarroosta.ir')->firstOrFail();
        Sanctum::actingAs($holdingExec);

        $list = $this->getJson('/api/v1/projects')->assertStatus(200);
        $this->assertGreaterThanOrEqual(5, count($list->json('data')));
    }
}
