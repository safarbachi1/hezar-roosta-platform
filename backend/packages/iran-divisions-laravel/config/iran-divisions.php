<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Default snapshot
    |--------------------------------------------------------------------------
    |
    | Source IDs can change between annual snapshots. Keep source_year in
    | every query and never assume a source ID is globally permanent.
    |
    */
    'default_year' => (int) env('IRAN_DIVISIONS_YEAR', 1404),

    'source_version' => '3.0.0',

    'source_url_template' => env(
        'IRAN_DIVISIONS_SOURCE_URL',
        'https://raw.githubusercontent.com/Hameds/IranCountryDivisions/main/data/{year}/iran.csv'
    ),

    'download_directory' => 'iran-divisions',

    'chunk_size' => 500,

    'cache_ttl' => (int) env('IRAN_DIVISIONS_CACHE_TTL', 3600),

    'route_prefix' => env('IRAN_DIVISIONS_ROUTE_PREFIX', 'api/v1/geo'),

    'middleware' => ['api'],

    /*
     * Expected counts for the official 1404 snapshot published in the
     * source repository. This catches incomplete downloads or changed files.
     * Add/update a year only after checking that year's source metadata.
     */
    'expected_counts' => [
        1404 => [
            0 => 1,
            1 => 31,
            2 => 484,
            3 => 1193,
            4 => 2777,
            5 => 1481,
            6 => 99317,
            7 => 191,
        ],
    ],

    'types' => [
        0 => 'کشور',
        1 => 'استان',
        2 => 'شهرستان',
        3 => 'بخش',
        4 => 'دهستان',
        5 => 'شهر',
        6 => 'آبادی',
        7 => 'منطقه شهری',
    ],
];
