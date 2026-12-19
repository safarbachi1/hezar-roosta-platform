<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('investment_opportunities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('village_id')->constrained('villages')->cascadeOnDelete();
            $table->foreignId('organization_id')->nullable()->constrained('organizations')->nullOnDelete();
            $table->foreignId('project_id')->nullable()->constrained('projects')->nullOnDelete();
            $table->string('code', 40)->unique();
            $table->string('title');
            $table->string('sector', 32)->default('agriculture')->index(); // agriculture | livestock | fisheries | tourism
            $table->text('summary');
            $table->longText('description')->nullable();

            // Stored in Toman for clear public & investor presentation
            $table->unsignedBigInteger('required_capital')->default(0);
            $table->unsignedBigInteger('min_investment')->default(0);
            $table->unsignedBigInteger('raised_capital')->default(0);
            $table->decimal('expected_roi_pct', 5, 2)->nullable();
            $table->unsignedInteger('payback_months')->nullable();
            $table->string('risk_level', 16)->default('medium'); // low | medium | high

            $table->boolean('ai_generated')->default(false);
            $table->decimal('ai_confidence_score', 5, 2)->nullable();
            $table->json('ai_analysis_json')->nullable();

            $table->string('cover_image_url')->nullable();
            $table->json('gallery_json')->nullable();

            $table->string('status', 24)->default('pending_review')->index(); // draft | pending_review | published | funded | closed
            $table->boolean('is_featured')->default(false)->index();
            $table->timestamp('published_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->boolean('is_demo')->default(false);
            $table->timestamps();
        });

        Schema::create('investment_inquiries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('opportunity_id')->constrained('investment_opportunities')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->string('tracking_code', 32)->unique();
            $table->string('full_name', 120);
            $table->string('phone', 20);
            $table->string('email', 160)->nullable();
            $table->string('company_or_org', 160)->nullable();
            $table->unsignedBigInteger('estimated_budget')->default(0);
            $table->string('inquiry_type', 24)->default('register_interest'); // register_interest | question | meeting_request
            $table->text('question_text')->nullable();
            $table->string('status', 24)->default('new')->index(); // new | contacted | negotiating | approved | closed
            $table->text('admin_response')->nullable();
            $table->text('internal_notes')->nullable();
            $table->timestamp('responded_at')->nullable();
            $table->boolean('is_demo')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('investment_inquiries');
        Schema::dropIfExists('investment_opportunities');
    }
};
