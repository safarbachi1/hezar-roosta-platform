<?php

namespace App\Support;

use App\Modules\IAM\Models\AuditLog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AuditLogger
{
    public const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

    public static function log(
        string $action,
        ?int $userId = null,
        ?string $entityType = null,
        string|int|null $entityId = null,
        array $metadata = [],
        ?Request $request = null,
        ?int $statusCode = null
    ): AuditLog {
        $req = $request ?? (app()->bound('request') ? request() : null);

        return DB::transaction(function () use (
            $action,
            $userId,
            $entityType,
            $entityId,
            $metadata,
            $req,
            $statusCode
        ) {
            $last = AuditLog::query()->orderByDesc('id')->lockForUpdate()->first();
            $prevHash = $last ? $last->row_hash : self::GENESIS_HASH;
            $createdAt = now();
            $createdAtStr = $createdAt->format('Y-m-d H:i:s');

            $payload = [
                'prev_hash' => $prevHash,
                'user_id' => $userId,
                'action' => $action,
                'entity_type' => $entityType,
                'entity_id' => $entityId !== null ? (string) $entityId : null,
                'ip_address' => $req?->ip(),
                'method' => $req?->method(),
                'path' => $req ? '/' . ltrim($req->path(), '/') : null,
                'status_code' => $statusCode,
                'metadata' => self::normalizeMetadata($metadata),
                'created_at' => $createdAtStr,
            ];

            $rowHash = self::computeHash($payload);

            return AuditLog::create([
                'user_id' => $userId,
                'action' => $action,
                'entity_type' => $entityType,
                'entity_id' => $payload['entity_id'],
                'ip_address' => $payload['ip_address'],
                'user_agent' => $req ? substr((string) $req->userAgent(), 0, 500) : null,
                'method' => $payload['method'],
                'path' => $payload['path'],
                'status_code' => $statusCode,
                'metadata' => $payload['metadata'],
                'prev_hash' => $prevHash,
                'row_hash' => $rowHash,
                'created_at' => $createdAtStr,
            ]);
        });
    }

    public static function computeHash(array $payload): string
    {
        ksort($payload);
        $encoded = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        return hash('sha256', $encoded ?: '');
    }

    public static function verifyChain(): array
    {
        $logs = AuditLog::query()->orderBy('id')->get();
        $expectedPrev = self::GENESIS_HASH;
        $brokenAtId = null;
        $checked = 0;

        foreach ($logs as $log) {
            $checked++;
            if ($log->prev_hash !== $expectedPrev) {
                $brokenAtId = $log->id;
                break;
            }

            $payload = [
                'prev_hash' => $log->prev_hash,
                'user_id' => $log->user_id,
                'action' => $log->action,
                'entity_type' => $log->entity_type,
                'entity_id' => $log->entity_id,
                'ip_address' => $log->ip_address,
                'method' => $log->method,
                'path' => $log->path,
                'status_code' => $log->status_code,
                'metadata' => self::normalizeMetadata($log->metadata ?? []),
                'created_at' => $log->created_at->format('Y-m-d H:i:s'),
            ];

            if (! hash_equals($log->row_hash, self::computeHash($payload))) {
                $brokenAtId = $log->id;
                break;
            }

            $expectedPrev = $log->row_hash;
        }

        return [
            'valid' => $brokenAtId === null,
            'checked_records' => $checked,
            'broken_at_id' => $brokenAtId,
        ];
    }

    private static function normalizeMetadata(array $metadata): array
    {
        array_walk_recursive($metadata, function (&$value) {
            if ($value instanceof \DateTimeInterface) {
                $value = $value->format('Y-m-d H:i:s');
            }
        });
        ksort($metadata);

        return $metadata;
    }
}
