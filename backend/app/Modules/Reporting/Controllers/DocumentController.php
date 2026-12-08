<?php

namespace App\Modules\Reporting\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Reporting\Models\SavedDocument;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DocumentController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = SavedDocument::query()
            ->with(['village:id,name,code', 'project:id,code,title'])
            ->orderByDesc('id');

        if ($type = $request->input('doc_type')) {
            $query->where('doc_type', $type);
        }

        $docs = $query->paginate((int) $request->input('per_page', 30));

        return ApiResponse::success($docs->items(), [
            'page' => $docs->currentPage(),
            'total' => $docs->total(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'doc_type' => ['nullable', 'string', 'max:64'],
            'format' => ['nullable', 'string', 'max:24'],
            'village_id' => ['nullable', 'integer', 'exists:villages,id'],
            'project_id' => ['nullable', 'integer', 'exists:projects,id'],
            'metadata_json' => ['nullable', 'array'],
            'content_html' => ['required', 'string'],
        ]);

        $doc = SavedDocument::create([
            'title' => $validated['title'],
            'doc_type' => $validated['doc_type'] ?? 'village_evaluation',
            'format' => $validated['format'] ?? 'html_rtl',
            'village_id' => $validated['village_id'] ?? null,
            'project_id' => $validated['project_id'] ?? null,
            'created_by' => $request->user()->id,
            'author_name' => $request->user()->name,
            'metadata_json' => $validated['metadata_json'] ?? null,
            'content_html' => $validated['content_html'],
        ]);

        AuditLogger::log('document.saved', $request->user()->id, 'saved_document', $doc->id, [
            'doc_type' => $doc->doc_type,
        ], $request, 201);

        return ApiResponse::success($doc, [], 201);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $doc = SavedDocument::findOrFail($id);
        $scope = AbacScope::forUser($request->user());
        if ($doc->created_by !== $request->user()->id && ! $scope->hasRole(['holding_admin', 'holding_exec'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'شما مجوز حذف این سند را ندارید.', [], 403);
        }

        $doc->delete();

        return ApiResponse::success(['deleted' => true]);
    }
}
