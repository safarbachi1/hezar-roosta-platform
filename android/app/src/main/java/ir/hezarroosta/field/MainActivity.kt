package ir.hezarroosta.field

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudSync
import androidx.compose.material.icons.filled.EditNote
import androidx.compose.material.icons.filled.Logout
import androidx.compose.material.icons.filled.Villa
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import ir.hezarroosta.field.ui.FieldReportFormScreen
import ir.hezarroosta.field.ui.LoginScreen
import ir.hezarroosta.field.ui.MainViewModel
import ir.hezarroosta.field.ui.SyncQueueScreen
import ir.hezarroosta.field.ui.TasksAndVillagesScreen
import ir.hezarroosta.field.ui.theme.HezarRoostaTheme

class MainActivity : ComponentActivity() {

    private val viewModel: MainViewModel by viewModels {
        MainViewModel.Factory((application as HezarRoostaApp).repository)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            HezarRoostaTheme {
                HezarRoostaRootScreen(viewModel)
            }
        }
    }
}

private enum class FieldRoute(val route: String, val label: String) {
    TASKS("tasks", "وظایف و روستاها"),
    REPORT("report", "ثبت گزارش"),
    SYNC("sync", "صف همگام‌سازی")
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun HezarRoostaRootScreen(viewModel: MainViewModel) {
    val loginState by viewModel.loginState.collectAsState()
    val villages by viewModel.villages.collectAsState()
    val projects by viewModel.projects.collectAsState()
    val milestones by viewModel.milestones.collectAsState()
    val drafts by viewModel.drafts.collectAsState()
    val conflicts by viewModel.conflicts.collectAsState()
    val auditHistory by viewModel.auditHistory.collectAsState()
    val pendingCount by viewModel.pendingCount.collectAsState()
    val conflictCount by viewModel.conflictCount.collectAsState()
    val reportState by viewModel.reportState.collectAsState()
    val banner by viewModel.statusBanner.collectAsState()

    if (loginState.activeSession == null) {
        LoginScreen(
            state = loginState,
            onLoginClick = viewModel::login,
            onUnlockOfflineClick = viewModel::unlockOffline,
            onDemoPreviewClick = viewModel::enterOfflineDemoPreview
        )
        return
    }

    val navController = rememberNavController()
    val snackbarHostState = remember { SnackbarHostState() }
    var selectedProjectId by remember { mutableStateOf<Long?>(null) }

    LaunchedEffect(banner) {
        val msg = banner
        if (!msg.isNullOrBlank()) {
            snackbarHostState.showSnackbar(msg)
            viewModel.dismissBanner()
        }
    }

    val navBackStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = navBackStackEntry?.destination?.route

    Scaffold(
        snackbarHost = { SnackbarHost(hostState = snackbarHostState) },
        topBar = {
            TopAppBar(
                title = { Text("طرح هزار روستا | ${loginState.activeSession?.fullName.orEmpty()}") },
                actions = {
                    IconButton(onClick = viewModel::logout) {
                        Icon(Icons.Default.Logout, contentDescription = "خروج")
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = currentRoute == FieldRoute.TASKS.route,
                    onClick = {
                        navController.navigate(FieldRoute.TASKS.route) {
                            launchSingleTop = true
                        }
                    },
                    icon = { Icon(Icons.Default.Villa, contentDescription = null) },
                    label = { Text(FieldRoute.TASKS.label) }
                )
                NavigationBarItem(
                    selected = currentRoute == FieldRoute.REPORT.route,
                    onClick = {
                        viewModel.clearReportFeedback()
                        navController.navigate(FieldRoute.REPORT.route) {
                            launchSingleTop = true
                        }
                    },
                    icon = { Icon(Icons.Default.EditNote, contentDescription = null) },
                    label = { Text(FieldRoute.REPORT.label) }
                )
                NavigationBarItem(
                    selected = currentRoute == FieldRoute.SYNC.route,
                    onClick = {
                        navController.navigate(FieldRoute.SYNC.route) {
                            launchSingleTop = true
                        }
                    },
                    icon = {
                        val badgeCount = pendingCount + conflictCount
                        BadgedBox(
                            badge = {
                                if (badgeCount > 0) {
                                    Badge { Text(badgeCount.toString()) }
                                }
                            }
                        ) {
                            Icon(Icons.Default.CloudSync, contentDescription = null)
                        }
                    },
                    label = { Text(FieldRoute.SYNC.label) }
                )
            }
        }
    ) { padding ->
        NavHost(
            navController = navController,
            startDestination = FieldRoute.TASKS.route,
            modifier = Modifier.padding(padding)
        ) {
            composable(FieldRoute.TASKS.route) {
                TasksAndVillagesScreen(
                    villages = villages,
                    projects = projects,
                    milestones = milestones,
                    pendingCount = pendingCount,
                    conflictCount = conflictCount,
                    onRefreshBootstrap = viewModel::refreshFromServerOrFallback,
                    onOpenReportForm = { project ->
                        selectedProjectId = project.id
                        viewModel.clearReportFeedback()
                        navController.navigate(FieldRoute.REPORT.route)
                    },
                    onOpenSyncQueue = {
                        navController.navigate(FieldRoute.SYNC.route)
                    }
                )
            }
            composable(FieldRoute.REPORT.route) {
                FieldReportFormScreen(
                    projects = projects,
                    milestones = milestones,
                    selectedProjectId = selectedProjectId,
                    uiState = reportState,
                    onCapturedGps = viewModel::setCapturedGps,
                    onCapturedPhoto = viewModel::setCapturedPhoto,
                    onSubmitReport = viewModel::submitFieldReport,
                    onNavigateToSyncQueue = {
                        navController.navigate(FieldRoute.SYNC.route)
                    }
                )
            }
            composable(FieldRoute.SYNC.route) {
                SyncQueueScreen(
                    drafts = drafts,
                    conflicts = conflicts,
                    auditHistory = auditHistory,
                    onSyncNow = viewModel::triggerSyncNow,
                    onRetryDraft = viewModel::retryDraft,
                    onResolveAcceptServer = viewModel::resolveConflictAcceptServer,
                    onResolveRequeueLocal = viewModel::resolveConflictRequeueLocal
                )
            }
        }
    }
}
