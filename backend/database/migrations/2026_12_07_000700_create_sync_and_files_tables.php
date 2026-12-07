<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('idempotency_keys', function (Blueprint $table) {
            $table->id();
            $table->string('key', 128)->unique();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('endpoint', 128);
            $table->string('request_hash', 64);
            $table->unsignedSmallInteger('response_status')->default(200);
            $table->longText('response_body');
            $table->timestamp('expires_at')->nullable();
            $table->timestamps();
        });

        Schema::create('sync_conflicts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('client_uuid', 64)->index();
            $table->string('entity_type', 48);
            $table->unsignedBigInteger('entity_id');
            $table->unsignedInteger('expected_version');
            $table->unsignedInteger('actual_version');
            $table->json('client_payload');
            $table->json('server_snapshot');
            $table->string('status', 24)->default('pending')->index(); // pending | accepted_client | kept_server | merged
            $table->foreignId('resolved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('resolved_at')->nullable();
            $table->text('resolution_notes')->nullable();
            $table->boolean('is_demo')->default(false);
            $table->timestamps();
        });

        Schema::create('uploaded_files', function (Blueprint $table) {
            $table->id();
            $table->string('uuid', 64)->unique();
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('entity_type', 48)->nullable();
            $table->unsignedBigInteger('entity_id')->nullable();
            $table->string('original_name');
            $table->string('stored_path');
            $table->string('disk', 32)->default('local');
            $table->string('mime_type', 96);
            $table->string('extension', 16);
            $table->unsignedBigInteger('size_bytes');
            $table->string('sha256', 64);
            $table->string('classification', 24)->default('internal');
            $table->boolean('is_demo')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('uploaded_files');
        Schema::dropIfExists('sync_conflicts');
        Schema::dropIfExists('idempotency_keys');
    }
};
