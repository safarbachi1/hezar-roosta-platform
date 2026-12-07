<?php

namespace App\Modules\Projects\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Projects\Models\Project;
use App\Modules\Projects\Models\UploadedFile;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use App\Support\FileSecurityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class FileUploadController extends Controller
{
    public function __construct(private readonly FileSecurityService $fileSecurity)
    {
    }

    public function upload(Request $request): JsonResponse
    {
        $request->validate([
            'file' => ['required', 'file'],
            'entity_type' => ['nullable', 'string', 'max:48'],
            'entity_id' => ['nullable', 'integer'],
            'classification' => ['nullable', 'in:public,internal,confidential'],
        ]);

        $record = $this->fileSecurity->store(
            $request->file('file'),
            $request->user()->id,
            $request->input('entity_type'),
            $request->input('entity_id') ? (int) $request->input('entity_id') : null,
            $request->input('classification', 'internal')
        );

        AuditLogger::log('file.uploaded', $request->user()->id, 'uploaded_file', $record->id, [
            'uuid' => $record->uuid,
            'mime_type' => $record->mime_type,
            'size_bytes' => $record->size_bytes,
        ], $request, 201);

        return ApiResponse::success([
            'uuid' => $record->uuid,
            'original_name' => $record->original_name,
            'mime_type' => $record->mime_type,
            'extension' => $record->extension,
            'size_bytes' => $record->size_bytes,
            'sha256' => $record->sha256,
            'classification' => $record->classification,
        ], [], 201);
    }

    public function download(Request $request, string $uuid): StreamedResponse|JsonResponse
    {
        $file = UploadedFile::where('uuid', $uuid)->firstOrFail();
        $scope = AbacScope::forUser($request->user());

        if ($file->entity_type === 'project' || $file->entity_type === 'project_report') {
            $project = $file->entity_id ? Project::find($file->entity_id) : null;
            if ($project && ! $scope->canAccessProject($project)) {
                return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به این فایل مجاز نیست.', [], 403);
            }
        }

        if (! Storage::disk($file->disk)->exists($file->stored_path)) {
            return ApiResponse::error('NOT_FOUND', 'فایل در مخزن خصوصی یافت نشد.', [], 404);
        }

        return Storage::disk($file->disk)->download($file->stored_path, $file->original_name);
    }
}
