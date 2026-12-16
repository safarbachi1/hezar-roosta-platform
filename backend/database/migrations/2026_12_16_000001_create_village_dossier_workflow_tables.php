<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('villages', function (Blueprint $table) {
            if (! Schema::hasColumn('villages', 'workflow_stage')) {
                $table->string('workflow_stage', 40)->default('provincial_nominated')->index()->after('selection_status');
            }
            if (! Schema::hasColumn('villages', 'assigned_kamarbasteh_id')) {
                $table->foreignId('assigned_kamarbasteh_id')->nullable()->after('workflow_stage')->constrained('users')->nullOnDelete();
            }
            if (! Schema::hasColumn('villages', 'target_company_id')) {
                $table->foreignId('target_company_id')->nullable()->after('assigned_kamarbasteh_id')->constrained('organizations')->nullOnDelete();
            }
            if (! Schema::hasColumn('villages', 'nominated_by')) {
                $table->foreignId('nominated_by')->nullable()->after('target_company_id')->constrained('users')->nullOnDelete();
            }
            if (! Schema::hasColumn('villages', 'general_human_score')) {
                $table->decimal('general_human_score', 5, 2)->nullable()->after('composite_score');
            }
            if (! Schema::hasColumn('villages', 'general_ai_score')) {
                $table->decimal('general_ai_score', 5, 2)->nullable()->after('general_human_score');
            }
            if (! Schema::hasColumn('villages', 'special_human_score')) {
                $table->decimal('special_human_score', 5, 2)->nullable()->after('general_ai_score');
            }
            if (! Schema::hasColumn('villages', 'special_ai_score')) {
                $table->decimal('special_ai_score', 5, 2)->nullable()->after('special_human_score');
            }
        });

        Schema::create('company_indicators', function (Blueprint $table) {
            $table->id();
            $table->foreignId('organization_id')->nullable()->constrained('organizations')->cascadeOnDelete();
            $table->string('sector', 32)->default('agriculture')->index();
            $table->string('stage', 16)->default('general')->index(); // general | special
            $table->string('code', 64);
            $table->string('title');
            $table->text('description')->nullable();
            $table->decimal('max_score', 5, 2)->default(20);
            $table->string('unit', 40)->default('امتیاز');
            $table->boolean('is_required')->default(true);
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('sort_order')->default(0);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->boolean('is_demo')->default(false);
            $table->timestamps();

            $table->unique(['organization_id', 'stage', 'code']);
        });

        Schema::create('village_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('village_id')->constrained('villages')->cascadeOnDelete();
            $table->foreignId('organization_id')->nullable()->constrained('organizations')->nullOnDelete();
            $table->string('profile_type', 16)->index(); // general | special
            $table->foreignId('filled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('village_expert_name', 120)->nullable();
            $table->string('village_expert_role', 120)->nullable();
            $table->json('indicator_scores')->nullable();
            $table->json('details_json')->nullable();
            $table->decimal('human_total_score', 5, 2)->default(0);
            $table->decimal('ai_total_score', 5, 2)->nullable();
            $table->text('ai_summary')->nullable();
            $table->string('status', 24)->default('submitted')->index(); // draft | submitted | approved | revision_requested
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('review_note')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->boolean('is_demo')->default(false);
            $table->timestamps();
        });

        Schema::create('village_element_types', function (Blueprint $table) {
            $table->id();
            $table->foreignId('organization_id')->nullable()->constrained('organizations')->cascadeOnDelete();
            $table->string('sector', 32)->default('agriculture')->index();
            $table->string('key', 64)->unique();
            $table->string('title');
            $table->string('unit_label', 40)->default('واحد');
            $table->json('fields_schema')->nullable();
            $table->boolean('is_active')->default(true);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->boolean('is_demo')->default(false);
            $table->timestamps();
        });

        Schema::create('village_elements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('village_id')->constrained('villages')->cascadeOnDelete();
            $table->foreignId('element_type_id')->constrained('village_element_types')->cascadeOnDelete();
            $table->foreignId('organization_id')->nullable()->constrained('organizations')->nullOnDelete();
            $table->foreignId('project_id')->nullable()->constrained('projects')->nullOnDelete();
            $table->foreignId('introduced_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('title');
            $table->string('beneficiary_name', 120)->nullable();
            $table->string('beneficiary_national_code', 20)->nullable();
            $table->string('beneficiary_phone', 20)->nullable();
            $table->string('support_type', 24)->default('facility'); // facility | service | grant | training | equipment
            $table->unsignedBigInteger('requested_amount')->default(0);
            $table->unsignedBigInteger('approved_amount')->default(0);
            $table->unsignedInteger('quantity')->default(1);
            $table->string('status', 24)->default('introduced')->index(); // introduced | under_review | approved | funded | active | rejected
            $table->json('attributes_json')->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->boolean('is_demo')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('village_elements');
        Schema::dropIfExists('village_element_types');
        Schema::dropIfExists('village_profiles');
        Schema::dropIfExists('company_indicators');

        Schema::table('villages', function (Blueprint $table) {
            $cols = [
                'workflow_stage',
                'assigned_kamarbasteh_id',
                'target_company_id',
                'nominated_by',
                'general_human_score',
                'general_ai_score',
                'special_human_score',
                'special_ai_score',
            ];
            foreach ($cols as $col) {
                if (Schema::hasColumn('villages', $col)) {
                    if (in_array($col, ['assigned_kamarbasteh_id', 'target_company_id', 'nominated_by'], true)) {
                        $table->dropConstrainedForeignId($col);
                    } else {
                        $table->dropColumn($col);
                    }
                }
            }
        });
    }
};
