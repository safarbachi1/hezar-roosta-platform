<?php

namespace IranGeo\LaravelDivisions\Enums;

enum DivisionType: int
{
    case COUNTRY = 0;
    case PROVINCE = 1;
    case COUNTY = 2;
    case DISTRICT = 3;
    case RURAL_DISTRICT = 4;
    case CITY = 5;
    case SETTLEMENT = 6;
    case URBAN_ZONE = 7;

    public function label(): string
    {
        return match ($this) {
            self::COUNTRY => 'کشور',
            self::PROVINCE => 'استان',
            self::COUNTY => 'شهرستان',
            self::DISTRICT => 'بخش',
            self::RURAL_DISTRICT => 'دهستان',
            self::CITY => 'شهر',
            self::SETTLEMENT => 'آبادی',
            self::URBAN_ZONE => 'منطقه شهری',
        };
    }

    public static function labels(): array
    {
        $labels = [];
        foreach (self::cases() as $case) {
            $labels[$case->value] = $case->label();
        }

        return $labels;
    }
}
