<?php

namespace App\Modules\AIProxy\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\AIProxy\Services\AiGatewayService;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AiProxyController extends Controller
{
    public function __construct(private readonly AiGatewayService $aiGateway)
    {
    }

    public function assistantQuery(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'query' => ['required', 'string', 'min:2', 'max:2000'],
        ]);

        $user = $request->user();
        $scope = AbacScope::forUser($user);

        $result = $this->aiGateway->ragQuery($validated['query'], $scope, 'internal');

        AuditLogger::log('ai.assistant_query', $user->id, 'ai_query', null, [
            'roles' => $scope->roles,
            'blocked' => (bool) ($result['blocked'] ?? false),
            'fallback_used' => (bool) ($result['fallback_used'] ?? false),
        ], $request, 200);

        return ApiResponse::success($result);
    }

    public function anomaliesScan(Request $request): JsonResponse
    {
        $user = $request->user();
        $scope = AbacScope::forUser($user);

        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'company_pm', 'supervisor', 'evaluator'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'اجرای اسکن مغایرت هوشمند برای نقش شما مجاز نیست.', [], 403);
        }

        $result = $this->aiGateway->scanAnomalies($scope);

        AuditLogger::log('ai.anomalies_scan', $user->id, 'ai_scan', null, [
            'anomalies_count' => $result['anomalies_count'],
        ], $request, 200);

        return ApiResponse::success($result);
    }
}
