<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\IAM\Models\Province;
use App\Modules\Villages\Models\Village;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class VillageScoringAndGisTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_configurable_scoring_criteria_recalculates_village_scores(): void
    {
        $admin = User::where('email', 'admin@hezarroosta.ir')->firstOrFail();
        $village = Village::where('code', 'VIL-GIL-01')->firstOrFail();
        $oldScore = $village->composite_score;

        Sanctum::actingAs($admin);

        // Shift heavy weight to sector_capacity (tourism_capacity = 96 for Masouleh)
        $res = $this->putJson('/api/v1/villages/scoring-criteria', [
            'criteria' => [
                ['key' => 'population_workforce', 'weight_pct' => 5],
                ['key' => 'water_soil', 'weight_pct' => 5],
                ['key' => 'sector_capacity', 'weight_pct' => 70],
                ['key' => 'infrastructure', 'weight_pct' => 5],
                ['key' => 'market_access', 'weight_pct' => 5],
                ['key' => 'social_readiness', 'weight_pct' => 10],
            ],
            'recalculate_all' => true,
        ]);

        $res->assertStatus(200)
            ->assertJsonPath('meta.total_weight_pct', 100);

        $village->refresh();
        $this->assertNotEquals($oldScore, $village->composite_score);
        $this->assertGreaterThan($oldScore, $village->composite_score);

        // Recalculate single village endpoint & review
        $this->postJson("/api/v1/villages/{$village->id}/recalculate-score")
            ->assertStatus(200)
            ->assertJsonPath('data.village_id', $village->id);

        $this->postJson("/api/v1/villages/{$village->id}/reviews", [
            'rating' => 95,
            'comment' => 'تأیید ظرفیت بوم‌گردی و زیرساخت',
            'recommendation' => 'approve',
        ])->assertStatus(201);
    }

    public function test_gis_layers_strips_financials_for_unauthorized_roles_and_supports_analytics(): void
    {
        $repGilan = User::where('email', 'rep.gilan@hezarroosta.ir')->firstOrFail();
        Sanctum::actingAs($repGilan);

        $gis = $this->getJson('/api/v1/gis/layers')->assertStatus(200);
        $gis->assertJsonPath('data.type', 'FeatureCollection')
            ->assertJsonPath('meta.financials_included', false);

        $projectFeatures = collect($gis->json('data.features'))->where('properties.layer', 'project');
        foreach ($projectFeatures as $feat) {
            $this->assertArrayNotHasKey('budget_rial', $feat['properties']);
            $this->assertArrayNotHasKey('spent_rial', $feat['properties']);
        }

        $this->getJson('/api/v1/gis/analytics/density')->assertStatus(200);

        $holdingExec = User::where('email', 'exec@hezarroosta.ir')->firstOrFail();
        Sanctum::actingAs($holdingExec);

        $execGis = $this->getJson('/api/v1/gis/layers')->assertStatus(200);
        $execGis->assertJsonPath('meta.financials_included', true);

        $gilan = Province::where('code', 'IR-GIL')->firstOrFail();
        $fars = Province::where('code', 'IR-FRS')->firstOrFail();
        $this->getJson("/api/v1/gis/analytics/compare?province_a={$gilan->id}&province_b={$fars->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.province_a.province_id', $gilan->id)
            ->assertJsonPath('data.province_b.province_id', $fars->id);
    }
}
