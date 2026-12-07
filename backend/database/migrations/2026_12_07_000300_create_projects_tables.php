<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('projects', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('village_id')->constrained('villages')->cascadeOnDelete();
            $table->string('sector', 32)->index(); // agriculture | livestock | fisheries | tourism
            $table->string('code', 40)->unique();
            $table->string('title');
            $table->text('objectives');
            $table->unsignedBigInteger('budget_rial')->default(0);
            $table->unsignedBigInteger('spent_rial')->default(0);
            $table->date('start_date')->nullable();
            $table->date('end_date')->nullable();

            $table->foreignId('manager_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('executor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('supervisor_id')->nullable()->constrained('users')->nullOnDelete();

            // draft | submitted | under_review | approved | in_progress | paused | revision_requested | completed | rejected
            $table->string('status', 32)->default('draft')->index();
            $table->decimal('progress_pct', 5, 2)->default(0);
            $table->boolean('requires_holding_approval')->default(false);
            $table->unsignedInteger('record_version')->default(1);

            // Governance & Data Standard Fields
            $table->string('classification', 24)->default('internal')->index(); // public | internal | confidential
            $table->string('data_source', 128)->default('company_proposal');
            $table->timestamp('recorded_at')->nullable();
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('measurement_unit', 32)->default('rial_and_percent');
            $table->string('geo_scope', 64)->default('village');
            $table->string('validation_status', 24)->default('draft');
            $table->boolean('is_demo')->default(false);
            $table->timestamps();
        });

        Schema::create('project_milestones', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
            $table->string('title');
            $table->text('description')->nullable();
            $table->decimal('weight_pct', 5, 2)->default(0);
            $table->date('target_date')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->string('status', 24)->default('pending'); // pending | in_progress | completed | delayed
            $table->decimal('progress_pct', 5, 2)->default(0);
            $table->unsignedInteger('record_version')->default(1);
            $table->boolean('is_demo')->default(false);
            $table->timestamps();
        });

        Schema::create('project_reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
            $table->foreignId('milestone_id')->nullable()->constrained('project_milestones')->nullOnDelete();
            $table->foreignId('submitted_by')->constrained('users')->cascadeOnDelete();
            $table->string('report_type', 24)->default('periodic'); // daily | periodic | milestone | final
            $table->text('summary');
            $table->decimal('physical_progress', 5, 2);
            $table->unsignedBigInteger('financial_spent')->default(0);
            $table->decimal('gps_lat', 10, 7)->nullable();
            $table->decimal('gps_lng', 10, 7)->nullable();
            $table->json('attachments')->nullable();

            $table->string('inspection_status', 32)->default('pending')->index(); // pending | approved | rejected | discrepancy | revision_requested
            $table->foreignId('inspector_id')->nullable()->constrained('users')->nullOnDelete();
            $table->text('inspector_notes')->nullable();
            $table->timestamp('inspected_at')->nullable();

            $table->string('client_uuid', 64)->nullable()->unique();
            $table->unsignedInteger('record_version')->default(1);
            $table->timestamp('recorded_at')->nullable();
            $table->boolean('is_demo')->default(false);
            $table->timestamps();
        });

        Schema::create('project_discrepancies', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
            $table->foreignId('report_id')->nullable()->constrained('project_reports')->nullOnDelete();
            $table->foreignId('reported_by')->constrained('users')->cascadeOnDelete();
            $table->foreignId('assignee_id')->constrained('users')->cascadeOnDelete();
            $table->string('severity', 24)->default('medium'); // low | medium | high | critical
            $table->string('title');
            $table->text('description');
            $table->string('status', 24)->default('open'); // open | in_progress | resolved | verified
            $table->date('due_date');
            $table->text('resolution_notes')->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->boolean('is_demo')->default(false);
            $table->timestamps();
        });

        Schema::create('project_ai_evaluations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
            $table->unsignedInteger('version')->default(1);
            $table->decimal('score', 5, 2);
            $table->decimal('confidence', 4, 3);
            $table->json('suitability_breakdown');
            $table->json('strengths');
            $table->json('weaknesses');
            $table->json('risks');
            $table->json('recommendations');
            $table->json('sources');
            $table->text('uncertainty_warning')->nullable();
            $table->foreignId('requested_by')->nullable()->constrained('users')->nullOnDelete();
            $table->boolean('is_demo')->default(false);
            $table->timestamps();
        });

        Schema::create('project_status_histories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
            $table->string('from_status', 32)->nullable();
            $table->string('to_status', 32);
            $table->string('action', 48);
            $table->foreignId('actor_id')->constrained('users')->cascadeOnDelete();
            $table->text('reason')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('project_status_histories');
        Schema::dropIfExists('project_ai_evaluations');
        Schema::dropIfExists('project_discrepancies');
        Schema::dropIfExists('project_reports');
        Schema::dropIfExists('project_milestones');
        Schema::dropIfExists('projects');
    }
};
