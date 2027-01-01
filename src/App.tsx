import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { isNativeApp } from './lib/api';
import { Award, WifiOff } from 'lucide-react';
import {
  type AlarmEntry,
  type AppSettings,
  type AttendanceStatus,
  type AutoPlanPreferences,
  type BodyScanSettings,
  type BookRecord,
  type CalisthenicsLog,
  type ChatMessage,
  type DailyHabitLog,
  type DisciplineState,
  type ExamDeadline,
  type ExerciseDefinition,
  type FlexibleGoal,
  type GateMockTest,
  type GateTopic,
  type GymRoutine,
  type GymSession,
  type JournalEntry,
  type LevelUpState,
  type MainRoute,
  type MeditationSession,
  type OutfitScanRecord,
  type BodyMeasurementEntry,
  type PostureScanRecord,
  type ProgressLogEntry,
  type RecoverySnapshot,
  type RelationshipLog,
  type RunRecord,
  type RunType,
  type SavedActivityCard,
  type StudyRecord,
  type SyncStatus,
  type TaskItem,
  type TaskStatus,
  type WakeUpAlarm,
  type WakeUpHistoryRecord,
  type WakeUpMissionType,
  type WakeUpSettings,
  type WellbeingConfig,
  type WorkspaceType,
  type PersonalMemoryEntry,
  CATEGORY_META,
  WORKSPACE_LABELS,
} from './types/levelup';
import {
  createDefaultBodyScanSettings,
  createSnapshot,
  getISOWeekKey,
  getMonthKey,
  loadState,
  makeId,
  normalizeState,
  todayISO,
} from './lib/storage';
import { isLikelyLevelUpBackup } from './lib/backupCrypto';
import {
  bootLoadDatabase,
  flushLocalMirrorNow,
  saveStateToDb,
} from './lib/localDb';
import { countStateRecords } from './lib/syncEngine';
import { alarmMatchesDay, expandRecurringTasksForDate } from './lib/timetableImport';
import {
  normalizeAttendanceTargetPct,
  removeAttendanceRecordForTask,
  upsertAttendanceRecord,
} from './lib/attendance';
import { normalizeExamDeadlines } from './lib/examDeadlines';
import { findSingleFreeSlotForBlock, normalizeAutoPlanPrefs } from './lib/freeSlotPlanner';
import {
  auth,
  fetchCloudBackup,
  pushCloudBackup,
  testConnection,
  type CloudBackupDoc,
} from './lib/firebase';
import { evaluateAchievements, isInQuietHours } from './lib/achievements';
import { buildStreakRecordSnapshot, computeStreakAnalytics, toLocalDateKey } from './lib/streak';
import {
  attachStructuredProgressForCompletedTask,
  removeTaskAutoStubs,
} from './lib/activitySync';
import { planTaskIdForDate, syncWeeklyPlanToTasks } from './lib/workoutPlans';
import {
  dispatchBackInterceptor,
  hasActiveBackInterceptor,
  pushRouteHistory,
  ROUTE_LABELS,
  subscribeBackNavigation,
} from './lib/backNavigation';
import { recoverFinishedAIJobsInBackground } from './lib/aiJobs';
import {
  configureNativeBackgroundMonitor,
  consumePendingOpenWellbeing,
} from './lib/usageStats';
import { playAlarmTone, vibratePattern } from './lib/sound';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useKeyboardViewport } from './lib/useKeyboardViewport';
import { Header } from './components/Header';
import { DesktopSidebar, MobileBottomNav } from './components/Navigation';
import { HomeView } from './components/HomeView';
import type { CardSeed } from './components/ActivityCardStudio';
const TasksView = lazy(() => import('./components/TasksView').then((m) => ({ default: m.TasksView })));
const PlanningView = lazy(() => import('./components/PlanningView').then((m) => ({ default: m.PlanningView })));
const DisciplineView = lazy(() => import('./components/DisciplineView').then((m) => ({ default: m.DisciplineView })));
const WellbeingView = lazy(() => import('./components/WellbeingView').then((m) => ({ default: m.WellbeingView })));
const AICompanionView = lazy(() => import('./components/AICompanionView').then((m) => ({ default: m.AICompanionView })));
const StatisticsView = lazy(() => import('./components/StatisticsView').then((m) => ({ default: m.StatisticsView })));
const SettingsView = lazy(() => import('./components/SettingsView').then((m) => ({ default: m.SettingsView })));
const RunningWorkspace = lazy(() => import('./components/workspaces/RunningWorkspace').then((m) => ({ default: m.RunningWorkspace })));
const GymWorkspace = lazy(() => import('./components/workspaces/GymWorkspace').then((m) => ({ default: m.GymWorkspace })));
const StudyWorkspace = lazy(() => import('./components/workspaces/StudyGateReadingWorkspaces').then((m) => ({ default: m.StudyWorkspace })));
const GateWorkspace = lazy(() => import('./components/workspaces/StudyGateReadingWorkspaces').then((m) => ({ default: m.GateWorkspace })));
const ReadingWorkspace = lazy(() => import('./components/workspaces/StudyGateReadingWorkspaces').then((m) => ({ default: m.ReadingWorkspace })));
const HealthWorkspace = lazy(() => import('./components/workspaces/WellbeingSocialWorkspaces').then((m) => ({ default: m.HealthWorkspace })));
const JournalWorkspace = lazy(() => import('./components/workspaces/WellbeingSocialWorkspaces').then((m) => ({ default: m.JournalWorkspace })));
const MeditationWorkspace = lazy(() => import('./components/workspaces/WellbeingSocialWorkspaces').then((m) => ({ default: m.MeditationWorkspace })));
const SocialWorkspace = lazy(() => import('./components/workspaces/WellbeingSocialWorkspaces').then((m) => ({ default: m.SocialWorkspace })));
const ActivityCardStudio = lazy(() => import('./components/ActivityCardStudio').then((m) => ({ default: m.ActivityCardStudio })));
const ProgressLogModal = lazy(() => import('./components/ProgressLogModal').then((m) => ({ default: m.ProgressLogModal })));
const AccountCentreModal = lazy(() => import('./components/AccountCentreModal').then((m) => ({ default: m.AccountCentreModal })));
import { AlarmOverlay } from './components/AlarmOverlay';
const SecretChamber = lazy(() => import('./components/SecretChamber').then((m) => ({ default: m.SecretChamber })));
const NotificationCentreModal = lazy(() => import('./components/NotificationCentreModal').then((m) => ({ default: m.NotificationCentreModal })));
const WakeUpMissionsView = lazy(() => import('./components/WakeUpMissionsView').then((m) => ({ default: m.WakeUpMissionsView })));
const WakeUpMissionOverlay = lazy(() => import('./components/WakeUpMissionOverlay').then((m) => ({ default: m.WakeUpMissionOverlay })));
const BodyScansView = lazy(() => import('./components/BodyScansView').then((m) => ({ default: m.BodyScansView })));
const ExerciseGuidelinesModal = lazy(() => import('./components/workspaces/ExerciseGuidelinesModal').then((m) => ({ default: m.ExerciseGuidelinesModal })));
import {
  createDefaultWakeUpSettings,
  deriveWakeUpSelectionContext,
  selectRandomizedMission,
  shouldTriggerAlarmNow,
} from './lib/wakeupEngine';
import {
  isNativeAlarmAvailable,
  nativeDeleteWakeUpAlarm,
  nativeGetActiveTrigger,
  nativeSyncAllWakeUpAlarms,
  subscribeNativeWakeUpTrigger,
} from './lib/nativeAlarm';
import {
  clearNativePendingBackup,
  consumeNativePendingOpenRoute,
  consumeNativeWidgetWaterDelta,
  isNativeBackgroundAvailable,
  postNativeNotification,
  queueNativePendingBackup,
  syncNativeCloudSession,
  syncNativeDisciplineMonitor,
  syncNativeReminders,
  syncNativeTaskAlarms,
  updateNativeWidgetSnapshot,
} from './lib/nativeBackground';
import { deleteScanPhoto, saveScanPhoto } from './lib/scanMediaDb';
import { AppUpdateBanner } from './components/AppUpdateBanner';
import { MorningRolloverModal } from './components/MorningRolloverModal';
import { ReleaseNotesModal, type ReleaseNotesModalMode } from './components/ReleaseNotesModal';
import {
  applyAppUpdate,
  cancelAppUpdateDownload,
  checkForAppUpdate,
  dismissAppUpdateBanner,
  getCurrentBuild,
  initNativeUpdaterBridge,
  openInstallPermissionSettings,
  refreshNativeUpdaterState,
  scheduleMidnightAppUpdate,
  setUpdatePreferences,
  subscribeAppUpdates,
  type AppUpdateState,
} from './lib/appUpdater';
import {
  getBundledCurrentReleaseNotes,
  markReleaseNotesSeen,
  mergeReleaseHistory,
  shouldShowPostUpdateWhatsNew,
} from './lib/releaseNotes';
import {
  clearCategoryDismissalStat,
  deliverOsNotification,
  evaluateNotificationCandidates,
  filterAndGateNotifications,
  getEffectiveNotificationSettings,
  NOTIFICATION_CATEGORY_ORDER,
  recordCategoryDismissal,
  trimNotificationHistory,
  trimSentKeys,
} from './lib/notifications';
import type {
  NotificationActionDescriptor,
  NotificationCategoryId,
  NotificationRecord,
} from './types/levelup';

interface ActiveWorkspace {
  type: WorkspaceType;
  taskId?: string;
  runType?: RunType;
}

export default function App() {
  const [state, setState] = useState<LevelUpState>(() => loadState());
  const [route, setRoute] = useState<MainRoute>('home');
  const [routeHistory, setRouteHistory] = useState<MainRoute[]>(['home']);
  const [workspace, setWorkspace] = useState<ActiveWorkspace | null>(null);
  const [cardStudioOpen, setCardStudioOpen] = useState(false);
  const [cardStudioReturnTarget, setCardStudioReturnTarget] = useState<'progress_log' | null>(null);
  const [cardSeed, setCardSeed] = useState<CardSeed | null>(null);
  const [progressLogOpen, setProgressLogOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [notificationCentreOpen, setNotificationCentreOpen] = useState(false);
  const [aiReplyReady, setAiReplyReady] = useState(false);
  const [appUpdate, setAppUpdate] = useState<AppUpdateState>({ status: 'idle' });
  const [releaseNotesOpen, setReleaseNotesOpen] = useState(false);
  const [releaseNotesMode, setReleaseNotesMode] = useState<ReleaseNotesModalMode>('history');
  const [rolloverOpen, setRolloverOpen] = useState(false);
  const postUpgradeCheckedRef = useRef(false);
  const [secretGateOpen, setSecretGateOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [activeAlarm, setActiveAlarm] = useState<AlarmEntry | null>(null);
  const [activeWakeUp, setActiveWakeUp] = useState<{
    alarm: WakeUpAlarm;
    mission: WakeUpMissionType;
    triggeredAtIso: string;
  } | null>(null);
  const [guidelinesExercise, setGuidelinesExercise] = useState<ExerciseDefinition | null>(null);
  const [toast, setToast] = useState<{ title: string; body: string } | null>(null);
  const [dbHydrated, setDbHydrated] = useState(false);
  const [storageEngine, setStorageEngine] = useState<'indexeddb' | 'localstorage-fallback'>('indexeddb');
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local_only');
  const [syncError, setSyncError] = useState('');
  const [pendingConflict, setPendingConflict] = useState<CloudBackupDoc | null>(null);
  const isOnline = useOnlineStatus();
  const { isKeyboardOpen } = useKeyboardViewport();
  const isFirstRender = useRef(true);
  const syncInFlightRef = useRef(false);
  const checkedUidRef = useRef<string | null>(null);
  const dirtySinceSyncRef = useRef(false);
  const stateRef = useRef(state);
  const runNotificationEvalRef = useRef<((opts?: { manual?: boolean; syncErr?: string }) => void) | null>(null);
  const [navSignal, setNavSignal] = useState(0);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Unified context-aware back handler shared across Android back button,
  // browser/gesture popstate, and in-app navigation.
  const performBackActionRef = useRef<() => boolean>(() => false);
  performBackActionRef.current = () => {
    // 1. Top-most floating pickers, permission dialogs, or confirmation prompts
    if (dispatchBackInterceptor(55)) {
      return true;
    }

    // 2. App-level modals in top-down z-order
    if (secretGateOpen) {
      setSecretGateOpen(false);
      return true;
    }
    if (releaseNotesOpen) {
      setReleaseNotesOpen(false);
      return true;
    }
    if (notificationCentreOpen) {
      setNotificationCentreOpen(false);
      return true;
    }
    if (progressLogOpen) {
      setProgressLogOpen(false);
      return true;
    }
    if (accountOpen) {
      setAccountOpen(false);
      return true;
    }

    // 3. Activity Card Studio (sub-tabs first, then return cleanly to exact origin)
    if (cardStudioOpen) {
      if (dispatchBackInterceptor(30)) {
        return true;
      }
      setCardStudioOpen(false);
      setCardSeed(null);
      if (cardStudioReturnTarget === 'progress_log') {
        setCardStudioReturnTarget(null);
        setProgressLogOpen(true);
      }
      return true;
    }

    // 4. Dedicated Activity Workspace (internal tabs/details/summaries/guards first, then exit workspace)
    if (workspace) {
      if (dispatchBackInterceptor(15)) {
        return true;
      }
      setWorkspace(null);
      return true;
    }

    // 5. Route sub-views (e.g. Task Details modal, Discipline sub-tabs, Planning levels)
    if (dispatchBackInterceptor(1)) {
      return true;
    }

    // 6. Deduplicated route history stack
    if (routeHistory.length > 1) {
      const nextHist = routeHistory.slice(0, -1);
      setRouteHistory(nextHist);
      setRoute(nextHist[nextHist.length - 1]);
      return true;
    }
    if (route !== 'home') {
      setRouteHistory(['home']);
      setRoute('home');
      return true;
    }
    return false;
  };

  const hasInAppBackDepth = Boolean(
    secretGateOpen ||
      releaseNotesOpen ||
      notificationCentreOpen ||
      progressLogOpen ||
      accountOpen ||
      cardStudioOpen ||
      workspace ||
      route !== 'home' ||
      routeHistory.length > 1 ||
      hasActiveBackInterceptor(1)
  );
  const hasInAppBackDepthRef = useRef(hasInAppBackDepth);
  hasInAppBackDepthRef.current = hasInAppBackDepth;

  // Keep browser/gesture popstate sentinel aligned with internal interceptors
  useEffect(() => {
    return subscribeBackNavigation(() => setNavSignal((n) => n + 1));
  }, []);

  useEffect(() => {
    if (isNativeApp()) return;
    if (hasInAppBackDepth && !window.history.state?.levelupNav) {
      try {
        window.history.pushState({ levelupNav: true }, '', window.location.href);
      } catch {
        // Ignore restricted history API contexts
      }
    }
  }, [hasInAppBackDepth, navSignal]);

  useEffect(() => {
    if (isNativeApp()) return;
    const onPopState = () => {
      const consumed = performBackActionRef.current();
      if (consumed) {
        window.setTimeout(() => {
          if (hasInAppBackDepthRef.current && !window.history.state?.levelupNav) {
            try {
              window.history.pushState({ levelupNav: true }, '', window.location.href);
            } catch {
              // Ignore
            }
          }
        }, 0);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Android hardware back button navigation inside Capacitor WebView
  useEffect(() => {
    if (!isNativeApp()) return;
    let disposed = false;
    let handle: { remove: () => Promise<void> } | null = null;
    CapApp.addListener('backButton', () => {
      if (!performBackActionRef.current()) {
        void CapApp.minimizeApp();
      }
    }).then((h) => {
      if (disposed) {
        void h.remove();
      } else {
        handle = h;
      }
    });
    return () => {
      disposed = true;
      if (handle) void handle.remove();
    };
  }, []);

  // Persistent IndexedDB boot hydration + sequential schema migration check
  useEffect(() => {
    let active = true;
    bootLoadDatabase()
      .then((res) => {
        if (!active) return;
        const initialState = res.state.weeklyWorkoutPlan?.syncToTasks
          ? {
              ...res.state,
              tasks: syncWeeklyPlanToTasks(res.state, res.state.weeklyWorkoutPlan),
            }
          : res.state;
        setState(initialState);
        setStorageEngine(res.storageEngine);
        setDbHydrated(true);
        if (res.recoveryWarning) {
          setToast({ title: 'Data Recovery Notice', body: res.recoveryWarning });
        } else if (res.migratedFrom) {
          setToast({
            title: 'Data Upgraded Safely',
            body: `Migrated from ${res.migratedFrom} with an automatic backup snapshot saved.`,
          });
        }
      })
      .catch(() => {
        if (active) setDbHydrated(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Keep weekly workout plan tasks synchronized when date changes across days
  const activeDayKey = todayISO();
  useEffect(() => {
    if (!dbHydrated || !state.weeklyWorkoutPlan?.syncToTasks) return;
    const syncedTasks = syncWeeklyPlanToTasks(state, state.weeklyWorkoutPlan);
    const prevPlanTasks = state.tasks.filter((t) => t.id.startsWith('tsk_gplan_'));
    const nextPlanTasks = syncedTasks.filter((t) => t.id.startsWith('tsk_gplan_'));
    const changed =
      prevPlanTasks.length !== nextPlanTasks.length ||
      nextPlanTasks.some((nt) => {
        const old = prevPlanTasks.find((pt) => pt.id === nt.id);
        return !old || old.status !== nt.status || old.title !== nt.title;
      });
    if (changed) {
      setState((prev) => ({
        ...prev,
        tasks: syncWeeklyPlanToTasks(prev, prev.weeklyWorkoutPlan),
      }));
    }
  }, [dbHydrated, activeDayKey, state.weeklyWorkoutPlan?.id, state.weeklyWorkoutPlan?.updatedAt]);

  // Automatically materialize today's recurring college lectures / timetable tasks once per local day
  const lastRecurringSyncDayRef = useRef<string>('');
  useEffect(() => {
    if (!dbHydrated) return;
    if (lastRecurringSyncDayRef.current === activeDayKey) return;
    lastRecurringSyncDayRef.current = activeDayKey;
    setState((prev) => {
      const expanded = expandRecurringTasksForDate(prev.tasks, activeDayKey, makeId);
      if (expanded.addedCount === 0) return prev;
      return { ...prev, tasks: expanded.nextTasks };
    });
  }, [dbHydrated, activeDayKey]);

  // Firebase Auth listener & startup connection check
  useEffect(() => {
    testConnection().catch(() => {});
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (!u) {
        checkedUidRef.current = null;
        setPendingConflict(null);
        setSyncStatus('local_only');
        setSyncError('');
      }
    });
    return unsub;
  }, []);

  // Automatic app update checks & native Android updater bridge on boot, resume, reconnect, and every 30 minutes
  useEffect(() => {
    const unsub = subscribeAppUpdates(setAppUpdate);
    void initNativeUpdaterBridge();
    const bootTimer = window.setTimeout(() => {
      void checkForAppUpdate({ silent: true });
    }, 3000);
    const intervalId = window.setInterval(() => {
      void checkForAppUpdate({ silent: true });
    }, 30 * 60 * 1000);
    const onOnline = () => void checkForAppUpdate({ silent: true });
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshNativeUpdaterState();
        void checkForAppUpdate({ silent: true });
      }
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);

    let capRemove: (() => void) | undefined;
    if (isNativeApp()) {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          void refreshNativeUpdaterState();
          void checkForAppUpdate({ silent: true });
        }
      }).then((h) => {
        capRemove = () => void h.remove();
      });
    }

    return () => {
      unsub();
      window.clearTimeout(bootTimer);
      window.clearInterval(intervalId);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
      capRemove?.();
    };
  }, []);

  // Show compact What's New once on first launch after a real successful version upgrade
  useEffect(() => {
    if (postUpgradeCheckedRef.current) return;
    const localBuild = getCurrentBuild();
    const installedCode = appUpdate.installedVersionCode || localBuild.versionCode;
    const installedVersion = appUpdate.installedVersionName || localBuild.version;
    // Wait until native snapshot resolves if inside Android APK with native plugin
    if (isNativeApp() && !appUpdate.installedVersionCode) return;
    postUpgradeCheckedRef.current = true;
    if (shouldShowPostUpdateWhatsNew(installedVersion, installedCode)) {
      setReleaseNotesMode('post_install');
      setReleaseNotesOpen(true);
    }
  }, [appUpdate.installedVersionCode, appUpdate.installedVersionName]);

  // Recover completed background LEVEL UP AI replies when returning to the app on any screen
  useEffect(() => {
    if (!dbHydrated || !isOnline) return;
    const runRecovery = () => {
      if (route === 'ai') return; // AICompanionView manages live streaming & recovery when active
      const s = stateRef.current.settings;
      const quiet = s.quietHoursEnabled && isInQuietHours(s.quietStart, s.quietEnd);
      const notifyAllowed = s.aiCompletionNotifications !== false && !quiet;
      void recoverFinishedAIJobsInBackground(user, notifyAllowed, (updatedConv) => {
        if (updatedConv.id) {
          setAiReplyReady(true);
          setToast({
            title: 'LEVEL UP AI',
            body: 'LEVEL UP AI has finished responding.',
          });
        }
      });
    };

    runRecovery();
    const onVisible = () => {
      if (document.visibilityState === 'visible') runRecovery();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', runRecovery);

    let capRemove: (() => void) | undefined;
    if (isNativeApp()) {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) runRecovery();
      }).then((handle) => {
        capRemove = () => {
          void handle.remove();
        };
      });
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', runRecovery);
      capRemove?.();
    };
  }, [dbHydrated, isOnline, user, route]);

  // On Google sign-in: check cloud backup first to prevent overwriting existing account data with an empty profile
  useEffect(() => {
    if (!dbHydrated || !user || !isOnline) return;
    if (checkedUidRef.current === user.uid) return;
    checkedUidRef.current = user.uid;

    const verifyCloudOnSignIn = async () => {
      setSyncStatus('syncing');
      setSyncError('');
      try {
        const remote = await fetchCloudBackup(user.uid);
        const current = stateRef.current;
        const localCount = countStateRecords(current);

        if (!remote) {
          if (localCount > 0 && (!current.ownerUid || current.ownerUid === user.uid)) {
            await pushCloudBackup(user.uid, current);
            const iso = new Date().toISOString();
            setState((prev) => ({ ...prev, ownerUid: user.uid, lastSyncedAt: iso }));
            setSyncStatus('synced');
          } else {
            setSyncStatus('pending');
          }
          return;
        }

        const remoteState = normalizeState({
          ...(remote.payload as Partial<LevelUpState>),
          ownerUid: user.uid,
        });
        const remoteCount = countStateRecords(remoteState);

        // If local device is empty/fresh and cloud has user data -> auto-restore immediately!
        if (localCount === 0 && remoteCount > 0) {
          const iso = new Date().toISOString();
          setState({ ...remoteState, lastSyncedAt: iso });
          setSyncStatus('synced');
          setToast({
            title: 'Account Data Restored',
            body: `Restored your latest backup (v${remote.version}) from your Google account.`,
          });
          return;
        }

        // Cross-account protection: never silently push Account A data onto Account B
        if (current.ownerUid && current.ownerUid !== user.uid) {
          setPendingConflict(remote);
          setSyncStatus('conflict');
          return;
        }

        const localTs = new Date(current.updatedAt).getTime();
        const remoteTs = new Date(remote.clientUpdatedAt).getTime();
        const lastSyncTs = current.lastSyncedAt ? new Date(current.lastSyncedAt).getTime() : 0;

        if (remoteTs > localTs && localTs <= lastSyncTs) {
          // Local has no unsynced changes and cloud is newer -> safe seamless fast-forward
          const iso = new Date().toISOString();
          setState({ ...remoteState, lastSyncedAt: iso });
          setSyncStatus('synced');
        } else if (localTs > remoteTs && remoteTs <= lastSyncTs) {
          // Cloud hasn't changed since last sync; push pending local offline edits safely
          dirtySinceSyncRef.current = true;
          setSyncStatus('pending');
          await pushCloudBackup(user.uid, current);
          dirtySinceSyncRef.current = false;
          const iso = new Date().toISOString();
          setState((prev) => ({ ...prev, ownerUid: user.uid, lastSyncedAt: iso }));
          setSyncStatus('synced');
        } else if (remoteTs !== localTs && localCount > 0 && remoteCount > 0 && Math.abs(remoteTs - localTs) > 2000) {
          // Diverged multi-device edits -> hold safely for Smart Merge / user choice
          setPendingConflict(remote);
          setSyncStatus('conflict');
        } else {
          setSyncStatus('synced');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to check cloud backup.';
        setSyncError(msg);
        setSyncStatus('error');
        runNotificationEvalRef.current?.({ syncErr: msg });
      }
    };

    verifyCloudOnSignIn();
  }, [dbHydrated, user, isOnline]);

  // Apply appearance tokens to <html>
  useEffect(() => {
    const html = document.documentElement;
    if (state.settings.theme === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
    html.setAttribute('data-accent', state.settings.accent);
    html.setAttribute('data-scale', state.settings.fontScale);
    html.setAttribute('data-reduce-motion', String(state.settings.reduceMotion));
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', state.settings.theme === 'dark' ? '#090A0F' : '#F8FAFC');
    }
  }, [state.settings.theme, state.settings.accent, state.settings.fontScale, state.settings.reduceMotion]);

  // Persist local-first state into IndexedDB (and mirror) coalesced so rapid taps/sliders stay instant
  useEffect(() => {
    if (!dbHydrated) return;
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const id = window.setTimeout(() => {
      void saveStateToDb(stateRef.current);
    }, 60);
    return () => window.clearTimeout(id);
  }, [state, dbHydrated]);

  useEffect(() => {
    if (!dbHydrated) return;
    const flush = () => {
      void saveStateToDb(stateRef.current);
      flushLocalMirrorNow(stateRef.current);
      if (user && dirtySinceSyncRef.current && isNativeBackgroundAvailable()) {
        void queueNativePendingBackup(user.uid, stateRef.current);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [dbHydrated, user]);

  // Automatic debounced background cloud backup when signed in & online
  useEffect(() => {
    if (!dbHydrated || !user || !dirtySinceSyncRef.current) return;
    if (state.ownerUid && state.ownerUid !== user.uid) return;
    if (pendingConflict) {
      setSyncStatus('conflict');
      return;
    }
    if (!isOnline) {
      setSyncStatus('pending');
      if (!isNativeBackgroundAvailable()) return;
      const offlineQueueTimer = window.setTimeout(() => {
        if (dirtySinceSyncRef.current) {
          void queueNativePendingBackup(user.uid, stateRef.current);
        }
      }, 1500);
      return () => window.clearTimeout(offlineQueueTimer);
    }

    setSyncStatus('pending');
    const nativeQueueTimer = isNativeBackgroundAvailable()
      ? window.setTimeout(() => {
          if (dirtySinceSyncRef.current && !syncInFlightRef.current) {
            void queueNativePendingBackup(user.uid, stateRef.current);
          }
        }, 1500)
      : undefined;
    const timer = window.setTimeout(async () => {
      if (syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      setSyncStatus('syncing');
      setSyncError('');
      try {
        const current = stateRef.current;
        const remote = await fetchCloudBackup(user.uid);
        if (
          remote &&
          new Date(remote.clientUpdatedAt).getTime() > new Date(current.updatedAt).getTime()
        ) {
          setPendingConflict(remote);
          setSyncStatus('conflict');
          return;
        }
        await pushCloudBackup(user.uid, current);
        dirtySinceSyncRef.current = false;
        void clearNativePendingBackup();
        const iso = new Date().toISOString();
        setState((prev) => ({ ...prev, ownerUid: user.uid, lastSyncedAt: iso }));
        setSyncStatus('synced');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Auto-backup failed.';
        setSyncError(msg);
        setSyncStatus('error');
        runNotificationEvalRef.current?.({ syncErr: msg });
      } finally {
        syncInFlightRef.current = false;
      }
    }, 2500);

    return () => {
      if (nativeQueueTimer !== undefined) window.clearTimeout(nativeQueueTimer);
      window.clearTimeout(timer);
    };
  }, [state.version, user, isOnline, dbHydrated, pendingConflict, state.ownerUid]);

  // Auto-hide toast
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 5500);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Sync independent Wake-Up Missions alarms into native Android AlarmManager whenever list changes
  useEffect(() => {
    if (!dbHydrated) return;
    void nativeSyncAllWakeUpAlarms(state.wakeUpAlarms || []);
  }, [dbHydrated, state.wakeUpAlarms]);

  // Listen for native Android Wake-Up alarm launch intents/events + check pending trigger on resume
  useEffect(() => {
    if (!dbHydrated) return;

    const activateNativeTrigger = (alarmId: string, triggeredAtMs?: number) => {
      const current = stateRef.current;
      const found = (current.wakeUpAlarms || []).find((a) => a.id === alarmId);
      if (!found) return;
      setActiveWakeUp((prev) => {
        if (prev && prev.alarm.id === found.id) return prev;
        return {
          alarm: found,
          mission: selectRandomizedMission(
            found,
            Math.random,
            deriveWakeUpSelectionContext({
              gymSessions: current.gymSessions,
              calisthenicsLogs: current.calisthenicsLogs,
              wakeUpHistory: current.wakeUpHistory,
            })
          ),
          triggeredAtIso: new Date(triggeredAtMs || Date.now()).toISOString(),
        };
      });
    };

    const checkPending = async () => {
      const pending = await nativeGetActiveTrigger();
      if (pending?.alarmId) {
        activateNativeTrigger(pending.alarmId, pending.triggeredAtMs);
      }
    };

    void checkPending();
    let unsubNative: (() => void) | undefined;
    void subscribeNativeWakeUpTrigger((payload) => {
      if (payload?.alarmId) activateNativeTrigger(payload.alarmId, payload.triggeredAtMs);
    }).then((u) => {
      unsubNative = u;
    });

    const onVis = () => {
      if (document.visibilityState === 'visible') void checkPending();
    };
    document.addEventListener('visibilitychange', onVis);

    let capRemove: (() => void) | undefined;
    if (isNativeApp()) {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) void checkPending();
      }).then((h) => {
        capRemove = () => {
          void h.remove();
        };
      });
    }

    return () => {
      unsubNative?.();
      document.removeEventListener('visibilitychange', onVis);
      capRemove?.();
    };
  }, [dbHydrated]);

  // Keep native Android background Wellbeing monitor aligned with user settings & handle notification taps
  useEffect(() => {
    if (!dbHydrated || !isNativeApp()) return;
    const wb = state.wellbeing;
    if (!wb) return;
    const eff = getEffectiveNotificationSettings(state.settings);
    const timer = window.setTimeout(() => {
      void configureNativeBackgroundMonitor({
        config: wb,
        notificationsEnabled: Boolean(
          eff.categories.wellbeing?.enabled !== false && !eff.dndEnabled && !eff.pauseNonEssential
        ),
        quietHoursEnabled: Boolean(eff.respectQuietHours),
        quietStart: state.settings.quietStart || '22:30',
        quietEnd: state.settings.quietEnd || '06:30',
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    dbHydrated,
    state.wellbeing,
    state.settings.notificationSystem,
    state.settings.quietHoursEnabled,
    state.settings.quietStart,
    state.settings.quietEnd,
  ]);

  useEffect(() => {
    if (!dbHydrated || !isNativeApp()) return;
    void syncNativeCloudSession(user);
  }, [dbHydrated, user]);

  useEffect(() => {
    if (!dbHydrated || !isNativeApp()) return;
    const timer = window.setTimeout(() => {
      void syncNativeTaskAlarms(state.alarms || []);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [dbHydrated, state.alarms]);

  useEffect(() => {
    if (!dbHydrated || !isNativeApp()) return;
    const timer = window.setTimeout(() => {
      void syncNativeReminders(state);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [
    dbHydrated,
    state.tasks,
    state.books,
    state.goals,
    state.habits,
    state.studyRecords,
    state.settings.notificationSystem,
    state.settings.quietHoursEnabled,
    state.settings.quietStart,
    state.settings.quietEnd,
  ]);

  useEffect(() => {
    if (!dbHydrated || !isNativeApp()) return;
    const timer = window.setTimeout(() => {
      void syncNativeDisciplineMonitor(state);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [
    dbHydrated,
    state.discipline,
    state.settings.notificationSystem,
    state.settings.quietHoursEnabled,
    state.settings.quietStart,
    state.settings.quietEnd,
  ]);

  const overdueRolloverTasks = useMemo(() => {
    const today = todayISO();
    return state.tasks
      .filter((t) => {
        if (t.status === 'completed' || t.status === 'missed') return false;
        const d = toLocalDateKey(t.scheduledDate);
        return Boolean(d && d < today);
      })
      .sort((a, b) => (a.scheduledDate || '').localeCompare(b.scheduledDate || ''));
  }, [state.tasks, activeDayKey]);

  // Auto-open Morning Rollover prompt once per day after 5:00 AM if earlier tasks are still open
  useEffect(() => {
    if (!dbHydrated || overdueRolloverTasks.length === 0) return;
    if (releaseNotesOpen || activeWakeUp || activeAlarm) return;
    const now = new Date();
    if (now.getHours() < 5) return;
    const today = todayISO();
    const seenKey = 'lu_rollover_seen_date_v1';
    try {
      if (localStorage.getItem(seenKey) === today) return;
      localStorage.setItem(seenKey, today);
      setRolloverOpen(true);
    } catch {
      // Ignore storage errors
    }
  }, [dbHydrated, overdueRolloverTasks.length, releaseNotesOpen, activeWakeUp, activeAlarm, activeDayKey]);

  // Sync Android Home-Screen Widget snapshot (tasks done/left, streak, water)
  useEffect(() => {
    if (!dbHydrated || !isNativeApp()) return;
    const timer = window.setTimeout(() => {
      const today = todayISO();
      const todayTasks = state.tasks.filter((t) => toLocalDateKey(t.scheduledDate) === today);
      const done = todayTasks.filter((t) => t.status === 'completed').length;
      const left = todayTasks.filter((t) => t.status !== 'completed' && t.status !== 'missed').length;
      const streak = computeStreakAnalytics(state).currentStreak;
      const water = state.habits[today]?.waterGlasses || 0;
      void updateNativeWidgetSnapshot({ date: today, done, left, streak, water });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [dbHydrated, activeDayKey, state.tasks, state.habits, state.runs, state.gymSessions, state.studyRecords, state.books]);

  useEffect(() => {
    if (!dbHydrated || !isNativeApp()) return;
    const allowedRoutes: MainRoute[] = ['home', 'tasks', 'planning', 'discipline', 'stats', 'wellbeing', 'ai', 'settings'];
    const checkPendingLaunches = async () => {
      const waterDelta = await consumeNativeWidgetWaterDelta();
      if (waterDelta > 0) {
        const today = todayISO();
        mutate((prev) => {
          const existing: DailyHabitLog = prev.habits[today] || {
            date: today,
            waterGlasses: 0,
            waterTarget: 8,
            hygieneDone: [],
          };
          return {
            ...prev,
            habits: {
              ...prev.habits,
              [today]: {
                ...existing,
                waterGlasses: Math.max(0, existing.waterGlasses + waterDelta),
              },
            },
          };
        });
        setToast({
          title: 'Hydration logged',
          body: `Added +${waterDelta} water ${waterDelta === 1 ? 'glass' : 'glasses'} from your home-screen widget.`,
        });
      }

      const shouldOpenWellbeing = await consumePendingOpenWellbeing();
      if (shouldOpenWellbeing) {
        setNotificationCentreOpen(false);
        setCardStudioOpen(false);
        setWorkspace(null);
        setRouteHistory((prev) => pushRouteHistory(prev, 'wellbeing'));
        setRoute('wellbeing');
        return;
      }
      const pendingRoute = await consumeNativePendingOpenRoute();
      if (pendingRoute && (allowedRoutes as string[]).includes(pendingRoute)) {
        const nextRoute = pendingRoute as MainRoute;
        setNotificationCentreOpen(false);
        setCardStudioOpen(false);
        setWorkspace(null);
        if (nextRoute === 'ai') setAiReplyReady(false);
        setRouteHistory((prev) => pushRouteHistory(prev, nextRoute));
        setRoute(nextRoute);
      }
    };
    void checkPendingLaunches();
    let capRemove: (() => void) | undefined;
    void CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) void checkPendingLaunches();
    }).then((h) => {
      capRemove = () => {
        void h.remove();
      };
    });
    return () => {
      capRemove?.();
    };
  }, [dbHydrated]);

  // Functional Alarm Scheduler (Task alarms + Web/Foreground Wake-Up Mission alarms)
  useEffect(() => {
    const checkAlarms = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const todayKey = todayISO();
      const dayOfWeek = now.getDay();

      // Check Wake-Up Mission alarms in JS foreground scheduler ONLY on web/browsers.
      // On native Android, AlarmManager + AlarmReceiver + AlarmForegroundService owns delivery.
      if (!activeWakeUp && !isNativeAlarmAvailable()) {
        for (const wAlarm of state.wakeUpAlarms || []) {
          const triggerKey = shouldTriggerAlarmNow(wAlarm, now);
          if (!triggerKey) continue;
          const isOneTime = wAlarm.repeatDays.length === 0;
          const wasSnoozed = triggerKey.startsWith('snooze_');
          setState((prev) => ({
            ...prev,
            wakeUpAlarms: (prev.wakeUpAlarms || []).map((a) =>
              a.id === wAlarm.id
                ? {
                    ...a,
                    lastTriggeredKey: triggerKey,
                    snoozeUntilMs: undefined,
                    snoozeCount: wasSnoozed ? a.snoozeCount ?? 0 : 0,
                    enabled: isOneTime ? false : a.enabled,
                    state: 'ringing',
                    updatedAt: new Date().toISOString(),
                  }
                : a
            ),
          }));
          setActiveWakeUp({
            alarm: {
              ...wAlarm,
              snoozeUntilMs: undefined,
              snoozeCount: wasSnoozed ? wAlarm.snoozeCount ?? 0 : 0,
            },
            mission: selectRandomizedMission(
              wAlarm,
              Math.random,
              deriveWakeUpSelectionContext({
                gymSessions: state.gymSessions,
                calisthenicsLogs: state.calisthenicsLogs,
                wakeUpHistory: state.wakeUpHistory,
              })
            ),
            triggeredAtIso: now.toISOString(),
          });
          break;
        }
      }

      if (activeAlarm) return;
      const nowMs = now.getTime();
      for (const alarm of state.alarms) {
        if (!alarm.enabled) continue;
        const snoozeDue = typeof alarm.snoozeUntilMs === 'number' && nowMs >= alarm.snoozeUntilMs;
        const scheduledDue = alarm.time === hhmm && alarmMatchesDay(alarm, todayKey, dayOfWeek);
        if (!snoozeDue && !scheduledDue) continue;
        const triggerKey = snoozeDue ? `snooze_${alarm.snoozeUntilMs}` : `${todayKey}_${hhmm}`;
        if (alarm.lastTriggeredKey === triggerKey) continue;

        // Mark triggered so it doesn't loop in the same minute; clear one-off snooze cleanly
        setState((prev) => ({
          ...prev,
          alarms: prev.alarms.map((a) =>
            a.id === alarm.id
              ? { ...a, lastTriggeredKey: triggerKey, snoozeUntilMs: undefined }
              : a
          ),
        }));
        setActiveAlarm(alarm);
        playAlarmTone(alarm.sound);
        if (alarm.vibrate) vibratePattern([300, 120, 300, 120, 300]);
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            new Notification(`LEVEL UP — ${alarm.label}`, {
              body: 'Scheduled activity alarm. Dismissing does not mark the task complete.',
            });
          } catch {
            // Ignore notification failures
          }
        }
        break;
      }
    };

    const id = window.setInterval(checkAlarms, 10000);
    return () => window.clearInterval(id);
  }, [state.alarms, state.wakeUpAlarms, activeAlarm, activeWakeUp]);

  const runNotificationEvaluation = (opts?: { manual?: boolean; syncErr?: string }) => {
    const current = stateRef.current;
    const candidates = evaluateNotificationCandidates(current, new Date(), {
      syncError: opts?.syncErr,
    });
    const result = filterAndGateNotifications(candidates, current, new Date());
    if (result.toDeliver.length > 0) {
      const top = result.toDeliver[0];
      setState((prev) => ({
        ...prev,
        version: prev.version + 1,
        updatedAt: new Date().toISOString(),
        notificationHistory: trimNotificationHistory([
          ...result.toDeliver,
          ...(prev.notificationHistory || []),
        ]),
        notificationSentKeys: trimSentKeys([
          ...(prev.notificationSentKeys || []),
          ...result.newSentKeys,
        ]),
      }));
      setToast({ title: top.title, body: top.body.split('\n')[0] });
      void deliverOsNotification(top, current.settings);
    } else if (opts?.manual) {
      setToast({
        title: 'Notification Intelligence',
        body: `Checked all ${NOTIFICATION_CATEGORY_ORDER.length} categories — nothing new or urgent needs your attention right now.`,
      });
    }
  };
  runNotificationEvalRef.current = runNotificationEvaluation;

  // Run context-aware Notification Intelligence gently on boot, resume, and every 60s while open
  useEffect(() => {
    if (!dbHydrated) return;
    runNotificationEvaluation();
    const id = window.setInterval(() => runNotificationEvaluation(), 60000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') runNotificationEvaluation();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [dbHydrated]);

  const handleNotificationAction = (
    record: NotificationRecord,
    action: NotificationActionDescriptor
  ) => {
    // Mark acted/read without deleting history
    setState((prev) => ({
      ...prev,
      notificationHistory: (prev.notificationHistory || []).map((n) =>
        n.id === record.id ? { ...n, read: true, acted: true } : n
      ),
    }));

    switch (action.type) {
      case 'open_task':
        setNotificationCentreOpen(false);
        setCardStudioOpen(false);
        setWorkspace(null);
        setRouteHistory((prev) => pushRouteHistory(prev, 'tasks'));
        setRoute('tasks');
        break;
      case 'complete_task':
        if (action.targetId) {
          const t = stateRef.current.tasks.find((x) => x.id === action.targetId);
          if (t && t.status !== 'completed') {
            handleToggleComplete(t.id);
          }
        }
        break;
      case 'open_planning':
      case 'review_report':
        setNotificationCentreOpen(false);
        setCardStudioOpen(false);
        setWorkspace(null);
        setRouteHistory((prev) => pushRouteHistory(prev, 'planning'));
        setRoute('planning');
        break;
      case 'open_stats':
      case 'view_achievement':
        setNotificationCentreOpen(false);
        setCardStudioOpen(false);
        setWorkspace(null);
        setRouteHistory((prev) => pushRouteHistory(prev, 'stats'));
        setRoute('stats');
        break;
      case 'open_running':
        setNotificationCentreOpen(false);
        setCardStudioOpen(false);
        setRouteHistory((prev) => pushRouteHistory(prev, 'tasks'));
        setRoute('tasks');
        setWorkspace({ type: 'running' });
        break;
      case 'open_gym':
        setNotificationCentreOpen(false);
        setCardStudioOpen(false);
        setRouteHistory((prev) => pushRouteHistory(prev, 'tasks'));
        setRoute('tasks');
        setWorkspace({ type: 'gym' });
        break;
      case 'open_study':
        setNotificationCentreOpen(false);
        setCardStudioOpen(false);
        setRouteHistory((prev) => pushRouteHistory(prev, 'tasks'));
        setRoute('tasks');
        setWorkspace({ type: 'study' });
        break;
      case 'open_reading':
        setNotificationCentreOpen(false);
        setCardStudioOpen(false);
        setRouteHistory((prev) => pushRouteHistory(prev, 'tasks'));
        setRoute('tasks');
        setWorkspace({ type: 'reading' });
        break;
      case 'open_wellbeing':
        setNotificationCentreOpen(false);
        setCardStudioOpen(false);
        setWorkspace(null);
        setRouteHistory((prev) => pushRouteHistory(prev, 'wellbeing'));
        setRoute('wellbeing');
        break;
      case 'open_ai':
        setNotificationCentreOpen(false);
        setCardStudioOpen(false);
        setAiReplyReady(false);
        setWorkspace(null);
        setRouteHistory((prev) => pushRouteHistory(prev, 'ai'));
        setRoute('ai');
        break;
      case 'open_discipline':
        setNotificationCentreOpen(false);
        setCardStudioOpen(false);
        setWorkspace(null);
        setRouteHistory((prev) => pushRouteHistory(prev, 'discipline'));
        setRoute('discipline');
        break;
      case 'snooze': {
        const untilIso = new Date(Date.now() + (action.snoozeMinutes || 15) * 60000).toISOString();
        setState((prev) => ({
          ...prev,
          notificationHistory: (prev.notificationHistory || []).map((n) =>
            n.id === record.id ? { ...n, snoozedUntil: untilIso, read: true } : n
          ),
        }));
        setToast({
          title: 'Snoozed',
          body: `Reminder snoozed for ${action.snoozeMinutes || 15} minutes.`,
        });
        break;
      }
      default:
        break;
    }
  };

  const mutate = (updater: (prev: LevelUpState) => LevelUpState) => {
    dirtySinceSyncRef.current = true;
    let notifyAch: { key: string; title: string; message: string; recoveryNote: string } | null = null;
    setState((prev) => {
      const updated = updater(prev);
      const stamped: LevelUpState = {
        ...updated,
        version: prev.version + 1,
        updatedAt: new Date().toISOString(),
      };
      // Keep persistent successful-day history & permanent best streak synchronized
      stamped.streakRecord = buildStreakRecordSnapshot(stamped);

      // Check Achievement Recognition Intelligence on verified data mutations
      const newAch = evaluateAchievements(stamped);
      if (newAch.length > 0) {
        stamped.achievements = [...stamped.achievements, ...newAch];
        const quiet =
          stamped.settings.quietHoursEnabled &&
          isInQuietHours(stamped.settings.quietStart, stamped.settings.quietEnd);
        if (stamped.settings.achievementNotifications && !quiet) {
          notifyAch = {
            key: newAch[0].key,
            title: newAch[0].title,
            message: newAch[0].message,
            recoveryNote: newAch[0].recoveryNote,
          };
        }
      }
      return stamped;
    });
    // Emit toast & OS notification strictly outside the React state updater
    queueMicrotask(() => {
      if (!notifyAch) return;
      const ach = notifyAch;
      setToast({ title: ach.title, body: ach.recoveryNote });
      if (isNativeBackgroundAvailable()) {
        void postNativeNotification({
          category: 'achievements',
          title: `LEVEL UP — ${ach.title}`,
          body: `${ach.message} ${ach.recoveryNote}`,
          route: 'stats',
          dedupeKey: `ach_${ach.key}`,
          priority: 'normal',
        });
      } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification(`LEVEL UP — ${ach.title}`, {
            body: `${ach.message} ${ach.recoveryNote}`,
            icon: '/pwa-192x192.png',
          });
        } catch {
          // Ignore notification failures on restricted browsers
        }
      }
    });
  };

  const handleAddTask = (task: TaskItem, createAlarm?: boolean) => {
    mutate((prev) => {
      const alarms =
        createAlarm && task.scheduledTime
          ? [
              ...prev.alarms,
              {
                id: makeId('alm'),
                taskId: task.id,
                label: task.title,
                time: task.scheduledTime,
                date: task.scheduledDate,
                recurrence: task.recurrence || 'none',
                ...(task.daysOfWeek && task.daysOfWeek.length > 0 ? { daysOfWeek: [...task.daysOfWeek] } : {}),
                sound: prev.settings.alarmSound,
                vibrate: prev.settings.alarmVibrate,
                snoozeMinutes: prev.settings.alarmSnoozeMin,
                enabled: true,
              } satisfies AlarmEntry,
            ]
          : prev.alarms;
      return { ...prev, tasks: [task, ...prev.tasks], alarms };
    });
    setToast({ title: 'Activity saved', body: `${task.title} added to your schedule.` });
  };

  const handleImportTimetableTasks = (incomingTasks: TaskItem[], createAlarms: boolean) => {
    if (incomingTasks.length === 0) return;
    let addedCount = 0;
    let todayCount = 0;
    const todayKey = todayISO();
    mutate((prev) => {
      const nextTasks = [...prev.tasks];
      const nextAlarms = [...prev.alarms];
      for (const task of incomingTasks) {
        const dup = nextTasks.some(
          (t) =>
            t.title.trim().toLowerCase() === task.title.trim().toLowerCase() &&
            (t.scheduledTime || '') === (task.scheduledTime || '') &&
            (toLocalDateKey(t.scheduledDate) === toLocalDateKey(task.scheduledDate) ||
              (task.daysOfWeek &&
                task.daysOfWeek.length > 0 &&
                JSON.stringify(t.daysOfWeek || []) === JSON.stringify(task.daysOfWeek)))
        );
        if (dup) continue;
        nextTasks.unshift(task);
        addedCount++;
        if (createAlarms && task.scheduledTime) {
          nextAlarms.push({
            id: makeId('alm'),
            taskId: task.id,
            label: task.title,
            time: task.scheduledTime,
            date: task.scheduledDate,
            recurrence: task.recurrence || 'none',
            ...(task.daysOfWeek && task.daysOfWeek.length > 0
              ? { daysOfWeek: [...task.daysOfWeek] }
              : {}),
            sound: prev.settings.alarmSound,
            vibrate: prev.settings.alarmVibrate,
            snoozeMinutes: prev.settings.alarmSnoozeMin,
            enabled: true,
          } satisfies AlarmEntry);
        }
      }
      // Immediately expand any matching lectures for today so they show up in Tasks -> Today right away
      const expanded = expandRecurringTasksForDate(nextTasks, todayKey, makeId);
      todayCount = expanded.nextTasks.filter(
        (t) => toLocalDateKey(t.scheduledDate) === todayKey && t.status !== 'completed'
      ).length;
      return {
        ...prev,
        tasks: expanded.nextTasks,
        alarms: nextAlarms,
      };
    });
    if (addedCount > 0) {
      setToast({
        title: 'Timetable added',
        body: `${addedCount} lecture${addedCount === 1 ? '' : 's'} saved. Matching classes appear automatically in Today's Tasks (${todayCount} active today).`,
      });
    } else {
      setToast({
        title: 'Already scheduled',
        body: 'All detected lectures are already in your timetable.',
      });
    }
  };

  const handleMarkTaskAttendance = (task: TaskItem, status: AttendanceStatus) => {
    mutate((prev) => {
      const togglingOff = task.attendanceStatus === status;
      const nowIso = new Date().toISOString();
      const nextTasks = prev.tasks.map((t) =>
        t.id === task.id
          ? { ...t, attendanceStatus: togglingOff ? undefined : status, updatedAt: nowIso }
          : t
      );
      const nextAttendance = togglingOff
        ? removeAttendanceRecordForTask(prev.attendanceRecords || [], task.id)
        : upsertAttendanceRecord(
            prev.attendanceRecords || [],
            {
              subject: task.title,
              date: task.scheduledDate,
              time: task.scheduledTime,
              status,
              taskId: task.id,
            },
            makeId
          );
      return {
        ...prev,
        tasks: nextTasks,
        attendanceRecords: nextAttendance,
      };
    });
  };

  const handleLogManualAttendance = (entry: {
    subject: string;
    date: string;
    time?: string;
    status: AttendanceStatus;
    note?: string;
  }) => {
    mutate((prev) => ({
      ...prev,
      attendanceRecords: upsertAttendanceRecord(prev.attendanceRecords || [], entry, makeId),
    }));
    setToast({
      title: 'Attendance logged',
      body: `${entry.subject} marked ${entry.status}.`,
    });
  };

  const handleDeleteAttendanceRecord = (recordId: string) => {
    mutate((prev) => {
      const target = (prev.attendanceRecords || []).find((r) => r.id === recordId);
      const nextRecords = (prev.attendanceRecords || []).filter((r) => r.id !== recordId);
      const nextTasks = target?.taskId
        ? prev.tasks.map((t) =>
            t.id === target.taskId
              ? { ...t, attendanceStatus: undefined, updatedAt: new Date().toISOString() }
              : t
          )
        : prev.tasks;
      return {
        ...prev,
        attendanceRecords: nextRecords,
        tasks: nextTasks,
      };
    });
  };

  const handleSetAttendanceTargetPct = (pct: number) => {
    const safe = normalizeAttendanceTargetPct(pct);
    mutate((prev) => ({ ...prev, attendanceTargetPct: safe }));
  };

  const handleSaveExamDeadline = (exam: ExamDeadline) => {
    mutate((prev) => {
      const existing = prev.examDeadlines || [];
      const exists = existing.some((e) => e.id === exam.id);
      const updated = exists
        ? existing.map((e) => (e.id === exam.id ? exam : e))
        : [exam, ...existing];
      return { ...prev, examDeadlines: normalizeExamDeadlines(updated) };
    });
  };

  const handleDeleteExamDeadline = (examId: string) => {
    mutate((prev) => ({
      ...prev,
      examDeadlines: (prev.examDeadlines || []).filter((e) => e.id !== examId),
    }));
  };

  const handleUpdateAutoPlanPrefs = (prefs: AutoPlanPreferences) => {
    mutate((prev) => ({ ...prev, autoPlanPrefs: normalizeAutoPlanPrefs(prefs) }));
  };

  const handleAddScheduledBatch = (incomingTasks: TaskItem[], createAlarms: boolean) => {
    if (incomingTasks.length === 0) return;
    mutate((prev) => {
      const nextTasks = [...prev.tasks];
      const nextAlarms = [...prev.alarms];
      for (const task of incomingTasks) {
        const dup = nextTasks.some(
          (t) =>
            t.title.trim().toLowerCase() === task.title.trim().toLowerCase() &&
            toLocalDateKey(t.scheduledDate) === toLocalDateKey(task.scheduledDate) &&
            (t.scheduledTime || '') === (task.scheduledTime || '')
        );
        if (dup) continue;
        nextTasks.unshift(task);
        if (createAlarms && task.scheduledTime) {
          nextAlarms.push({
            id: makeId('alm'),
            taskId: task.id,
            label: task.title,
            time: task.scheduledTime,
            date: task.scheduledDate,
            recurrence: 'none',
            sound: prev.settings.alarmSound,
            vibrate: prev.settings.alarmVibrate,
            snoozeMinutes: prev.settings.alarmSnoozeMin,
            enabled: true,
          } satisfies AlarmEntry);
        }
      }
      return { ...prev, tasks: nextTasks, alarms: nextAlarms };
    });
    setToast({
      title: 'Schedule updated',
      body: `Added ${incomingTasks.length} block${incomingTasks.length === 1 ? '' : 's'} into open slots.`,
    });
  };

  const handleScheduleExamStudyToday = (exam: ExamDeadline) => {
    const todayKey = todayISO();
    const slot = findSingleFreeSlotForBlock(state.tasks, todayKey, 60, state.autoPlanPrefs);
    if (!slot) {
      setToast({
        title: 'No open slot today',
        body: 'Free up at least 20 minutes in Daily Schedule or widen your day bounds.',
      });
      return;
    }
    const category = exam.kind === 'gate' ? 'gate_prep' : 'btech_study';
    const nowIso = new Date().toISOString();
    const task: TaskItem = {
      id: makeId('tsk'),
      title: `${exam.title} prep`,
      category,
      workspaceType: CATEGORY_META[category].workspace,
      status: 'pending',
      targetMinutes: slot.durationMin,
      scheduledDate: todayKey,
      scheduledTime: slot.startTime,
      recurrence: 'none',
      alarmEnabled: false,
      notes: `Auto-slotted for ${exam.title} (${exam.examDate})`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    handleAddTask(task, false);
    setToast({
      title: 'Study block scheduled',
      body: `${exam.title} prep added at ${slot.startTime}–${slot.endTime} (${slot.durationMin}m).`,
    });
  };

  const handleToggleComplete = (taskId: string) => {
    mutate((prev) => {
      const target = prev.tasks.find((t) => t.id === taskId);
      if (!target || target.status === 'completed') return prev;
      const nowIso = new Date().toISOString();
      const updatedTask: TaskItem = {
        ...target,
        previousStatus: target.status,
        status: 'completed',
        completedAt: nowIso,
        updatedAt: nowIso,
      };
      const synced = attachStructuredProgressForCompletedTask(prev, updatedTask, nowIso);
      return {
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? updatedTask : t)),
        progressLogs: synced.progressLogs,
        studyRecords: synced.studyRecords,
      };
    });
  };

  const handleUndoComplete = (taskId: string) => {
    mutate((prev) => {
      const cleaned = removeTaskAutoStubs(prev, taskId);
      return {
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status: t.previousStatus || 'pending',
                completedAt: undefined,
                updatedAt: new Date().toISOString(),
              }
            : t
        ),
        progressLogs: cleaned.progressLogs,
        studyRecords: cleaned.studyRecords,
      };
    });
  };

  const handleSetStatus = (taskId: string, status: TaskStatus) => {
    mutate((prev) => {
      const target = prev.tasks.find((t) => t.id === taskId);
      if (!target) return prev;
      const nowIso = new Date().toISOString();
      const updatedTask: TaskItem = {
        ...target,
        status,
        completedAt: status === 'completed' ? nowIso : undefined,
        updatedAt: nowIso,
      };
      const synced =
        status === 'completed'
          ? attachStructuredProgressForCompletedTask(prev, updatedTask, nowIso)
          : removeTaskAutoStubs(prev, taskId);
      return {
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? updatedTask : t)),
        progressLogs: synced.progressLogs,
        studyRecords: synced.studyRecords,
      };
    });
  };

  const markLinkedTaskDone = (prev: LevelUpState, taskId?: string): TaskItem[] => {
    if (!taskId) return prev.tasks;
    return prev.tasks.map((t) =>
      t.id === taskId && t.status !== 'completed'
        ? { ...t, previousStatus: t.status, status: 'completed', completedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
        : t
    );
  };

  const handleMarkTaskInProgress = (taskId: string) => {
    mutate((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId && t.status === 'pending'
          ? {
              ...t,
              status: 'in_progress',
              startedAt: t.startedAt || new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            }
          : t
      ),
    }));
  };

  const handleAbandonLinkedTask = (taskId: string) => {
    mutate((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId && t.status !== 'completed'
          ? {
              ...t,
              status: 'pending',
              abandonedAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            }
          : t
      ),
    }));
  };

  const openRunCard = (run: RunRecord) => {
    const unitMeters = state.settings.distanceUnit === 'mi' ? 1609.344 : 1000;
    const dist = run.distanceM / unitMeters;
    const pace = dist > 0 ? run.movingSec / dist : 0;
    const paceTotalSec = pace > 0 ? Math.round(pace) : 0;
    const paceStr = paceTotalSec > 0 ? `${Math.floor(paceTotalSec / 60)}:${String(paceTotalSec % 60).padStart(2, '0')}` : '--:--';
    setCardSeed({
      template: run.runType === 'sprint' || run.runType === 'interval' ? 'sprinting' : 'running',
      sourceKind: 'run',
      sourceId: run.id,
      title: run.title,
      subtitle: `${run.runType.toUpperCase()} · Real GPS Recorded`,
      routePoints: run.points,
      metrics: [
        { key: 'dist', label: `Distance (${state.settings.distanceUnit})`, value: dist.toFixed(2), enabled: true },
        { key: 'time', label: 'Moving Time', value: `${Math.floor(run.movingSec / 60)}m ${run.movingSec % 60}s`, enabled: true },
        { key: 'pace', label: `Avg Pace /${state.settings.distanceUnit}`, value: paceStr, enabled: true },
        { key: 'elev', label: 'Elevation Gain', value: `+${run.elevationGainM}m`, enabled: true },
      ],
    });
    setCardStudioOpen(true);
  };

  const handleLoadSampleWeek = () => {
    const today = todayISO();
    const nowIso = new Date().toISOString();
    const sampleTasks: TaskItem[] = [
      { id: makeId('s'), title: 'Study Engineering Mathematics — Matrices', category: 'btech_study', workspaceType: 'study', status: 'completed', targetMinutes: 90, scheduledDate: today, scheduledTime: '08:00', completedAt: nowIso, createdAt: nowIso, updatedAt: nowIso },
      { id: makeId('s'), title: 'Read Atomic Habits — 20 pages', category: 'reading', workspaceType: 'reading', status: 'completed', targetMinutes: 30, scheduledDate: today, scheduledTime: '13:00', completedAt: nowIso, createdAt: nowIso, updatedAt: nowIso },
      { id: makeId('s'), title: 'Upper body strength & push-ups', category: 'gym', workspaceType: 'gym', status: 'pending', targetMinutes: 60, scheduledDate: today, scheduledTime: '17:30', createdAt: nowIso, updatedAt: nowIso },
      { id: makeId('s'), title: 'Call my mother', category: 'family', workspaceType: 'social', status: 'pending', targetMinutes: 20, scheduledDate: today, scheduledTime: '20:00', createdAt: nowIso, updatedAt: nowIso },
    ];
    const sampleGoals: FlexibleGoal[] = [
      { id: makeId('g'), scope: 'weekly', periodKey: getISOWeekKey(), title: 'Complete 3 gym sessions this week', category: 'gym', targetValue: 3, currentValue: 1, unit: 'sessions', completed: false, createdAt: nowIso, updatedAt: nowIso },
      { id: makeId('g'), scope: 'monthly', periodKey: getMonthKey(), title: 'Finish Atomic Habits', category: 'reading', targetValue: 320, currentValue: 64, unit: 'pages', completed: false, createdAt: nowIso, updatedAt: nowIso },
    ];
    mutate((prev) => ({
      ...prev,
      tasks: [...prev.tasks, ...sampleTasks],
      goals: [...prev.goals, ...sampleGoals],
      books:
        prev.books.length > 0
          ? prev.books
          : [{ id: makeId('bk'), title: 'Atomic Habits', author: 'James Clear', totalPages: 320, currentPage: 64, totalChapters: 20, chaptersCompleted: 4, totalMinutes: 110, notes: [{ id: makeId('bn'), text: 'You do not rise to the level of your goals; you fall to the level of your systems.', createdAt: nowIso }], finished: false, updatedAt: nowIso }],
      studyRecords:
        prev.studyRecords.length > 0
          ? prev.studyRecords
          : [{ id: makeId('st'), subject: 'Engineering Mathematics', topic: 'Eigenvalues & Eigenvectors', kind: 'revision', durationMin: 90, notes: 'Reviewed diagonalization proofs.', completed: true, date: today, createdAt: nowIso }],
      hasLoadedSample: true,
    }));
    setToast({ title: 'Sample starter data loaded', body: 'Clearly labeled example entries added — delete anytime.' });
  };

  const handleNavigate = (nextRoute: MainRoute) => {
    setWorkspace(null);
    setCardStudioOpen(false);
    setCardStudioReturnTarget(null);
    setCardSeed(null);
    if (nextRoute === 'ai') {
      setAiReplyReady(false);
    }
    setRouteHistory((prev) => pushRouteHistory(prev, nextRoute));
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderMainContent = () => {
    const returnRouteLabel = ROUTE_LABELS[route] || 'Tasks';

    if (cardStudioOpen) {
      const studioBackLabel = workspace
        ? WORKSPACE_LABELS[workspace.type]
        : cardStudioReturnTarget === 'progress_log'
        ? 'Log Progress'
        : returnRouteLabel;
      return (
        <ActivityCardStudio
          state={state}
          seed={cardSeed}
          backLabel={studioBackLabel}
          onSaveCard={(card: SavedActivityCard) => {
            mutate((prev) => {
              const existing = prev.savedCards || [];
              const exists = existing.some((c) => c.id === card.id);
              return {
                ...prev,
                savedCards: exists
                  ? existing.map((c) => (c.id === card.id ? card : c))
                  : [card, ...existing],
              };
            });
          }}
          onDeleteCard={(cardId: string) => {
            mutate((prev) => ({
              ...prev,
              savedCards: (prev.savedCards || []).filter((c) => c.id !== cardId),
            }));
          }}
          onBack={() => {
            setCardStudioOpen(false);
            setCardSeed(null);
            if (cardStudioReturnTarget === 'progress_log') {
              setCardStudioReturnTarget(null);
              setProgressLogOpen(true);
            }
          }}
        />
      );
    }

    if (workspace) {
      if (workspace.type === 'running') {
        const linkedTask = workspace.taskId
          ? state.tasks.find((t) => t.id === workspace.taskId)
          : undefined;
        return (
          <RunningWorkspace
            runs={state.runs}
            distanceUnit={state.settings.distanceUnit}
            defaultRunType={workspace.runType}
            linkedTask={linkedTask}
            returnRouteLabel={returnRouteLabel}
            onSaveRun={(run, taskId) =>
              mutate((prev) => {
                if (prev.runs.some((r) => r.id === run.id)) return prev;
                const cleaned = removeTaskAutoStubs(prev, taskId);
                return {
                  ...prev,
                  runs: [...prev.runs, run],
                  tasks: markLinkedTaskDone(prev, taskId),
                  progressLogs: cleaned.progressLogs,
                  studyRecords: cleaned.studyRecords,
                };
              })
            }
            onUpdateRun={(run: RunRecord) =>
              mutate((prev) => ({
                ...prev,
                runs: prev.runs.map((r) => (r.id === run.id ? run : r)),
              }))
            }
            onDeleteRun={(id: string) =>
              mutate((prev) => ({
                ...prev,
                runs: prev.runs.filter((r) => r.id !== id),
              }))
            }
            onStartLinkedTask={handleMarkTaskInProgress}
            onCompleteLinkedTask={handleToggleComplete}
            onAbandonLinkedTask={handleAbandonLinkedTask}
            onOpenCardStudio={openRunCard}
            onBack={() => setWorkspace(null)}
          />
        );
      }
      if (workspace.type === 'gym') {
        const linkedTask = workspace.taskId
          ? state.tasks.find((t) => t.id === workspace.taskId)
          : undefined;
        return (
          <GymWorkspace
            routines={state.gymRoutines}
            sessions={state.gymSessions}
            weeklyPlan={state.weeklyWorkoutPlan}
            activeProgram={state.activeWorkoutProgram}
            tasks={state.tasks}
            calisthenicsLogs={state.calisthenicsLogs}
            customExercises={state.customExercises || []}
            weightUnit={state.settings.weightUnit}
            weekStart={state.settings.weekStart}
            illustrationStyle={state.settings.exerciseIllustrationStyle || 'hybrid'}
            onUpdateIllustrationStyle={(nextStyle) =>
              mutate((prev) => ({
                ...prev,
                settings: { ...prev.settings, exerciseIllustrationStyle: nextStyle },
              }))
            }
            linkedTask={linkedTask}
            returnRouteLabel={returnRouteLabel}
            onSaveWeeklyPlan={(plan) =>
              mutate((prev) => ({
                ...prev,
                weeklyWorkoutPlan: plan,
                tasks: syncWeeklyPlanToTasks({ ...prev, weeklyWorkoutPlan: plan }, plan),
              }))
            }
            onUpdateActiveProgram={(next) =>
              mutate((prev) => ({
                ...prev,
                activeWorkoutProgram: next,
              }))
            }
            onSaveRoutine={(rt: GymRoutine) =>
              mutate((prev) => ({
                ...prev,
                gymRoutines: prev.gymRoutines.some((r) => r.id === rt.id)
                  ? prev.gymRoutines.map((r) => (r.id === rt.id ? rt : r))
                  : [rt, ...prev.gymRoutines],
              }))
            }
            onDeleteRoutine={(id) =>
              mutate((prev) => ({ ...prev, gymRoutines: prev.gymRoutines.filter((r) => r.id !== id) }))
            }
            onSaveSession={(sess: GymSession, explicitTaskId?: string) =>
              mutate((prev) => {
                if (prev.gymSessions.some((s) => s.id === sess.id)) return prev;
                const sessDate =
                  sess.scheduledDate || toLocalDateKey(sess.createdAt) || todayISO();
                const targetTaskId =
                  explicitTaskId ||
                  prev.tasks.find(
                    (t) => t.id === planTaskIdForDate(sessDate) && t.status !== 'completed'
                  )?.id ||
                  prev.tasks.find(
                    (t) =>
                      t.category === 'gym' &&
                      t.scheduledDate === sessDate &&
                      t.status !== 'completed'
                  )?.id;
                const activeProgramId =
                  !sess.programId && prev.activeWorkoutProgram?.status === 'active'
                    ? prev.activeWorkoutProgram.programId
                    : sess.programId;
                const sessToSave: GymSession = {
                  ...sess,
                  ...(targetTaskId && !sess.taskId ? { taskId: targetTaskId } : {}),
                  ...(activeProgramId ? { programId: activeProgramId } : {}),
                };

                const cleaned = removeTaskAutoStubs(prev, targetTaskId);
                const updatedTasks = markLinkedTaskDone(prev, targetTaskId);

                const unitMult = prev.settings.weightUnit === 'lb' ? 2.20462 : 1;
                const volConverted = Math.round(sessToSave.totalVolumeKg * unitMult);
                const completedSetsCount = sessToSave.exercises.reduce(
                  (sum, e) => sum + e.sets.filter((s) => s.completed).length,
                  0
                );
                const gymDurationMin =
                  sessToSave.durationSec > 0
                    ? Math.max(1, Math.round(sessToSave.durationSec / 60))
                    : undefined;

                const gymProgressEntry: ProgressLogEntry = {
                  id: `prg_gym_${sessToSave.id}`,
                  rawText: `${sessToSave.routineName} — ${sessToSave.exercises.length} exercises, ${completedSetsCount} sets${
                    volConverted > 0 ? `, ${volConverted} ${prev.settings.weightUnit}` : ''
                  }`,
                  activityName: sessToSave.routineName,
                  category: 'Gym & Strength',
                  quantity: volConverted > 0 ? volConverted : completedSetsCount,
                  unit: volConverted > 0 ? prev.settings.weightUnit : 'sets',
                  durationMin: gymDurationMin,
                  date: sessDate,
                  notes: sessToSave.notes,
                  linkedTaskId: targetTaskId,
                  aiParsed: false,
                  createdAt: sessToSave.createdAt,
                  updatedAt: sessToSave.createdAt,
                };

                const sessWeekKey = getISOWeekKey(new Date(`${sessDate}T12:00:00`));
                const sessMonthKey = getMonthKey(new Date(`${sessDate}T12:00:00`));
                const nowIso = new Date().toISOString();
                const updatedGoals = prev.goals.map((g) => {
                  const matchesPeriod =
                    (g.scope === 'weekly' && g.periodKey === sessWeekKey) ||
                    (g.scope === 'monthly' && g.periodKey === sessMonthKey);
                  if (g.category !== 'gym' || !matchesPeriod) return g;
                  const delta = /min/i.test(g.unit)
                    ? gymDurationMin || Math.max(15, completedSetsCount * 3)
                    : /set/i.test(g.unit)
                    ? completedSetsCount
                    : 1;
                  const nextVal = Math.round((g.currentValue + delta) * 10) / 10;
                  return {
                    ...g,
                    currentValue: nextVal,
                    completed: nextVal >= g.targetValue,
                    updatedAt: nowIso,
                  };
                });

                const nextSessions = [...prev.gymSessions, sessToSave];
                const syncedTasks = prev.weeklyWorkoutPlan?.syncToTasks
                  ? syncWeeklyPlanToTasks(
                      { ...prev, tasks: updatedTasks, gymSessions: nextSessions },
                      prev.weeklyWorkoutPlan
                    )
                  : updatedTasks;

                return {
                  ...prev,
                  gymSessions: nextSessions,
                  tasks: syncedTasks,
                  goals: updatedGoals,
                  progressLogs: [
                    gymProgressEntry,
                    ...(cleaned.progressLogs || []).filter((p) => p.id !== gymProgressEntry.id),
                  ],
                  studyRecords: cleaned.studyRecords,
                };
              })
            }
            onUpdateSession={(sess: GymSession) =>
              mutate((prev) => ({
                ...prev,
                gymSessions: prev.gymSessions.map((s) => (s.id === sess.id ? sess : s)),
              }))
            }
            onDeleteSession={(id: string) =>
              mutate((prev) => {
                const deleted = prev.gymSessions.find((s) => s.id === id);
                const nextProgress = (prev.progressLogs || []).filter(
                  (p) => p.id !== `prg_gym_${id}`
                );
                let nextGoals = prev.goals;
                if (deleted) {
                  const delDate =
                    deleted.scheduledDate || toLocalDateKey(deleted.createdAt) || todayISO();
                  const delWeekKey = getISOWeekKey(new Date(`${delDate}T12:00:00`));
                  const delMonthKey = getMonthKey(new Date(`${delDate}T12:00:00`));
                  const completedSetsCount = deleted.exercises.reduce(
                    (sum, e) => sum + e.sets.filter((s) => s.completed).length,
                    0
                  );
                  const gymDurationMin =
                    deleted.durationSec > 0
                      ? Math.max(1, Math.round(deleted.durationSec / 60))
                      : undefined;
                  const nowIso = new Date().toISOString();
                  nextGoals = prev.goals.map((g) => {
                    const matchesPeriod =
                      (g.scope === 'weekly' && g.periodKey === delWeekKey) ||
                      (g.scope === 'monthly' && g.periodKey === delMonthKey);
                    if (g.category !== 'gym' || !matchesPeriod) return g;
                    const delta = /min/i.test(g.unit)
                      ? gymDurationMin || Math.max(15, completedSetsCount * 3)
                      : /set/i.test(g.unit)
                      ? completedSetsCount
                      : 1;
                    const nextVal = Math.max(0, Math.round((g.currentValue - delta) * 10) / 10);
                    return {
                      ...g,
                      currentValue: nextVal,
                      completed: nextVal >= g.targetValue,
                      updatedAt: nowIso,
                    };
                  });
                }
                return {
                  ...prev,
                  gymSessions: prev.gymSessions.filter((s) => s.id !== id),
                  progressLogs: nextProgress,
                  goals: nextGoals,
                };
              })
            }
            onSaveCalisthenics={(log: CalisthenicsLog, taskId?: string) =>
              mutate((prev) => {
                const cleaned = removeTaskAutoStubs(prev, taskId);
                return {
                  ...prev,
                  calisthenicsLogs: [...prev.calisthenicsLogs, log],
                  tasks: markLinkedTaskDone(prev, taskId),
                  progressLogs: cleaned.progressLogs,
                  studyRecords: cleaned.studyRecords,
                };
              })
            }
            onDeleteCalisthenics={(id: string) =>
              mutate((prev) => ({
                ...prev,
                calisthenicsLogs: prev.calisthenicsLogs.filter((c) => c.id !== id),
              }))
            }
            onSaveCustomExercise={(ex: ExerciseDefinition) =>
              mutate((prev) => ({
                ...prev,
                customExercises: [ex, ...(prev.customExercises || [])],
              }))
            }
            onDeleteCustomExercise={(id: string) =>
              mutate((prev) => ({
                ...prev,
                customExercises: (prev.customExercises || []).filter((e) => e.id !== id),
              }))
            }
            onStartLinkedTask={handleMarkTaskInProgress}
            onCompleteLinkedTask={handleToggleComplete}
            onAbandonLinkedTask={handleAbandonLinkedTask}
            onOpenCardStudio={(kind, payload) => {
              if (kind === 'gym') {
                const s = payload as GymSession;
                const unitMult = state.settings.weightUnit === 'lb' ? 2.20462 : 1;
                setCardSeed({
                  template: 'gym',
                  sourceKind: 'gym',
                  sourceId: s.id,
                  title: s.routineName,
                  subtitle: `${s.exercises.length} exercises completed`,
                  metrics: [
                    { key: 'vol', label: `Volume (${state.settings.weightUnit})`, value: String(Math.round(s.totalVolumeKg * unitMult)), enabled: true },
                    { key: 'dur', label: 'Duration', value: `${Math.round(s.durationSec / 60)}m`, enabled: true },
                  ],
                });
              } else {
                const p = payload as { total: number; bestSet: number };
                setCardSeed({
                  template: kind,
                  title: kind === 'pushups' ? 'Push-Ups Today' : 'Pull-Ups Today',
                  subtitle: 'Verified calisthenics log',
                  metrics: [
                    { key: 'tot', label: 'Total Reps', value: String(p.total), enabled: true },
                    { key: 'best', label: 'Best Set', value: `${p.bestSet} reps`, enabled: true },
                  ],
                });
              }
              setCardStudioOpen(true);
            }}
            onBack={() => setWorkspace(null)}
          />
        );
      }
      if (workspace.type === 'study') {
        const linkedTask = workspace.taskId
          ? state.tasks.find((t) => t.id === workspace.taskId)
          : undefined;
        return (
          <StudyWorkspace
            records={state.studyRecords}
            linkedTask={linkedTask}
            returnRouteLabel={returnRouteLabel}
            onAddRecord={(rec: StudyRecord, taskId?: string) =>
              mutate((prev) => {
                const cleaned = removeTaskAutoStubs(prev, taskId);
                return {
                  ...prev,
                  studyRecords: [...cleaned.studyRecords, rec],
                  tasks: markLinkedTaskDone(prev, taskId),
                  progressLogs: cleaned.progressLogs,
                };
              })
            }
            onUpdateRecord={(rec: StudyRecord) =>
              mutate((prev) => ({
                ...prev,
                studyRecords: prev.studyRecords.map((r) => (r.id === rec.id ? rec : r)),
              }))
            }
            onDeleteRecord={(id: string) =>
              mutate((prev) => ({
                ...prev,
                studyRecords: prev.studyRecords.filter((r) => r.id !== id),
              }))
            }
            onStartLinkedTask={handleMarkTaskInProgress}
            onCompleteLinkedTask={handleToggleComplete}
            onAbandonLinkedTask={handleAbandonLinkedTask}
            onOpenCardStudio={(rec) => {
              setCardSeed({
                template: 'study',
                sourceKind: 'study',
                sourceId: rec.id,
                title: rec.subject,
                subtitle: rec.topic,
                metrics: [
                  { key: 'dur', label: 'Focus Time', value: `${rec.durationMin}m`, enabled: true },
                  { key: 'kind', label: 'Mode', value: rec.kind, enabled: true },
                ],
              });
              setCardStudioOpen(true);
            }}
            onBack={() => setWorkspace(null)}
          />
        );
      }
      if (workspace.type === 'gate') {
        const linkedTask = workspace.taskId
          ? state.tasks.find((t) => t.id === workspace.taskId)
          : undefined;
        return (
          <GateWorkspace
            topics={state.gateTopics}
            mocks={state.gateMocks}
            linkedTask={linkedTask}
            returnRouteLabel={returnRouteLabel}
            onSaveTopic={(t: GateTopic, taskId?: string) =>
              mutate((prev) => {
                const exists = prev.gateTopics.some((x) => x.id === t.id);
                const cleaned = removeTaskAutoStubs(prev, taskId);
                return {
                  ...prev,
                  gateTopics: exists ? prev.gateTopics.map((x) => (x.id === t.id ? t : x)) : [...prev.gateTopics, t],
                  tasks: markLinkedTaskDone(prev, taskId),
                  progressLogs: cleaned.progressLogs,
                  studyRecords: cleaned.studyRecords,
                };
              })
            }
            onDeleteTopic={(id: string) =>
              mutate((prev) => ({
                ...prev,
                gateTopics: prev.gateTopics.filter((t) => t.id !== id),
              }))
            }
            onAddMock={(m: GateMockTest, taskId?: string) =>
              mutate((prev) => {
                const cleaned = removeTaskAutoStubs(prev, taskId);
                return {
                  ...prev,
                  gateMocks: [...prev.gateMocks, m],
                  tasks: markLinkedTaskDone(prev, taskId),
                  progressLogs: cleaned.progressLogs,
                  studyRecords: cleaned.studyRecords,
                };
              })
            }
            onDeleteMock={(id: string) =>
              mutate((prev) => ({
                ...prev,
                gateMocks: prev.gateMocks.filter((m) => m.id !== id),
              }))
            }
            onCompleteLinkedTask={handleToggleComplete}
            onOpenCardStudio={(seed) => {
              setCardSeed({
                template: 'study',
                title: seed.title,
                subtitle: seed.subtitle,
                metrics: [
                  { key: 'score', label: 'Score', value: seed.scoreLabel, enabled: true },
                  { key: 'acc', label: 'Accuracy', value: seed.accLabel, enabled: true },
                ],
              });
              setCardStudioOpen(true);
            }}
            onBack={() => setWorkspace(null)}
          />
        );
      }
      if (workspace.type === 'reading') {
        const linkedTask = workspace.taskId
          ? state.tasks.find((t) => t.id === workspace.taskId)
          : undefined;
        return (
          <ReadingWorkspace
            books={state.books}
            linkedTask={linkedTask}
            returnRouteLabel={returnRouteLabel}
            onSaveBook={(b: BookRecord, taskId?: string) =>
              mutate((prev) => {
                const exists = prev.books.some((x) => x.id === b.id);
                const cleaned = removeTaskAutoStubs(prev, taskId);
                return {
                  ...prev,
                  books: exists ? prev.books.map((x) => (x.id === b.id ? b : x)) : [...prev.books, b],
                  tasks: markLinkedTaskDone(prev, taskId),
                  progressLogs: cleaned.progressLogs,
                  studyRecords: cleaned.studyRecords,
                };
              })
            }
            onDeleteBook={(id: string) =>
              mutate((prev) => ({
                ...prev,
                books: prev.books.filter((b) => b.id !== id),
              }))
            }
            onStartLinkedTask={handleMarkTaskInProgress}
            onCompleteLinkedTask={handleToggleComplete}
            onAbandonLinkedTask={handleAbandonLinkedTask}
            onOpenCardStudio={(b) => {
              setCardSeed({
                template: 'reading',
                sourceKind: 'reading',
                sourceId: b.id,
                title: b.title,
                subtitle: `by ${b.author}`,
                metrics: [
                  { key: 'pg', label: 'Pages Read', value: `${b.currentPage}/${b.totalPages}`, enabled: true },
                  { key: 'time', label: 'Reading Time', value: `${b.totalMinutes}m`, enabled: true },
                ],
              });
              setCardStudioOpen(true);
            }}
            onBack={() => setWorkspace(null)}
          />
        );
      }
      if (workspace.type === 'meditation') {
        const linkedTask = workspace.taskId
          ? state.tasks.find((t) => t.id === workspace.taskId)
          : undefined;
        return (
          <MeditationWorkspace
            sessions={state.meditations}
            linkedTask={linkedTask}
            returnRouteLabel={returnRouteLabel}
            onSave={(s: MeditationSession, taskId?: string) =>
              mutate((prev) => {
                const cleaned = removeTaskAutoStubs(prev, taskId);
                return {
                  ...prev,
                  meditations: [...prev.meditations, s],
                  tasks: markLinkedTaskDone(prev, taskId),
                  progressLogs: cleaned.progressLogs,
                  studyRecords: cleaned.studyRecords,
                };
              })
            }
            onDelete={(id: string) =>
              mutate((prev) => ({
                ...prev,
                meditations: prev.meditations.filter((m) => m.id !== id),
              }))
            }
            onStartLinkedTask={handleMarkTaskInProgress}
            onCompleteLinkedTask={handleToggleComplete}
            onAbandonLinkedTask={handleAbandonLinkedTask}
            onOpenCardStudio={(s) => {
              setCardSeed({
                template: 'progress',
                sourceKind: 'custom',
                sourceId: s.id,
                title: 'Meditation & Calm',
                subtitle: `${s.mode.toUpperCase()} Breathing · ${new Date(s.createdAt).toLocaleDateString()}`,
                metrics: [
                  {
                    key: 'dur',
                    label: 'Duration',
                    value: `${Math.max(1, Math.round(s.durationSec / 60))}m`,
                    enabled: true,
                  },
                  { key: 'mode', label: 'Pattern', value: s.mode.toUpperCase(), enabled: true },
                ],
              });
              setCardStudioOpen(true);
            }}
            onBack={() => setWorkspace(null)}
          />
        );
      }
      if (workspace.type === 'health') {
        const linkedTask = workspace.taskId
          ? state.tasks.find((t) => t.id === workspace.taskId)
          : undefined;
        return (
          <HealthWorkspace
            habits={state.habits}
            linkedTask={linkedTask}
            returnRouteLabel={returnRouteLabel}
            onUpdateHabit={(log: DailyHabitLog) =>
              mutate((prev) => ({ ...prev, habits: { ...prev.habits, [log.date]: log } }))
            }
            onCompleteLinkedTask={handleToggleComplete}
            onBack={() => setWorkspace(null)}
          />
        );
      }
      if (workspace.type === 'social') {
        const linkedTask = workspace.taskId
          ? state.tasks.find((t) => t.id === workspace.taskId)
          : undefined;
        return (
          <SocialWorkspace
            logs={state.relationships}
            linkedTask={linkedTask}
            returnRouteLabel={returnRouteLabel}
            onAddLog={(log: RelationshipLog, taskId?: string) =>
              mutate((prev) => {
                const cleaned = removeTaskAutoStubs(prev, taskId);
                return {
                  ...prev,
                  relationships: [...prev.relationships, log],
                  tasks: markLinkedTaskDone(prev, taskId),
                  progressLogs: cleaned.progressLogs,
                  studyRecords: cleaned.studyRecords,
                };
              })
            }
            onUpdateLog={(log: RelationshipLog) =>
              mutate((prev) => ({
                ...prev,
                relationships: prev.relationships.map((r) => (r.id === log.id ? log : r)),
              }))
            }
            onDeleteLog={(id: string) =>
              mutate((prev) => ({
                ...prev,
                relationships: prev.relationships.filter((r) => r.id !== id),
              }))
            }
            onCompleteLinkedTask={handleToggleComplete}
            onBack={() => setWorkspace(null)}
          />
        );
      }
      const linkedJournalTask = workspace.taskId
        ? state.tasks.find((t) => t.id === workspace.taskId)
        : undefined;
      return (
        <JournalWorkspace
          entries={state.journals}
          linkedTask={linkedJournalTask}
          returnRouteLabel={returnRouteLabel}
          onAddEntry={(entry: JournalEntry, taskId?: string) =>
            mutate((prev) => {
              const cleaned = removeTaskAutoStubs(prev, taskId);
              return {
                ...prev,
                journals: [...prev.journals, entry],
                tasks: markLinkedTaskDone(prev, taskId),
                progressLogs: cleaned.progressLogs,
                studyRecords: cleaned.studyRecords,
              };
            })
          }
          onUpdateEntry={(entry: JournalEntry) =>
            mutate((prev) => ({
              ...prev,
              journals: prev.journals.map((j) => (j.id === entry.id ? entry : j)),
            }))
          }
          onDeleteEntry={(id: string) =>
            mutate((prev) => ({
              ...prev,
              journals: prev.journals.filter((j) => j.id !== id),
            }))
          }
          onCompleteLinkedTask={handleToggleComplete}
          onBack={() => setWorkspace(null)}
        />
      );
    }

    switch (route) {
      case 'home':
        return (
          <HomeView
            state={state}
            onGoToTasks={() => handleNavigate('tasks')}
            onOpenWakeUp={() => handleNavigate('wakeup')}
            onOpenScans={() => handleNavigate('scans')}
          />
        );
      case 'tasks':
        return (
          <TasksView
            state={state}
            isOnline={isOnline}
            onAddTask={handleAddTask}
            onToggleComplete={handleToggleComplete}
            onUndoComplete={handleUndoComplete}
            onSetStatus={handleSetStatus}
            onMarkTaskAttendance={handleMarkTaskAttendance}
            onDeleteTask={(id) =>
              mutate((prev) => {
                const cleaned = removeTaskAutoStubs(prev, id);
                return {
                  ...prev,
                  tasks: prev.tasks.filter((t) => t.id !== id),
                  alarms: prev.alarms.filter((a) => a.taskId !== id),
                  progressLogs: cleaned.progressLogs,
                  studyRecords: cleaned.studyRecords,
                };
              })
            }
            onOpenWorkspace={(type, taskId, runType) => setWorkspace({ type, taskId, runType })}
            onOpenProgressLog={() => setProgressLogOpen(true)}
            onNavigate={handleNavigate}
          />
        );
      case 'planning':
        return (
          <PlanningView
            state={state}
            onAddDailyTask={handleAddTask}
            onImportTimetableTasks={handleImportTimetableTasks}
            onAddScheduledBatch={handleAddScheduledBatch}
            onLogAttendance={handleLogManualAttendance}
            onDeleteAttendanceRecord={handleDeleteAttendanceRecord}
            onSetAttendanceTargetPct={handleSetAttendanceTargetPct}
            onSaveExamDeadline={handleSaveExamDeadline}
            onDeleteExamDeadline={handleDeleteExamDeadline}
            onScheduleExamStudyToday={handleScheduleExamStudyToday}
            onUpdateAutoPlanPrefs={handleUpdateAutoPlanPrefs}
            onRescheduleTask={(taskId, date, time) =>
              mutate((prev) => ({
                ...prev,
                tasks: prev.tasks.map((t) =>
                  t.id === taskId ? { ...t, scheduledDate: date, scheduledTime: time, updatedAt: new Date().toISOString() } : t
                ),
                alarms: prev.alarms.map((a) =>
                  a.taskId === taskId ? { ...a, date, time, lastTriggeredKey: undefined } : a
                ),
              }))
            }
            onSaveGoal={(goal: FlexibleGoal) =>
              mutate((prev) => {
                const exists = prev.goals.some((g) => g.id === goal.id);
                return {
                  ...prev,
                  goals: exists ? prev.goals.map((g) => (g.id === goal.id ? goal : g)) : [...prev.goals, goal],
                };
              })
            }
            onDeleteGoal={(goalId) =>
              mutate((prev) => ({ ...prev, goals: prev.goals.filter((g) => g.id !== goalId) }))
            }
            onSaveReviewNote={(periodKey, note) =>
              mutate((prev) => ({ ...prev, reviewNotes: { ...prev.reviewNotes, [periodKey]: note } }))
            }
          />
        );
      case 'discipline':
        return (
          <DisciplineView
            state={state}
            onUpdateDiscipline={(next: DisciplineState) =>
              mutate((prev) => ({ ...prev, discipline: next }))
            }
            onOpenWorkspace={(type) => setWorkspace({ type })}
            onOpenWellbeing={() => handleNavigate('wellbeing')}
          />
        );
      case 'wellbeing':
        return (
          <WellbeingView
            state={state}
            onUpdateWellbeing={(next: WellbeingConfig) =>
              mutate((prev) => ({ ...prev, wellbeing: next }))
            }
            onOpenWorkspace={(type) => setWorkspace({ type })}
            onOpenDiscipline={() => handleNavigate('discipline')}
          />
        );
      case 'wakeup':
        return (
          <WakeUpMissionsView
            state={state}
            onSaveAlarm={(alarm: WakeUpAlarm) =>
              mutate((prev) => {
                const list = prev.wakeUpAlarms || [];
                const exists = list.some((a) => a.id === alarm.id);
                return {
                  ...prev,
                  wakeUpAlarms: exists
                    ? list.map((a) => (a.id === alarm.id ? alarm : a))
                    : [...list, alarm],
                };
              })
            }
            onToggleAlarm={(alarmId: string, enabled: boolean) =>
              mutate((prev) => ({
                ...prev,
                wakeUpAlarms: (prev.wakeUpAlarms || []).map((a) =>
                  a.id === alarmId
                    ? {
                        ...a,
                        enabled,
                        state: enabled ? 'scheduled' : 'cancelled',
                        updatedAt: new Date().toISOString(),
                      }
                    : a
                ),
              }))
            }
            onDeleteAlarm={(alarmId: string) => {
              void nativeDeleteWakeUpAlarm(alarmId);
              mutate((prev) => ({
                ...prev,
                wakeUpAlarms: (prev.wakeUpAlarms || []).filter((a) => a.id !== alarmId),
              }));
            }}
            onUpdateSettings={(next: WakeUpSettings) =>
              mutate((prev) => ({ ...prev, wakeUpSettings: next }))
            }
            onClearHistory={() =>
              mutate((prev) => ({ ...prev, wakeUpHistory: [] }))
            }
            onLogHistoryToGym={(rec: WakeUpHistoryRecord) => {
              if (rec.loggedToGym || !rec.missionType || !rec.achievedValue) return;
              const todayKey = todayISO();
              const nowIso = new Date().toISOString();
              mutate((prev) => {
                const nextHistory = (prev.wakeUpHistory || []).map((h) =>
                  h.id === rec.id ? { ...h, loggedToGym: true } : h
                );
                if (rec.missionType === 'pushup') {
                  const cali: CalisthenicsLog = {
                    id: makeId('cali'),
                    exercise: 'pushup',
                    variation: 'Standard Push-Up (Wake-Up Mission)',
                    loadType: 'bodyweight',
                    loadKg: 0,
                    sets: [rec.achievedValue || 0],
                    date: todayKey,
                    createdAt: nowIso,
                  };
                  return {
                    ...prev,
                    wakeUpHistory: nextHistory,
                    calisthenicsLogs: [...prev.calisthenicsLogs, cali],
                  };
                }
                const session: GymSession = {
                  id: makeId('gym'),
                  routineName: `Wake-Up Mission (${rec.missionType === 'squat' ? 'Squats' : 'Plank'})`,
                  durationSec: rec.durationSec,
                  totalVolumeKg: 0,
                  exercises: [
                    {
                      id: makeId('wex'),
                      name: rec.missionType === 'squat' ? 'Bodyweight Squat' : 'Plank',
                      muscleGroup: rec.missionType === 'squat' ? 'Legs' : 'Core',
                      equipment: 'Bodyweight',
                      restSeconds: 60,
                      sets: [
                        {
                          id: makeId('wset'),
                          type: 'working',
                          weightKg: 0,
                          reps: rec.missionType === 'squat' ? rec.achievedValue || 0 : 1,
                          durationSec: rec.missionType === 'plank' ? rec.achievedValue : undefined,
                          completed: true,
                        },
                      ],
                    },
                  ],
                  notes: 'Opted in from Wake-Up Mission completion',
                  createdAt: nowIso,
                };
                return {
                  ...prev,
                  wakeUpHistory: nextHistory,
                  gymSessions: [...prev.gymSessions, session],
                };
              });
              setToast({
                title: 'Logged to Gym',
                body: `Added ${rec.achievedValue} ${rec.unit} from your Wake-Up Mission to Gym logs.`,
              });
            }}
            onTestAlarmTrigger={(alarm: WakeUpAlarm) => {
              const current = stateRef.current;
              setActiveWakeUp({
                alarm,
                mission: selectRandomizedMission(
                  alarm,
                  Math.random,
                  deriveWakeUpSelectionContext({
                    gymSessions: current.gymSessions,
                    calisthenicsLogs: current.calisthenicsLogs,
                    wakeUpHistory: current.wakeUpHistory,
                  })
                ),
                triggeredAtIso: new Date().toISOString(),
              });
            }}
          />
        );
      case 'scans':
        return (
          <BodyScansView
            state={state}
            onSavePostureScan={(scan: PostureScanRecord, photoDataUrl?: string) => {
              if (photoDataUrl) {
                void saveScanPhoto({
                  id: scan.id,
                  kind: 'posture',
                  dataUrl: photoDataUrl,
                  createdAt: scan.createdAt,
                });
              }
              mutate((prev) => ({
                ...prev,
                postureScans: [scan, ...(prev.postureScans || [])].slice(0, 120),
              }));
            }}
            onSaveOutfitScan={(scan: OutfitScanRecord, photoDataUrl?: string) => {
              if (photoDataUrl) {
                void saveScanPhoto({
                  id: scan.id,
                  kind: 'outfit',
                  dataUrl: photoDataUrl,
                  createdAt: scan.createdAt,
                });
              }
              mutate((prev) => ({
                ...prev,
                outfitScans: [scan, ...(prev.outfitScans || [])].slice(0, 120),
              }));
            }}
            onDeletePostureScan={(scanId: string) => {
              void deleteScanPhoto(scanId);
              mutate((prev) => ({
                ...prev,
                postureScans: (prev.postureScans || []).filter((s) => s.id !== scanId),
              }));
            }}
            onDeleteOutfitScan={(scanId: string) => {
              void deleteScanPhoto(scanId);
              mutate((prev) => ({
                ...prev,
                outfitScans: (prev.outfitScans || []).filter((s) => s.id !== scanId),
              }));
            }}
            onClearStoredPhotosOnly={() => {
              mutate((prev) => ({
                ...prev,
                postureScans: (prev.postureScans || []).map((s) => ({ ...s, hasStoredPhoto: false })),
                outfitScans: (prev.outfitScans || []).map((s) => ({ ...s, hasStoredPhoto: false })),
              }));
            }}
            onClearAllScans={() => {
              mutate((prev) => ({
                ...prev,
                postureScans: [],
                outfitScans: [],
                bodyScanSettings: prev.bodyScanSettings || createDefaultBodyScanSettings(),
              }));
            }}
            onUpdateSettings={(next: BodyScanSettings) =>
              mutate((prev) => ({ ...prev, bodyScanSettings: next }))
            }
            onSaveBodyMeasurement={(entry: BodyMeasurementEntry) => {
              mutate((prev) => {
                const others = (prev.bodyMeasurements || []).filter((item) => item.id !== entry.id);
                return {
                  ...prev,
                  bodyMeasurements: [entry, ...others].slice(0, 500),
                };
              });
            }}
            onDeleteBodyMeasurement={(entryId: string) => {
              mutate((prev) => ({
                ...prev,
                bodyMeasurements: (prev.bodyMeasurements || []).filter((item) => item.id !== entryId),
              }));
            }}
            onOpenExercise={(ex: ExerciseDefinition) => setGuidelinesExercise(ex)}
          />
        );
      case 'ai':
        return (
          <AICompanionView
            user={user}
            state={state}
            isOnline={isOnline}
            onUpdateHistory={(msgs: ChatMessage[]) =>
              mutate((prev) => ({ ...prev, chatHistory: msgs }))
            }
          />
        );
      case 'stats':
        return (
          <StatisticsView
            state={state}
            onOpenCardStudio={(seed) => {
              setCardSeed(seed);
              setCardStudioOpen(true);
            }}
          />
        );
      case 'settings':
        return (
          <SettingsView
            user={user}
            state={state}
            onUpdateSettings={(patch: Partial<AppSettings>) =>
              mutate((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }))
            }
            onOpenCardStudio={() => {
              setCardSeed(null);
              setCardStudioOpen(true);
            }}
            onOpenAccountCentre={() => setAccountOpen(true)}
            onOpenNotificationCentre={() => setNotificationCentreOpen(true)}
            onRunNotificationCheck={() => runNotificationEvaluation({ manual: true })}
            onOpenWellbeing={() => handleNavigate('wellbeing')}
            onOpenWakeUp={() => handleNavigate('wakeup')}
            onOpenBodyScans={() => handleNavigate('scans')}
            appUpdate={appUpdate}
            onCheckAppUpdate={() => void checkForAppUpdate()}
            onApplyAppUpdate={() => void applyAppUpdate(appUpdate)}
            onScheduleMidnightUpdate={() => void scheduleMidnightAppUpdate(appUpdate)}
            onCancelAppUpdateDownload={() => void cancelAppUpdateDownload()}
            onOpenInstallPermissionSettings={() => void openInstallPermissionSettings()}
            onOpenReleaseNotes={() => {
              setReleaseNotesMode('history');
              setReleaseNotesOpen(true);
            }}
            onUpdateAppPreferences={(patch) => void setUpdatePreferences(patch)}
            onExportAll={() => {
              const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `levelup-backup-${todayISO()}.json`;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              window.setTimeout(() => URL.revokeObjectURL(url), 1500);
            }}
            onUpdatePersonalMemory={(nextMemory: PersonalMemoryEntry[]) => {
              mutate((prev) => ({
                ...prev,
                personalMemory: nextMemory,
              }));
            }}
            onImportAll={(rawJson) => {
              try {
                const parsed: unknown = JSON.parse(rawJson);
                if (!isLikelyLevelUpBackup(parsed)) {
                  setToast({
                    title: 'Import rejected',
                    body: 'Selected file does not look like a valid LEVEL UP backup. Existing data was not changed.',
                  });
                  return;
                }
                createSnapshot(stateRef.current, 'Pre-import safety snapshot');
                dirtySinceSyncRef.current = true;
                setState(normalizeState(parsed));
                setToast({
                  title: 'Backup restored',
                  body: 'A safety snapshot of your previous data was saved locally before restoring.',
                });
              } catch {
                setToast({ title: 'Import failed', body: 'Selected file is not valid LEVEL UP JSON backup data.' });
              }
            }}
            onLoadSampleWeek={handleLoadSampleWeek}
          />
        );
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)] flex flex-col">
      <Header
        user={user}
        syncStatus={syncStatus}
        unreadNotifications={(state.notificationHistory || []).filter((n) => !n.read && !n.dismissed).length}
        aiActive={route === 'ai' && !workspace && !cardStudioOpen}
        aiReplyReady={aiReplyReady && route !== 'ai'}
        onOpenNotifications={() => setNotificationCentreOpen(true)}
        onOpenAI={() => handleNavigate('ai')}
        onGoHome={() => handleNavigate('home')}
        onOpenAccount={() => setAccountOpen(true)}
        onOpenSecretGate={() => setSecretGateOpen(true)}
      />

      <div className="flex flex-1 min-h-0">
        <DesktopSidebar route={route} onNavigate={handleNavigate} />

        <main
          className={`flex-1 min-w-0 max-w-6xl w-full mx-auto overflow-x-clip px-3.5 sm:px-5 lg:px-7 ${
            isKeyboardOpen
              ? 'py-2 pb-2'
              : 'py-3.5 sm:py-5 pb-[calc(5rem+env(safe-area-inset-bottom,0px))]'
          } lg:py-5 lg:pb-8`}
        >
          <Suspense fallback={<div className="min-h-[40vh]" aria-hidden="true" />}>
            {renderMainContent()}
          </Suspense>
        </main>
      </div>

      {!isKeyboardOpen && <MobileBottomNav route={route} onNavigate={handleNavigate} />}

      <AppUpdateBanner
        update={appUpdate}
        onApply={() => void applyAppUpdate(appUpdate)}
        onOpenReleaseNotes={() => {
          setReleaseNotesMode('update');
          setReleaseNotesOpen(true);
        }}
        onScheduleMidnight={() => void scheduleMidnightAppUpdate(appUpdate)}
        onCancelDownload={() => void cancelAppUpdateDownload()}
        onOpenInstallSettings={() => void openInstallPermissionSettings()}
        onDismiss={() => void dismissAppUpdateBanner()}
      />

      <ReleaseNotesModal
        open={releaseNotesOpen}
        mode={releaseNotesMode}
        notes={
          releaseNotesMode === 'update'
            ? appUpdate.structuredReleaseNotes || {
                version: appUpdate.remoteVersion,
                versionCode: appUpdate.remoteVersionCode,
                date: todayISO(),
                title: appUpdate.remoteVersion
                  ? `LEVEL UP v${appUpdate.remoteVersion}`
                  : 'LEVEL UP Update',
                summary:
                  appUpdate.releaseNotes ||
                  'Latest updates and improvements are ready to install.',
                newFeatures: [],
                improvements: [],
                bugFixes: [],
                technicalChanges: [],
              }
            : getBundledCurrentReleaseNotes(
                appUpdate.installedVersionName || getCurrentBuild().version,
                appUpdate.installedVersionCode || getCurrentBuild().versionCode
              )
        }
        history={mergeReleaseHistory(
          releaseNotesMode === 'update'
            ? appUpdate.structuredReleaseNotes || null
            : getBundledCurrentReleaseNotes(
                appUpdate.installedVersionName || getCurrentBuild().version,
                appUpdate.installedVersionCode || getCurrentBuild().versionCode
              ),
          appUpdate.releaseHistory || []
        )}
        update={appUpdate}
        onClose={() => {
          if (releaseNotesMode === 'post_install') {
            markReleaseNotesSeen(
              appUpdate.installedVersionName || getCurrentBuild().version,
              appUpdate.installedVersionCode || getCurrentBuild().versionCode
            );
          }
          setReleaseNotesOpen(false);
        }}
        onApply={
          releaseNotesMode === 'update'
            ? () => {
                setReleaseNotesOpen(false);
                void applyAppUpdate(appUpdate);
              }
            : undefined
        }
        onScheduleMidnight={
          releaseNotesMode === 'update'
            ? () => {
                setReleaseNotesOpen(false);
                void scheduleMidnightAppUpdate(appUpdate);
              }
            : undefined
        }
        onRemindLater={
          releaseNotesMode === 'update'
            ? () => {
                setReleaseNotesOpen(false);
                void dismissAppUpdateBanner();
              }
            : undefined
        }
      />

      <MorningRolloverModal
        open={rolloverOpen}
        overdueTasks={overdueRolloverTasks}
        onMoveTask={(taskId, newDate) => {
          mutate((prev) => {
            const target = prev.tasks.find((t) => t.id === taskId);
            if (!target) return prev;
            const nowIso = new Date().toISOString();
            return {
              ...prev,
              tasks: prev.tasks.map((t) =>
                t.id === taskId ? { ...t, scheduledDate: newDate, updatedAt: nowIso } : t
              ),
              alarms: prev.alarms.map((a) =>
                a.taskId === taskId
                  ? { ...a, date: newDate, lastTriggeredDate: undefined }
                  : a
              ),
            };
          });
        }}
        onMoveAllToToday={() => {
          const today = todayISO();
          const ids = new Set(overdueRolloverTasks.map((t) => t.id));
          mutate((prev) => {
            const nowIso = new Date().toISOString();
            return {
              ...prev,
              tasks: prev.tasks.map((t) =>
                ids.has(t.id) ? { ...t, scheduledDate: today, updatedAt: nowIso } : t
              ),
              alarms: prev.alarms.map((a) =>
                a.taskId && ids.has(a.taskId)
                  ? { ...a, date: today, lastTriggeredDate: undefined }
                  : a
              ),
            };
          });
          setRolloverOpen(false);
          setToast({
            title: 'Tasks moved to Today',
            body: `Moved ${overdueRolloverTasks.length} unfinished ${overdueRolloverTasks.length === 1 ? 'task' : 'tasks'} to today.`,
          });
        }}
        onDropTask={(taskId) => {
          mutate((prev) => ({
            ...prev,
            tasks: prev.tasks.map((t) =>
              t.id === taskId
                ? { ...t, status: 'missed', updatedAt: new Date().toISOString() }
                : t
            ),
          }));
        }}
        onClose={() => {
          try {
            localStorage.setItem('lu_rollover_seen_date_v1', todayISO());
          } catch {
            // ignore
          }
          setRolloverOpen(false);
        }}
      />

      {/* Offline Status Notice */}
      {!isOnline && (
        <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-5 left-4 z-40 rounded-xl bg-amber-500 text-slate-950 px-3.5 py-2 text-xs font-medium flex items-center gap-2 shadow-lg">
          <WifiOff className="w-3.5 h-3.5" />
          <span>Offline Mode — Local data active</span>
        </div>
      )}

      {/* Achievement / Feedback Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-6 left-4 right-4 sm:left-auto sm:right-4 sm:max-w-sm z-40 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-xl flex items-start gap-3 animate-lu-rise"
        >
          <Award className="w-5 h-5 text-[var(--gold)] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[var(--fg)]">{toast.title}</div>
            <div className="text-xs text-[var(--muted)] mt-0.5">{toast.body}</div>
          </div>
        </div>
      )}

      {/* Active Audible Alarm */}
      {activeAlarm && (
        <AlarmOverlay
          alarm={activeAlarm}
          onSnooze={() => {
            const snoozeUntilMs = Date.now() + activeAlarm.snoozeMinutes * 60000;
            const next = new Date(snoozeUntilMs);
            const nextHHMM = `${String(next.getHours()).padStart(2, '0')}:${String(next.getMinutes()).padStart(2, '0')}`;
            mutate((prev) => ({
              ...prev,
              alarms: prev.alarms.map((a) =>
                a.id === activeAlarm.id ? { ...a, snoozeUntilMs, lastTriggeredKey: undefined } : a
              ),
            }));
            setActiveAlarm(null);
            setToast({
              title: 'Alarm snoozed',
              body: `Rings again at ${nextHHMM}. Regular schedule preserved.`,
            });
          }}
          onDismiss={() => {
            mutate((prev) => ({
              ...prev,
              alarms: prev.alarms.map((a) =>
                a.id === activeAlarm.id ? { ...a, snoozeUntilMs: undefined } : a
              ),
            }));
            setActiveAlarm(null);
          }}
        />
      )}

      {/* Active Wake-Up Mission Overlay (Independent Module 1) */}
      {activeWakeUp && (
        <Suspense fallback={null}>
        <WakeUpMissionOverlay
          alarm={activeWakeUp.alarm}
          missionType={activeWakeUp.mission}
          settings={state.wakeUpSettings || createDefaultWakeUpSettings()}
          triggeredAtIso={activeWakeUp.triggeredAtIso}
          onComplete={(record: WakeUpHistoryRecord) => {
            mutate((prev) => ({
              ...prev,
              wakeUpHistory: [record, ...(prev.wakeUpHistory || [])].slice(0, 200),
              wakeUpAlarms: (prev.wakeUpAlarms || []).map((a) =>
                a.id === record.alarmId
                  ? {
                      ...a,
                      lastMissionType: record.missionType ?? a.lastMissionType,
                      snoozeUntilMs: undefined,
                      snoozeCount: 0,
                      state: a.enabled ? 'scheduled' : 'mission_completed',
                      updatedAt: new Date().toISOString(),
                    }
                  : a
              ),
            }));
          }}
          onSnooze={(alarmId: string, nextSnoozeCount: number) => {
            const target = (state.wakeUpAlarms || []).find((a) => a.id === alarmId);
            const mins = target?.snoozeMinutes ?? 5;
            const snoozeUntilMs = Date.now() + mins * 60000;
            const snoozeAt = new Date(snoozeUntilMs);
            const nextHHMM = `${String(snoozeAt.getHours()).padStart(2, '0')}:${String(snoozeAt.getMinutes()).padStart(2, '0')}`;
            mutate((prev) => ({
              ...prev,
              wakeUpAlarms: (prev.wakeUpAlarms || []).map((a) =>
                a.id === alarmId
                  ? {
                      ...a,
                      enabled: true,
                      snoozeUntilMs,
                      snoozeCount: nextSnoozeCount,
                      nextTriggerAtMs: snoozeUntilMs,
                      lastTriggeredKey: undefined,
                      state: 'scheduled',
                      updatedAt: new Date().toISOString(),
                    }
                  : a
              ),
            }));
            setActiveWakeUp(null);
            setToast({
              title: 'Wake-Up Alarm Snoozed',
              body: `Alarm snoozed until ${nextHHMM} (${mins} min). Regular schedule preserved.`,
            });
          }}
          onEmergencyDismiss={(record: WakeUpHistoryRecord) => {
            mutate((prev) => ({
              ...prev,
              wakeUpHistory: [record, ...(prev.wakeUpHistory || [])].slice(0, 200),
              wakeUpAlarms: (prev.wakeUpAlarms || []).map((a) =>
                a.id === record.alarmId
                  ? {
                      ...a,
                      snoozeUntilMs: undefined,
                      snoozeCount: 0,
                      state: a.enabled ? 'scheduled' : 'emergency_dismissal',
                      updatedAt: new Date().toISOString(),
                    }
                  : a
              ),
            }));
            setActiveWakeUp(null);
          }}
          onLogToGym={(rec: WakeUpHistoryRecord) => {
            if (!rec.missionType || !rec.achievedValue) return;
            const todayKey = todayISO();
            const nowIso = new Date().toISOString();
            mutate((prev) => {
              const nextHistory = (prev.wakeUpHistory || []).map((h) =>
                h.id === rec.id ? { ...h, loggedToGym: true } : h
              );
              if (rec.missionType === 'pushup') {
                const cali: CalisthenicsLog = {
                  id: makeId('cali'),
                  exercise: 'pushup',
                  variation: 'Standard Push-Up (Wake-Up Mission)',
                  loadType: 'bodyweight',
                  loadKg: 0,
                  sets: [rec.achievedValue || 0],
                  date: todayKey,
                  createdAt: nowIso,
                };
                return {
                  ...prev,
                  wakeUpHistory: nextHistory,
                  calisthenicsLogs: [...prev.calisthenicsLogs, cali],
                };
              }
              const session: GymSession = {
                id: makeId('gym'),
                routineName: `Wake-Up Mission (${rec.missionType === 'squat' ? 'Squats' : 'Plank'})`,
                durationSec: rec.durationSec,
                totalVolumeKg: 0,
                exercises: [
                  {
                    id: makeId('wex'),
                    name: rec.missionType === 'squat' ? 'Bodyweight Squat' : 'Plank',
                    muscleGroup: rec.missionType === 'squat' ? 'Legs' : 'Core',
                    equipment: 'Bodyweight',
                    restSeconds: 60,
                    sets: [
                      {
                        id: makeId('wset'),
                        type: 'working',
                        weightKg: 0,
                        reps: rec.missionType === 'squat' ? rec.achievedValue || 0 : 1,
                        durationSec: rec.missionType === 'plank' ? rec.achievedValue : undefined,
                        completed: true,
                      },
                    ],
                  },
                ],
                notes: 'Opted in from Wake-Up Mission completion',
                createdAt: nowIso,
              };
              return {
                ...prev,
                wakeUpHistory: nextHistory,
                gymSessions: [...prev.gymSessions, session],
              };
            });
          }}
          onDone={() => setActiveWakeUp(null)}
        />
        </Suspense>
      )}

      {/* Exercise Guidelines Modal (opened from Posture Scan exercise links) */}
      {guidelinesExercise && (
        <Suspense fallback={null}>
        <ExerciseGuidelinesModal
          exercise={guidelinesExercise}
          globalStyle={state.settings.exerciseIllustrationStyle || 'hybrid'}
          onChangeGlobalStyle={(style) =>
            mutate((prev) => ({
              ...prev,
              settings: { ...prev.settings, exerciseIllustrationStyle: style },
            }))
          }
          onClose={() => setGuidelinesExercise(null)}
        />
        </Suspense>
      )}

      {/* Shared Google Account Centre */}
      {accountOpen && (
        <Suspense fallback={null}>
        <AccountCentreModal
          user={user}
          state={state}
          syncStatus={syncStatus}
          syncError={syncError}
          storageEngine={storageEngine}
          pendingConflict={pendingConflict}
          onClearConflict={() => setPendingConflict(null)}
          onClose={() => setAccountOpen(false)}
          onReplaceState={(next, label) => {
            dirtySinceSyncRef.current = false;
            setState(next);
          }}
          onSyncedTimestamp={(iso, ownerUid) => {
            dirtySinceSyncRef.current = false;
            setState((prev) => ({ ...prev, ownerUid, lastSyncedAt: iso }));
          }}
          onSetSyncStatus={(status, errMsg) => {
            setSyncStatus(status);
            setSyncError(errMsg || '');
          }}
        />
        </Suspense>
      )}

      {/* Universal Notification Centre */}
      {notificationCentreOpen && (
        <Suspense fallback={null}>
        <NotificationCentreModal
          records={state.notificationHistory || []}
          tasks={state.tasks}
          dismissStats={state.notificationDismissStats || {}}
          onClose={() => setNotificationCentreOpen(false)}
          onMarkRead={(id) =>
            setState((prev) => ({
              ...prev,
              notificationHistory: (prev.notificationHistory || []).map((n) =>
                n.id === id ? { ...n, read: true } : n
              ),
            }))
          }
          onMarkAllRead={() =>
            setState((prev) => ({
              ...prev,
              notificationHistory: (prev.notificationHistory || []).map((n) => ({
                ...n,
                read: true,
              })),
            }))
          }
          onDismiss={(record) =>
            mutate((prev) => ({
              ...prev,
              notificationHistory: (prev.notificationHistory || []).map((n) =>
                n.id === record.id ? { ...n, read: true, dismissed: true } : n
              ),
              notificationDismissStats: recordCategoryDismissal(
                prev.notificationDismissStats,
                record.category
              ),
            }))
          }
          onAction={handleNotificationAction}
          onClearHistory={() =>
            mutate((prev) => ({
              ...prev,
              notificationHistory: [],
            }))
          }
          onMuteCategory={(category: NotificationCategoryId) =>
            mutate((prev) => {
              const eff = getEffectiveNotificationSettings(prev.settings);
              return {
                ...prev,
                notificationDismissStats: clearCategoryDismissalStat(
                  prev.notificationDismissStats,
                  category
                ),
                settings: {
                  ...prev.settings,
                  notificationSystem: {
                    ...eff,
                    mode: 'custom',
                    categories: {
                      ...eff.categories,
                      [category]: { ...eff.categories[category], enabled: false },
                    },
                  },
                },
              };
            })
          }
          onKeepCategory={(category: NotificationCategoryId) =>
            mutate((prev) => ({
              ...prev,
              notificationDismissStats: clearCategoryDismissalStat(
                prev.notificationDismissStats,
                category
              ),
            }))
          }
        />
        </Suspense>
      )}

      {/* Discreet Hidden Secret Chamber Entrance */}
      {secretGateOpen && (
        <Suspense fallback={null}>
        <SecretChamber
          user={user}
          cloudConsent={state.settings.vaultBackupConsent}
          onToggleCloudConsent={(val) =>
            mutate((prev) => ({ ...prev, settings: { ...prev.settings, vaultBackupConsent: val } }))
          }
          onClose={() => setSecretGateOpen(false)}
        />
        </Suspense>
      )}
      {/* Independent Free-Form Progress Logger */}
      {progressLogOpen && (
        <Suspense fallback={null}>
        <ProgressLogModal
          state={state}
          isOnline={isOnline}
          onSaveEntry={(entry: ProgressLogEntry, newCustomCategory?: string) => {
            mutate((prev) => {
              const existing = prev.progressLogs || [];
              const exists = existing.some((p) => p.id === entry.id);
              const nextCats = newCustomCategory
                ? Array.from(new Set([...(prev.customProgressCategories || []), newCustomCategory]))
                : prev.customProgressCategories || [];
              return {
                ...prev,
                progressLogs: exists
                  ? existing.map((p) => (p.id === entry.id ? entry : p))
                  : [entry, ...existing],
                customProgressCategories: nextCats,
              };
            });
          }}
          onDeleteEntry={(id: string) => {
            mutate((prev) => ({
              ...prev,
              progressLogs: (prev.progressLogs || []).filter((p) => p.id !== id),
            }));
          }}
          onOpenCardStudio={(seedFromProgress) => {
            setProgressLogOpen(false);
            setCardSeed(seedFromProgress);
            setCardStudioReturnTarget('progress_log');
            setCardStudioOpen(true);
          }}
          onClose={() => setProgressLogOpen(false)}
        />
        </Suspense>
      )}
    </div>
  );
}
