<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('iran_divisions', function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->unsignedSmallInteger('source_year');
            $table->unsignedBigInteger('source_id');
            $table->unsignedBigInteger('parent_source_id')->nullable();
            $table->unsignedBigInteger('parent_id')->nullable();

            $table->string('name', 200);
            $table->string('normalized_name', 191);
            $table->string('code', 12)->nullable();
            $table->unsignedTinyInteger('division_type');
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->unique(['source_year', 'source_id'], 'iran_divisions_source_unique');
            $table->index(['source_year', 'parent_id', 'division_type'], 'iran_divisions_parent_type_idx');
            $table->index(['source_year', 'division_type'], 'iran_divisions_type_idx');
            $table->index(['source_year', 'normalized_name'], 'iran_divisions_name_idx');
            $table->index(['source_year', 'code'], 'iran_divisions_code_idx');

            $table->foreign('parent_id')
                ->references('id')
                ->on('iran_divisions')
                ->nullOnDelete();
        });

        Schema::create('iran_division_aliases', function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->foreignId('division_id')
                ->constrained('iran_divisions')
                ->cascadeOnDelete();
            $table->string('alias', 200);
            $table->string('normalized_alias', 191);
            $table->string('source', 50)->default('manual');
            $table->timestamps();

            $table->unique(['division_id', 'normalized_alias'], 'iran_div_alias_unique');
            $table->index('normalized_alias', 'iran_div_alias_search_idx');
        });

        Schema::create('iran_division_imports', function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->unsignedSmallInteger('source_year')->unique();
            $table->string('source_version', 32)->nullable();
            $table->text('source_url')->nullable();
            $table->char('source_sha256', 64)->nullable();
            $table->unsignedInteger('total_rows')->default(0);
            $table->json('type_counts')->nullable();
            $table->string('status', 20)->default('pending');
            $table->timestamp('imported_at')->nullable();
            $table->text('last_error')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('iran_division_imports');
        Schema::dropIfExists('iran_division_aliases');
        Schema::dropIfExists('iran_divisions');
    }
};
