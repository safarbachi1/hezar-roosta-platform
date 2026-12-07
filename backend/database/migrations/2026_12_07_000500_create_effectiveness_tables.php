<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('effectiveness_baselines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->unique()->constrained('projects')->cascadeOnDelete();
            $table->unsignedBigInteger('baseline_income_rial')->default(0);
            $table->unsignedInteger('baseline_jobs')->default(0);
            $table->decimal('baseline_output_qty', 12, 2)->default(0);
            $table->string('output_unit', 32)->default('kg');
            $table->text('baseline_notes')->nullable();
            $table->foreignId('recorded_by')->constrained('users')->cascadeOnDelete();
            $table->timestamp('recorded_at')->useCurrent();

            $table->string('data_source', 128)->default('baseline_survey');
            $table->string('measurement_unit', 32)->default('rial_jobs_qty');
            $table->string('classification', 24)->default('internal');
            $table->string('validation_status', 24)->default('verified');
            $table->boolean('is_demo')->default(false);
            $table->timestamps();
        });

        Schema::create('effectiveness_evaluations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
            $table->text('outputs_summary');
            $table->unsignedBigInteger('income_before')->default(0);
            $table->unsignedBigInteger('income_after')->default(0);
            $table->unsignedInteger('jobs_created')->default(0);
            $table->unsignedInteger('continuity_months')->default(0);
            $table->decimal('continuity_score', 5, 2)->default(0);
            $table->decimal('external_dependency_pct', 5, 2)->default(0);
            $table->decimal('stakeholder_feedback_score', 5, 2)->default(0);
            $table->string('self_reliance_verdict', 32)->default('transitioning'); // self_reliant | transitioning | dependent
            $table->foreignId('evaluated_by')->constrained('users')->cascadeOnDelete();
            $table->timestamp('evaluated_at')->useCurrent();
            $table->text('notes')->nullable();
            $table->boolean('is_demo')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('effectiveness_evaluations');
        Schema::dropIfExists('effectiveness_baselines');
    }
};
