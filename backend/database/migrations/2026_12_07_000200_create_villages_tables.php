<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('villages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('province_id')->constrained('provinces')->cascadeOnDelete();
            $table->foreignId('county_id')->nullable()->constrained('counties')->nullOnDelete();
            $table->string('name');
            $table->string('code', 32)->unique();
            $table->decimal('lat', 10, 7);
            $table->decimal('lng', 10, 7);
            $table->longText('geojson')->nullable();

            $table->unsignedInteger('population')->default(0);
            $table->unsignedInteger('active_workforce')->default(0);
            $table->string('water_status', 24)->default('moderate'); // abundant | moderate | scarce | critical
            $table->decimal('water_score', 5, 2)->default(50);
            $table->decimal('infrastructure_score', 5, 2)->default(50);
            $table->decimal('agriculture_capacity', 5, 2)->default(0);
            $table->decimal('livestock_capacity', 5, 2)->default(0);
            $table->decimal('fisheries_capacity', 5, 2)->default(0);
            $table->decimal('tourism_capacity', 5, 2)->default(0);
            $table->decimal('market_access', 5, 2)->default(50);
            $table->decimal('social_readiness', 5, 2)->default(50);
            $table->json('environmental_limits')->nullable();

            $table->decimal('composite_score', 6, 2)->default(0)->index();
            $table->string('selection_status', 24)->default('candidate')->index(); // candidate | shortlisted | selected | rejected
            $table->string('primary_sector', 32)->default('agriculture')->index(); // agriculture | livestock | fisheries | tourism

            // Governance & Data Standard Fields (AGENTS.md Section 4)
            $table->string('data_source', 128)->default('field_survey');
            $table->timestamp('recorded_at')->nullable();
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('measurement_unit', 32)->default('score_0_100');
            $table->string('geo_scope', 64)->default('village');
            $table->string('classification', 24)->default('internal'); // public | internal | confidential
            $table->string('validation_status', 24)->default('verified'); // draft | verified | audited
            $table->boolean('is_demo')->default(false);
            $table->timestamps();
        });

        // PostGIS native geometry support when running against PostgreSQL + PostGIS
        if (DB::connection()->getDriverName() === 'pgsql') {
            DB::statement('CREATE EXTENSION IF NOT EXISTS postgis');
            DB::statement('ALTER TABLE villages ADD COLUMN geom geometry(Point, 4326)');
            DB::statement('CREATE INDEX villages_geom_gist_idx ON villages USING GIST (geom)');
        }

        Schema::create('scoring_criteria', function (Blueprint $table) {
            $table->id();
            $table->string('key', 64)->unique();
            $table->string('label');
            $table->decimal('weight_pct', 5, 2);
            $table->string('formula_type', 32)->default('linear'); // linear | threshold | max_sector
            $table->json('formula_params')->nullable();
            $table->boolean('is_active')->default(true);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->boolean('is_demo')->default(false);
            $table->timestamps();
        });

        Schema::create('village_reviews', function (Blueprint $table) {
            $table->id();
            $table->foreignId('village_id')->constrained('villages')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('reviewer_role', 32); // provincial_rep | village_lead | expert
            $table->unsignedTinyInteger('rating'); // 1..100
            $table->text('comment');
            $table->string('recommendation', 24)->default('approve'); // approve | conditional | reject
            $table->boolean('is_demo')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('village_reviews');
        Schema::dropIfExists('scoring_criteria');
        Schema::dropIfExists('villages');
    }
};
