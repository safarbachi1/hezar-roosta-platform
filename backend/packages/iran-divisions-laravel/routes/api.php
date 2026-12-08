<?php

use Illuminate\Support\Facades\Route;
use IranGeo\LaravelDivisions\Http\Controllers\IranDivisionController;

Route::middleware(config('iran-divisions.middleware', ['api']))
    ->prefix(trim((string) config('iran-divisions.route_prefix', 'api/v1/geo'), '/'))
    ->name('iran-divisions.')
    ->group(function () {
        Route::get('/provinces', [IranDivisionController::class, 'provinces'])->name('provinces');
        Route::get('/search', [IranDivisionController::class, 'search'])->name('search');
        Route::get('/meta', [IranDivisionController::class, 'meta'])->name('meta');

        Route::get('/{id}/children', [IranDivisionController::class, 'children'])
            ->whereNumber('id')->name('children');
        Route::get('/{id}/path', [IranDivisionController::class, 'path'])
            ->whereNumber('id')->name('path');
        Route::get('/{id}/descendants', [IranDivisionController::class, 'descendants'])
            ->whereNumber('id')->name('descendants');
        Route::get('/{id}', [IranDivisionController::class, 'show'])
            ->whereNumber('id')->name('show');
    });
