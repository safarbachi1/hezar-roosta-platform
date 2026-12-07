<?php

namespace App\Modules\Support\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Support\Models\NotificationItem;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $items = NotificationItem::query()
            ->where('user_id', $request->user()->id)
            ->orderByDesc('id')
            ->paginate((int) $request->input('per_page', 30));

        return ApiResponse::success($items->items(), [
            'page' => $items->currentPage(),
            'total' => $items->total(),
            'unread_count' => NotificationItem::where('user_id', $request->user()->id)->where('status', 'unread')->count(),
        ]);
    }

    public function markRead(Request $request, int $id): JsonResponse
    {
        $item = NotificationItem::findOrFail($id);
        if ($item->user_id !== $request->user()->id) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'امکان تغییر اعلان کاربر دیگر وجود ندارد.', [], 403);
        }

        $item->update([
            'status' => 'read',
            'read_at' => now(),
        ]);

        return ApiResponse::success($item->fresh());
    }
}
