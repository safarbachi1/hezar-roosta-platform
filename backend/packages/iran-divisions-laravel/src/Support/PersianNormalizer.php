<?php

namespace IranGeo\LaravelDivisions\Support;

final class PersianNormalizer
{
    public static function normalize(?string $value): string
    {
        $value = trim((string) $value);

        $map = [
            'ي' => 'ی', 'ى' => 'ی',
            'ك' => 'ک',
            'ۀ' => 'ه', 'ة' => 'ه',
            'أ' => 'ا', 'إ' => 'ا', 'ٱ' => 'ا',
            'ؤ' => 'و',
            'ـ' => '',
            '٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4',
            '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
            '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4',
            '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9',
        ];

        $value = strtr($value, $map);
        $value = preg_replace('/[\x{064B}-\x{065F}\x{0670}]/u', '', $value) ?? $value;

        // ZWNJ is ignored for matching only; the original display name is retained.
        $value = str_replace("\u{200C}", '', $value);
        $value = preg_replace('/\s+/u', ' ', $value) ?? $value;

        return function_exists('mb_strtolower')
            ? mb_strtolower(trim($value), 'UTF-8')
            : strtolower(trim($value));
    }
}
