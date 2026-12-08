<?php

namespace IranGeo\LaravelDivisions\Tests\Unit;

use IranGeo\LaravelDivisions\Enums\DivisionType;
use PHPUnit\Framework\TestCase;

class DivisionTypeTest extends TestCase
{
    public function test_urban_zone_is_a_separate_type_not_a_city(): void
    {
        $this->assertSame(5, DivisionType::CITY->value);
        $this->assertSame(7, DivisionType::URBAN_ZONE->value);
        $this->assertSame('منطقه شهری', DivisionType::URBAN_ZONE->label());
    }
}
