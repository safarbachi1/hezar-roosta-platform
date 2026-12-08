<?php

namespace IranGeo\LaravelDivisions\Tests\Unit;

use IranGeo\LaravelDivisions\Support\PersianNormalizer;
use PHPUnit\Framework\TestCase;

class PersianNormalizerTest extends TestCase
{
    public function test_it_normalizes_arabic_letters_and_digits(): void
    {
        $this->assertSame(
            'کرمانشاه 123',
            PersianNormalizer::normalize('كِرمانشاه ۱۲۳')
        );
    }

    public function test_it_ignores_zero_width_non_joiner_for_search(): void
    {
        $this->assertSame(
            PersianNormalizer::normalize('اسلام‌شهر'),
            PersianNormalizer::normalize('اسلامشهر')
        );
    }

    public function test_it_collapses_whitespace(): void
    {
        $this->assertSame('بندر عباس', PersianNormalizer::normalize('  بندر   عباس  '));
    }
}
