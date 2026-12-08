<?php

namespace IranGeo\LaravelDivisions\Providers;

use Illuminate\Support\ServiceProvider;
use IranGeo\LaravelDivisions\Console\Commands\ImportIranDivisionsCommand;
use IranGeo\LaravelDivisions\Services\IranDivisionImporter;
use IranGeo\LaravelDivisions\Services\IranDivisionService;

class IranDivisionsServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(
            __DIR__ . '/../../config/iran-divisions.php',
            'iran-divisions'
        );

        $this->app->singleton(IranDivisionService::class);
        $this->app->singleton(IranDivisionImporter::class);
    }

    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__ . '/../../database/migrations');
        $this->loadRoutesFrom(__DIR__ . '/../../routes/api.php');

        if ($this->app->runningInConsole()) {
            $this->commands([ImportIranDivisionsCommand::class]);

            $this->publishes([
                __DIR__ . '/../../config/iran-divisions.php' => config_path('iran-divisions.php'),
            ], 'iran-divisions-config');
        }
    }
}
