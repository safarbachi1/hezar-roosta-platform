<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('national_id', 20)->nullable()->after('phone');
            $table->string('education', 80)->nullable()->after('national_id');
            $table->string('province_name', 120)->nullable()->after('education');
            $table->string('county_name', 120)->nullable()->after('province_name');
            $table->string('village_name', 120)->nullable()->after('county_name');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['national_id', 'education', 'province_name', 'county_name', 'village_name']);
        });
    }
};
