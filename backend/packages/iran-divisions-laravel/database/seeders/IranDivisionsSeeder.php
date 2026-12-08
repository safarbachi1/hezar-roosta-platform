<?php

namespace IranGeo\LaravelDivisions\Database\Seeders;

use Illuminate\Database\Seeder;
use IranGeo\LaravelDivisions\Services\IranDivisionImporter;

class IranDivisionsSeeder extends Seeder
{
    public function run(): void
    {
        $year = (int) config('iran-divisions.default_year', 1404);
        $importer = app(IranDivisionImporter::class);
        $file = $importer->downloadSource($year);

        $importer->importCsv($file, $year, $importer->sourceUrl($year));
    }
}
