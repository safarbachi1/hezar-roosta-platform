<?php

namespace App\Support;

use App\Modules\Projects\Models\UploadedFile as UploadedFileRecord;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class FileSecurityService
{
    /**
     * Validate magic bytes, MIME type, extension allowlist, and size limit,
     * then store securely outside web root on the private 'local' disk.
     */
    public function store(
        UploadedFile $file,
        ?int $userId = null,
        ?string $entityType = null,
        ?int $entityId = null,
        string $classification = 'internal'
    ): UploadedFileRecord {
        $maxBytes = config('hezar_roosta.upload.max_bytes', 10 * 1024 * 1024);
        $allowedExtensions = config('hezar_roosta.upload.allowed_extensions', ['jpg', 'jpeg', 'png', 'webp', 'pdf']);
        $allowedMimes = config('hezar_roosta.upload.allowed_mimes', ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

        if (! $file->isValid()) {
            throw ValidationException::withMessages(['file' => ['فایل آپلودشده معتبر نیست.']]);
        }

        $size = (int) $file->getSize();
        if ($size <= 0 || $size > $maxBytes) {
            throw ValidationException::withMessages(['file' => ['حجم فایل خارج از محدوده مجاز است.']]);
        }

        $extension = strtolower($file->getClientOriginalExtension());
        if (! in_array($extension, $allowedExtensions, true)) {
            throw ValidationException::withMessages(['file' => ['پسوند فایل مجاز نیست. پسوندهای مجاز: jpg, png, webp, pdf']]);
        }

        $realPath = $file->getRealPath();
        $rawContent = $realPath && is_readable($realPath) ? @file_get_contents($realPath) : $file->get();
        $rawHead = is_string($rawContent) ? substr($rawContent, 0, 512) : '';
        if ($rawHead === '') {
            throw ValidationException::withMessages(['file' => ['محتوای فایل قابل خواندن نیست.']]);
        }

        // Reject executable/script signatures regardless of extension
        $lowerHead = strtolower($rawHead);
        $dangerousSignatures = ['<?php', '<?=', '<script', '<svg', '<html', '#!/', "\x7fELF", 'MZ'];
        foreach ($dangerousSignatures as $sig) {
            if (str_starts_with($rawHead, $sig) || str_contains($lowerHead, '<script') || str_contains($lowerHead, '<?php')) {
                throw ValidationException::withMessages(['file' => ['محتوای فایل به‌عنوان فایل اجرایی یا اسکریپت شناسایی و رد شد.']]);
            }
        }

        $detectedMime = $this->detectMagicMime($rawHead, $realPath);
        if (! $detectedMime || ! in_array($detectedMime, $allowedMimes, true)) {
            throw ValidationException::withMessages(['file' => ['نوع واقعی فایل (Magic Bytes) با پسوندهای مجاز مطابقت ندارد.']]);
        }

        // Verify extension matches detected MIME
        if (! $this->extensionMatchesMime($extension, $detectedMime)) {
            throw ValidationException::withMessages(['file' => ['پسوند فایل با محتوای واقعی (MIME) هم‌خوانی ندارد.']]);
        }

        $uuid = (string) Str::uuid();
        $safeExt = $extension === 'jpeg' ? 'jpg' : $extension;
        $storedRelative = 'uploads/' . date('Y/m') . '/' . $uuid . '.' . $safeExt;

        Storage::disk('local')->putFileAs(
            'uploads/' . date('Y/m'),
            $file,
            $uuid . '.' . $safeExt
        );

        $sha256 = hash_file('sha256', $realPath) ?: '';

        return UploadedFileRecord::create([
            'uuid' => $uuid,
            'uploaded_by' => $userId,
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'original_name' => basename($file->getClientOriginalName()),
            'stored_path' => $storedRelative,
            'disk' => 'local',
            'mime_type' => $detectedMime,
            'extension' => $safeExt,
            'size_bytes' => $size,
            'sha256' => $sha256,
            'classification' => $classification,
            'is_demo' => false,
        ]);
    }

    private function detectMagicMime(string $head, string $realPath): ?string
    {
        // JPEG: FF D8 FF
        if (str_starts_with($head, "\xFF\xD8\xFF")) {
            return 'image/jpeg';
        }
        // PNG: 89 50 4E 47 0D 0A 1A 0A
        if (str_starts_with($head, "\x89PNG\r\n\x1A\n")) {
            return 'image/png';
        }
        // WebP: RIFF....WEBP
        if (strlen($head) >= 12 && substr($head, 0, 4) === 'RIFF' && substr($head, 8, 4) === 'WEBP') {
            return 'image/webp';
        }
        // PDF: %PDF-
        if (str_starts_with($head, '%PDF-')) {
            return 'application/pdf';
        }

        // Fallback to finfo if available
        if (function_exists('finfo_open')) {
            $finfo = finfo_open(FILEINFO_MIME_TYPE);
            if ($finfo) {
                $mime = finfo_file($finfo, $realPath);
                finfo_close($finfo);
                if (is_string($mime)) {
                    return $mime;
                }
            }
        }

        return null;
    }

    private function extensionMatchesMime(string $extension, string $mime): bool
    {
        return match ($mime) {
            'image/jpeg' => in_array($extension, ['jpg', 'jpeg'], true),
            'image/png' => $extension === 'png',
            'image/webp' => $extension === 'webp',
            'application/pdf' => $extension === 'pdf',
            default => false,
        };
    }
}
