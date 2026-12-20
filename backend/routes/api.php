<?php

use App\Modules\AIProxy\Controllers\AiProxyController;
use App\Modules\Effectiveness\Controllers\EffectivenessController;
use App\Modules\GIS\Controllers\GisController;
use App\Modules\IAM\Controllers\AuthController;
use App\Modules\IAM\Controllers\IamController;
use App\Modules\IAM\Controllers\SystemSettingsController;
use App\Modules\Investments\Controllers\InvestmentOpportunityController;
use App\Modules\Projects\Controllers\DiscrepancyController;
use App\Modules\Projects\Controllers\FileUploadController;
use App\Modules\Projects\Controllers\MilestoneController;
use App\Modules\Projects\Controllers\ProjectController;
use App\Modules\Projects\Controllers\ReportController;
use App\Modules\PublicPortal\Controllers\PublicPortalController;
use App\Modules\Reporting\Controllers\DocumentController;
use App\Modules\Reporting\Controllers\ReportingController;
use App\Modules\Reporting\Controllers\TopPerformersController;
use App\Modules\Support\Controllers\InternalMessageController;
use App\Modules\Support\Controllers\NotificationController;
use App\Modules\Support\Controllers\TicketController;
use App\Modules\Sync\Controllers\SyncController;
use App\Modules\Villages\Controllers\KamarbastehController;
use App\Modules\Villages\Controllers\ScoringCriterionController;
use App\Modules\Villages\Controllers\VillageController;
use App\Modules\Villages\Controllers\VillageWorkflowController;
use App\Support\ApiResponse;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('/health', fn () => ApiResponse::success([
        'status' => 'ok',
        'service' => 'hezar-roosta-backend',
        'version' => 'v1',
    ]));

    Route::get('/openapi.json', function () {
        $path = public_path('openapi.yaml');
        if (! file_exists($path)) {
            return ApiResponse::error('NOT_FOUND', 'مستند OpenAPI یافت نشد.', [], 404);
        }

        return response()->json(\Symfony\Component\Yaml\Yaml::parseFile($path));
    });

    // Auth (public login, register, SMS OTP & MFA verify with rate limiting)
    Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:login');
    Route::post('/auth/register', [AuthController::class, 'register'])->middleware('throttle:login');
    Route::post('/auth/otp/request', [AuthController::class, 'requestOtp'])->middleware('throttle:login');
    Route::post('/auth/otp/verify', [AuthController::class, 'verifyOtp'])->middleware('throttle:login');
    Route::post('/auth/mfa/verify', [AuthController::class, 'verifyMfa'])->middleware('throttle:login');

    // Public People's Portal (Strict Allowlist DTOs)
    Route::prefix('public')->group(function () {
        Route::get('/overview', [PublicPortalController::class, 'overview']);
        Route::get('/top-performers', [TopPerformersController::class, 'publicIndex']);
        Route::get('/portal-config', [SystemSettingsController::class, 'portalConfig']);
        Route::get('/registration-config', [SystemSettingsController::class, 'registrationConfig']);
        Route::get('/map', [PublicPortalController::class, 'map']);
        Route::get('/heatmaps', [\App\Modules\GIS\Controllers\GisController::class, 'heatmaps']);
        Route::get('/geo-hierarchy', [PublicPortalController::class, 'geoHierarchy']);
        Route::get('/villages', [PublicPortalController::class, 'villages']);
        Route::get('/villages/{id}', [PublicPortalController::class, 'showVillage'])->whereNumber('id');
        Route::post('/villages/ai-profile', [PublicPortalController::class, 'villageAiProfile']);
        Route::get('/projects', [PublicPortalController::class, 'projects']);
        Route::get('/projects/{id}', [PublicPortalController::class, 'showProject'])->whereNumber('id');
        Route::post('/feedback', [PublicPortalController::class, 'submitFeedback'])->middleware('throttle:public-feedback');
        Route::get('/feedback/{tracking_code}', [PublicPortalController::class, 'trackFeedback']);
        Route::get('/investments', [InvestmentOpportunityController::class, 'publicIndex']);
        Route::get('/investments/track/{tracking_code}', [InvestmentOpportunityController::class, 'trackPublicInquiry']);
        Route::get('/investments/{id}', [InvestmentOpportunityController::class, 'publicShow'])->whereNumber('id');
        Route::post('/investments/{id}/inquiries', [InvestmentOpportunityController::class, 'submitPublicInquiry'])->whereNumber('id')->middleware('throttle:public-feedback');
        Route::post('/ai-ask', [PublicPortalController::class, 'aiAsk'])->middleware('throttle:ai-gateway');
    });

    // Authenticated API v1 Routes
    Route::middleware('auth:sanctum')->group(function () {
        Route::post('/auth/logout', [AuthController::class, 'logout']);
        Route::get('/auth/me', [AuthController::class, 'me']);

        // IAM
        Route::prefix('iam')->group(function () {
            Route::get('/organizations', [IamController::class, 'organizations']);
            Route::post('/organizations', [IamController::class, 'storeOrganization']);
            Route::put('/organizations/{id}', [IamController::class, 'updateOrganization'])->whereNumber('id');
            Route::get('/provinces', [IamController::class, 'provinces']);
            Route::get('/roles', [IamController::class, 'roles']);
            Route::post('/roles', [IamController::class, 'storeRole']);
            Route::put('/roles/{id}', [IamController::class, 'updateRole'])->whereNumber('id');
            Route::get('/users', [IamController::class, 'users']);
            Route::post('/users', [IamController::class, 'storeUser']);
            Route::put('/users/{id}', [IamController::class, 'updateUser'])->whereNumber('id');
            Route::post('/users/{id}/send-sms', [IamController::class, 'sendUserSms'])->whereNumber('id');
            Route::patch('/users/{id}/status', [IamController::class, 'updateUserStatus'])->whereNumber('id');
            Route::put('/users/{id}/assignments', [IamController::class, 'updateAssignments'])->whereNumber('id');
            Route::get('/sessions', [IamController::class, 'sessions']);
            Route::delete('/sessions/{id}', [IamController::class, 'revokeSession'])->whereNumber('id');
            Route::get('/security-summary', [IamController::class, 'securitySummary']);
            Route::get('/audit-logs', [IamController::class, 'auditLogs']);
            Route::get('/settings/integrations', [SystemSettingsController::class, 'integrations']);
            Route::put('/settings/integrations', [SystemSettingsController::class, 'updateIntegrations']);
            Route::put('/settings/portal-config', [SystemSettingsController::class, 'updatePortalConfig']);
            Route::put('/settings/registration-fields', [SystemSettingsController::class, 'updateRegistrationConfig']);
            Route::post('/settings/test-kavenegar', [SystemSettingsController::class, 'testKavenegar']);
            Route::post('/settings/test-openai', [SystemSettingsController::class, 'testOpenAi']);
        });

        // Villages & Selection (static routes before {id})
        Route::get('/villages/scoring-criteria', [ScoringCriterionController::class, 'index']);
        Route::put('/villages/scoring-criteria', [ScoringCriterionController::class, 'update']);
        Route::get('/villages/workflow/summary', [VillageWorkflowController::class, 'summary']);
        Route::get('/kamarbasteh/hierarchy', [KamarbastehController::class, 'hierarchy']);
        Route::get('/villages/company-indicators', [VillageWorkflowController::class, 'indicatorsIndex']);
        Route::post('/villages/company-indicators', [VillageWorkflowController::class, 'indicatorsStore']);
        Route::delete('/villages/company-indicators/{id}', [VillageWorkflowController::class, 'indicatorsDestroy'])->whereNumber('id');
        Route::post('/villages/nominate', [VillageWorkflowController::class, 'nominate']);
        Route::get('/villages/element-types', [VillageWorkflowController::class, 'elementTypesIndex']);
        Route::post('/villages/element-types', [VillageWorkflowController::class, 'elementTypesStore']);
        Route::delete('/villages/element-types/{id}', [VillageWorkflowController::class, 'elementTypesDestroy'])->whereNumber('id');
        Route::patch('/village-elements/{elementId}', [VillageWorkflowController::class, 'elementsUpdate'])->whereNumber('elementId');

        Route::get('/villages', [VillageController::class, 'index']);
        Route::post('/villages', [VillageController::class, 'store']);
        Route::get('/villages/{id}', [VillageController::class, 'show'])->whereNumber('id');
        Route::put('/villages/{id}', [VillageController::class, 'update'])->whereNumber('id');
        Route::post('/villages/{id}/recalculate-score', [VillageController::class, 'recalculateScore'])->whereNumber('id');
        Route::post('/villages/{id}/reviews', [VillageController::class, 'storeReview'])->whereNumber('id');
        Route::get('/villages/{id}/dossier', [VillageWorkflowController::class, 'dossier'])->whereNumber('id');
        Route::post('/villages/{id}/assign-kamarbasteh', [VillageWorkflowController::class, 'assignKamarbasteh'])->whereNumber('id');
        Route::post('/villages/{id}/profiles/ai-score', [VillageWorkflowController::class, 'aiScore'])->whereNumber('id')->middleware('throttle:ai-gateway');
        Route::post('/villages/{id}/profiles', [VillageWorkflowController::class, 'submitProfile'])->whereNumber('id');
        Route::post('/villages/{id}/workflow/review', [VillageWorkflowController::class, 'reviewWorkflow'])->whereNumber('id');
        Route::get('/villages/{id}/elements', [VillageWorkflowController::class, 'elementsIndex'])->whereNumber('id');
        Route::post('/villages/{id}/elements', [VillageWorkflowController::class, 'elementsStore'])->whereNumber('id');

        // Operations & Projects
        Route::get('/projects', [ProjectController::class, 'index']);
        Route::post('/projects', [ProjectController::class, 'store']);
        Route::get('/projects/{id}', [ProjectController::class, 'show'])->whereNumber('id');
        Route::put('/projects/{id}', [ProjectController::class, 'update'])->whereNumber('id');
        Route::post('/projects/{id}/transition', [ProjectController::class, 'transition'])->whereNumber('id');
        Route::post('/projects/{id}/ai-evaluate', [ProjectController::class, 'aiEvaluate'])->whereNumber('id')->middleware('throttle:ai-gateway');

        Route::get('/projects/{id}/milestones', [MilestoneController::class, 'index'])->whereNumber('id');
        Route::post('/projects/{id}/milestones', [MilestoneController::class, 'store'])->whereNumber('id');
        Route::put('/milestones/{id}', [MilestoneController::class, 'update'])->whereNumber('id');

        Route::get('/projects/{id}/reports', [ReportController::class, 'index'])->whereNumber('id');
        Route::post('/projects/{id}/reports', [ReportController::class, 'store'])->whereNumber('id');
        Route::post('/reports/{id}/inspect', [ReportController::class, 'inspect'])->whereNumber('id');

        Route::post('/projects/{id}/discrepancies', [DiscrepancyController::class, 'store'])->whereNumber('id');
        Route::patch('/discrepancies/{id}', [DiscrepancyController::class, 'update'])->whereNumber('id');

        // Investment Opportunities & Investor Inquiries
        Route::get('/investments/inquiries/export', [InvestmentOpportunityController::class, 'exportInquiriesCsv']);
        Route::get('/investments/inquiries', [InvestmentOpportunityController::class, 'inquiriesIndex']);
        Route::post('/investments/ai-generate', [InvestmentOpportunityController::class, 'aiGenerate'])->middleware('throttle:ai-gateway');
        Route::get('/investments', [InvestmentOpportunityController::class, 'index']);
        Route::post('/investments', [InvestmentOpportunityController::class, 'store']);
        Route::put('/investments/{id}', [InvestmentOpportunityController::class, 'update'])->whereNumber('id');
        Route::patch('/investments/{id}/status', [InvestmentOpportunityController::class, 'updateStatus'])->whereNumber('id');
        Route::delete('/investments/{id}', [InvestmentOpportunityController::class, 'destroy'])->whereNumber('id');
        Route::get('/investments/{id}/inquiries', [InvestmentOpportunityController::class, 'inquiriesIndex'])->whereNumber('id');
        Route::patch('/investment-inquiries/{inquiryId}', [InvestmentOpportunityController::class, 'updateInquiry'])->whereNumber('inquiryId');

        // Private File Upload & Retrieval
        Route::post('/files/upload', [FileUploadController::class, 'upload']);
        Route::get('/files/{uuid}', [FileUploadController::class, 'download']);

        // GIS & Spatial
        Route::prefix('gis')->group(function () {
            Route::get('/layers', [GisController::class, 'layers']);
            Route::get('/heatmaps', [GisController::class, 'heatmaps']);
            Route::get('/analytics/density', [GisController::class, 'density']);
            Route::get('/analytics/compare', [GisController::class, 'compare']);
        });

        // Effectiveness & Sustainability
        Route::get('/projects/{id}/effectiveness', [EffectivenessController::class, 'show'])->whereNumber('id');
        Route::post('/projects/{id}/effectiveness/baseline', [EffectivenessController::class, 'storeBaseline'])->whereNumber('id');
        Route::post('/projects/{id}/effectiveness/evaluations', [EffectivenessController::class, 'storeEvaluation'])->whereNumber('id');
        Route::get('/analytics/effectiveness-summary', [EffectivenessController::class, 'summary']);

        // Support & Ticketing (static metrics route before {id})
        Route::get('/tickets/metrics/sla', [TicketController::class, 'slaMetrics']);
        Route::get('/tickets', [TicketController::class, 'index']);
        Route::post('/tickets', [TicketController::class, 'store']);
        Route::get('/tickets/{id}', [TicketController::class, 'show'])->whereNumber('id');
        Route::post('/tickets/{id}/assign', [TicketController::class, 'assign'])->whereNumber('id');
        Route::post('/tickets/{id}/messages', [TicketController::class, 'addMessage'])->whereNumber('id');
        Route::patch('/tickets/{id}/status', [TicketController::class, 'updateStatus'])->whereNumber('id');

        Route::get('/notifications', [NotificationController::class, 'index']);
        Route::post('/notifications/read-all', [NotificationController::class, 'markAllRead']);
        Route::post('/notifications/{id}/read', [NotificationController::class, 'markRead'])->whereNumber('id');
        Route::post('/notifications/broadcast', [NotificationController::class, 'broadcast']);

        // Internal Messaging
        Route::get('/messages/recipients', [InternalMessageController::class, 'recipients']);
        Route::get('/messages', [InternalMessageController::class, 'index']);
        Route::post('/messages', [InternalMessageController::class, 'store']);
        Route::post('/messages/{id}/read', [InternalMessageController::class, 'markRead'])->whereNumber('id');

        // Offline Mobile Sync
        Route::prefix('sync')->group(function () {
            Route::get('/bootstrap', [SyncController::class, 'bootstrap']);
            Route::post('/push', [SyncController::class, 'push']);
            Route::get('/conflicts', [SyncController::class, 'conflicts']);
            Route::post('/conflicts/{id}/resolve', [SyncController::class, 'resolveConflict'])->whereNumber('id');
        });

        // Reports & Exports & Documents
        Route::get('/analytics/top-performers', [TopPerformersController::class, 'index']);
        Route::get('/reports/dashboard', [ReportingController::class, 'dashboard']);
        Route::get('/reports/export', [ReportingController::class, 'export']);
        Route::get('/documents', [DocumentController::class, 'index']);
        Route::post('/documents', [DocumentController::class, 'store']);
        Route::delete('/documents/{id}', [DocumentController::class, 'destroy'])->whereNumber('id');

        // AI Assistant Gateway
        Route::prefix('ai')->middleware('throttle:ai-gateway')->group(function () {
            Route::post('/assistant/query', [AiProxyController::class, 'assistantQuery']);
            Route::post('/anomalies/scan', [AiProxyController::class, 'anomaliesScan']);
        });
    });
});
