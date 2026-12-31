import React, { useCallback, useEffect, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import {
  AlarmClock,
  BatteryCharging,
  Bell,
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Fingerprint,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  getPermissionDisplay,
  getPermissionsSnapshot,
  isNativePermissionsAvailable,
  openSystemPermissionSettings,
  requestCameraPermission,
  requestLocationPermission,
  requestNotificationPermission,
  type PermissionSettingsTarget,
  type PermissionSnapshot,
  type PermissionValue,
} from '../lib/permissions';
import { isNativeApp } from '../lib/api';
import { PermissionDialog } from './PermissionDialog';

interface PermissionsSettingsSectionProps {
  onStatusChange?: (snapshot: PermissionSnapshot) => void;
}

interface PendingPrompt {
  key: 'location' | 'notifications' | 'camera';
  title: string;
  description: string;
  accessLevel: string;
  deniedNote: string;
  isSettingsFallback: boolean;
  settingsTarget: PermissionSettingsTarget;
}

function statusClass(tone: 'emerald' | 'amber' | 'muted'): string {
  if (tone === 'emerald') return 'text-emerald-400';
  if (tone === 'amber') return 'text-amber-400';
  return 'text-[var(--muted)]';
}

export const PermissionsSettingsSection: React.FC<PermissionsSettingsSectionProps> = ({
  onStatusChange,
}) => {
  const [snap, setSnap] = useState<PermissionSnapshot | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
  const [prompt, setPrompt] = useState<PendingPrompt | null>(null);
  const native = isNativeApp();
  const hasNativePlugin = isNativePermissionsAvailable();

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const next = await getPermissionsSnapshot();
      setSnap(next);
      onStatusChange?.(next);
    } finally {
      setRefreshing(false);
    }
  }, [onStatusChange]);

  useEffect(() => {
    void refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);

    let capHandle: { remove: () => Promise<void> } | null = null;
    if (native) {
      void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) void refresh();
      })
        .then((h) => {
          capHandle = h;
        })
        .catch(() => {});
    }
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      if (capHandle) void capHandle.remove();
    };
  }, [native, refresh]);

  const handleConfirmPrompt = async () => {
    if (!prompt) return;
    const key = prompt.key;
    setPrompt(null);
    const next =
      key === 'location'
        ? await requestLocationPermission()
        : key === 'camera'
          ? await requestCameraPermission()
          : await requestNotificationPermission();
    setSnap(next);
    onStatusChange?.(next);
  };

  const handleOpenSettings = async (target: PermissionSettingsTarget) => {
    setPrompt(null);
    await openSystemPermissionSettings(target);
  };

  const openLocationPrompt = () => {
    const cur = snap?.location;
    setPrompt({
      key: 'location',
      title: 'Enable Running GPS',
      description:
        'LEVEL UP uses your device location to record outdoor running routes, calculate distance, and track live pace.',
      accessLevel:
        'While using the app only (foreground location). LEVEL UP does not request background location.',
      deniedNote:
        cur === 'permanently_denied'
          ? 'Location access is currently turned off in system settings. You can enable it manually anytime—all other LEVEL UP features keep working normally.'
          : 'If you decline, you can still use Gym, Study, Planning, and manual progress logging.',
      isSettingsFallback: cur === 'permanently_denied',
      settingsTarget: 'app',
    });
  };

  const openNotificationsPrompt = () => {
    const cur = snap?.notifications;
    setPrompt({
      key: 'notifications',
      title: 'Enable Notifications',
      description:
        'Allow notifications to receive scheduled reminders, streak check-ins, achievements, and update alerts.',
      accessLevel:
        'Standard Android notification permission. Quiet hours, Do Not Disturb, and category switches are always respected.',
      deniedNote:
        cur === 'permanently_denied'
          ? 'Notifications are currently blocked in system settings. Turn them on there to receive alerts outside the app.'
          : 'If you decline, reminders still appear inside the in-app Notification Centre.',
      isSettingsFallback: cur === 'permanently_denied',
      settingsTarget: 'notifications',
    });
  };

  const openCameraPrompt = () => {
    const cur = snap?.camera;
    setPrompt({
      key: 'camera',
      title: 'Enable Camera Access',
      description:
        'Used strictly on demand for Wake-Up Mission exercise verification and Body Posture / Outfit Scans. Camera streams stay off otherwise.',
      accessLevel:
        'On-device only during active scans or Wake-Up Missions. Photos are never saved or uploaded without explicit permission.',
      deniedNote:
        cur === 'permanently_denied'
          ? 'Camera access is blocked in device settings. You can enable it there anytime; non-camera backup missions still work without camera access.'
          : 'If you decline, Wake-Up alarms still support non-camera backup missions and gallery photos remain optional.',
      isSettingsFallback: cur === 'permanently_denied',
      settingsTarget: 'camera',
    });
  };

  const renderBadge = (status: PermissionValue) => {
    const info = getPermissionDisplay(status);
    return (
      <span className={`text-[11px] font-semibold ${statusClass(info.tone)}`}>{info.label}</span>
    );
  };

  const locationStatus = snap?.location ?? 'not_granted';
  const notifStatus = snap?.notifications ?? 'not_granted';
  const cameraStatus = snap?.camera ?? 'not_granted';
  const exactAlarmStatus = snap?.exactAlarm ?? 'not_required';
  const batteryStatus = snap?.batteryOptimization ?? 'not_required';
  const installStatus = snap?.installPackages ?? 'not_required';
  const usageStatus = snap?.usageAccess ?? (native ? 'not_granted' : 'unsupported');
  const bioStatus = snap?.biometrics ?? 'not_required';

  return (
    <section
      id="settings-permissions-privacy"
      className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <h3 className="font-display text-base font-semibold text-[var(--fg)]">
              Permissions &amp; Privacy
            </h3>
          </div>
          <p className="text-xs text-[var(--muted)] leading-relaxed">
            LEVEL UP asks for access only when you use a feature that needs it. Every optional
            permission can be denied without blocking the rest of the app.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={refreshing}
          className="min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] overflow-hidden">
        {/* Location */}
        <div className="p-3.5 bg-[var(--surface-2)]/20 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <MapPin className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <span className="text-xs font-semibold text-[var(--fg)]">Location (Running GPS)</span>
                {renderBadge(locationStatus)}
              </div>
              <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                Optional · Required only to record outdoor running routes, distance, and live pace
                while the screen is active. Without it, GPS run recording is unavailable.
              </p>
              {snap && !snap.locationServicesEnabled && (
                <p className="text-[11px] text-amber-400">
                  Device Location / GPS toggle is currently turned off.
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {locationStatus !== 'granted' && locationStatus !== 'unsupported' && (
              <button
                type="button"
                onClick={openLocationPrompt}
                className="min-h-[34px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-xs font-medium cursor-pointer"
              >
                {locationStatus === 'permanently_denied' ? 'Open Settings' : 'Allow'}
              </button>
            )}
            {native && hasNativePlugin && (
              <button
                type="button"
                onClick={() => void handleOpenSettings('location')}
                aria-label="Open device location settings"
                className="min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)] inline-flex items-center gap-1 cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Manage</span>
              </button>
            )}
          </div>
        </div>

        {/* Notifications */}
        <div className="p-3.5 bg-[var(--surface-2)]/20 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <Bell className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <span className="text-xs font-semibold text-[var(--fg)]">Notifications</span>
                {renderBadge(notifStatus)}
              </div>
              <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                Optional · Delivers task reminders, streak milestones, achievements, insights, and
                update alerts. Without it, updates stay visible inside the Notification Centre.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {notifStatus !== 'granted' && notifStatus !== 'unsupported' && (
              <button
                type="button"
                onClick={openNotificationsPrompt}
                className="min-h-[34px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-xs font-medium cursor-pointer"
              >
                {notifStatus === 'permanently_denied' ? 'Open Settings' : 'Allow'}
              </button>
            )}
            {native && hasNativePlugin && (
              <button
                type="button"
                onClick={() => void handleOpenSettings('notifications')}
                className="min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)] inline-flex items-center gap-1 cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Manage</span>
              </button>
            )}
          </div>
        </div>

        {/* Camera (Wake-Up Missions & Body/Outfit Scans) */}
        <div className="p-3.5 bg-[var(--surface-2)]/20 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <Camera className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <span className="text-xs font-semibold text-[var(--fg)]">Camera (Missions &amp; Scans)</span>
                {renderBadge(cameraStatus)}
              </div>
              <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                Optional · Opened only when you actively run a Wake-Up Mission or Posture/Outfit
                scan. Stops immediately when you close the screen.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {cameraStatus !== 'granted' && cameraStatus !== 'unsupported' && (
              <button
                type="button"
                onClick={openCameraPrompt}
                className="min-h-[34px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-xs font-medium cursor-pointer"
              >
                {cameraStatus === 'permanently_denied' ? 'Open Settings' : 'Allow'}
              </button>
            )}
            {native && hasNativePlugin && (
              <button
                type="button"
                onClick={() => void handleOpenSettings('camera')}
                className="min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)] inline-flex items-center gap-1 cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Manage</span>
              </button>
            )}
          </div>
        </div>

        {/* Exact Alarms (Android Wake-Up Missions) */}
        {native && (
          <div className="p-3.5 bg-[var(--surface-2)]/20 flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <AlarmClock className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <span className="text-xs font-semibold text-[var(--fg)]">Exact Alarms (Alarms &amp; Reminders)</span>
                  {renderBadge(exactAlarmStatus)}
                </div>
                <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                  Recommended · Required on Android 12+ so Wake-Up Mission alarms ring precisely on
                  time even while your phone is locked or in Doze.
                </p>
              </div>
            </div>
            {hasNativePlugin && (
              <button
                type="button"
                onClick={() => void handleOpenSettings('exact_alarm')}
                className="min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)] inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" />
                <span>{exactAlarmStatus === 'granted' ? 'Manage' : 'Configure'}</span>
              </button>
            )}
          </div>
        )}

        {/* Background activity / Battery (Android) */}
        {native && (
          <div className="p-3.5 bg-[var(--surface-2)]/20 flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <BatteryCharging className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <span className="text-xs font-semibold text-[var(--fg)]">
                    Background Activity &amp; Battery
                  </span>
                  {renderBadge(batteryStatus)}
                </div>
                <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                  Optional · Setting battery usage to &ldquo;No restrictions&rdquo; helps prevent
                  Android from pausing large AI model downloads, app updates, or reminders.
                </p>
              </div>
            </div>
            {hasNativePlugin && (
              <button
                type="button"
                onClick={() => void handleOpenSettings('battery')}
                className="min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)] inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Open Settings</span>
              </button>
            )}
          </div>
        )}

        {/* Install unknown apps (Android updater) */}
        {native && (
          <div className="p-3.5 bg-[var(--surface-2)]/20 flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <Download className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <span className="text-xs font-semibold text-[var(--fg)]">
                    Install App Updates
                  </span>
                  {renderBadge(installStatus)}
                </div>
                <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                  Optional · Needed only when installing a verified in-app LEVEL UP update directly
                  on Android. Android always asks for your tap before installing.
                </p>
              </div>
            </div>
            {hasNativePlugin && (
              <button
                type="button"
                onClick={() => void handleOpenSettings('install_packages')}
                className="min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)] inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Manage</span>
              </button>
            )}
          </div>
        )}

        {/* Biometrics (Secret Chamber optional unlock) */}
        <div className="p-3.5 bg-[var(--surface-2)]/20 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <Fingerprint className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <span className="text-xs font-semibold text-[var(--fg)]">
                  Biometric Unlock (Secret Chamber)
                </span>
                {renderBadge(bioStatus)}
              </div>
              <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                Optional · Lets you unlock your encrypted Secret Chamber with your device
                fingerprint or face lock. Your separate PIN always remains the recovery key.
              </p>
            </div>
          </div>
        </div>

        {/* Optional Android Usage Access */}
        <div className="p-3.5 bg-[var(--surface-2)]/20 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <Smartphone className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <span className="text-xs font-semibold text-[var(--fg)]">
                  Usage Access (Screen-Time Insights)
                </span>
                {renderBadge(native ? usageStatus : 'unsupported')}
              </div>
              <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                Optional · Android only. When enabled manually in Android Settings, LEVEL UP reads
                accumulated app foreground time locally for the Wellbeing workspace. It does not
                upload usage history to cloud AI unless you opt in separately.
              </p>
            </div>
          </div>
          {native && hasNativePlugin && (
            <button
              type="button"
              onClick={() => void handleOpenSettings('usage_access')}
              className="min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)] inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <ExternalLink className="w-3 h-3" />
              <span>{usageStatus === 'granted' ? 'Manage' : 'Open Settings'}</span>
            </button>
          )}
        </div>

        {/* Optional Pause Screen Accessibility */}
        <div className="p-3.5 bg-[var(--surface-2)]/20 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <Smartphone className="w-4 h-4 text-[var(--muted)] shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <span className="text-xs font-semibold text-[var(--fg)]">
                  Optional Pause Screen (Accessibility)
                </span>
                {renderBadge(snap?.accessibility ?? 'not_required')}
              </div>
              <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                Strictly opt-in for the Discipline Pause Screen. Only checks which tracked app
                package opened to show a brief breathing countdown—never reads screen content,
                messages, or keystrokes.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Files & Media Note */}
      <p className="text-[11px] text-[var(--muted)] leading-relaxed">
        <strong className="text-[var(--fg)]">Files &amp; Activity Cards:</strong> Exporting JSON
        backups and saving Activity Cards uses your device&apos;s standard download or share sheet—no
        broad photo or storage access permission is requested.
      </p>

      {/* Collapsible Device & Privacy Guidance */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/25 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowTechnicalDetails((v) => !v)}
          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-medium text-[var(--fg)] cursor-pointer"
        >
          <span>Device Permissions &amp; Privacy Notes</span>
          {showTechnicalDetails ? (
            <ChevronUp className="w-4 h-4 text-[var(--muted)]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[var(--muted)]" />
          )}
        </button>
        {showTechnicalDetails && (
          <div className="px-3.5 pb-3.5 pt-1 border-t border-[var(--border)]/60 text-[11px] text-[var(--muted)] space-y-2 leading-relaxed">
            <p>
              <strong className="text-[var(--fg)]">Running &amp; Location:</strong> GPS tracks live
              outdoor routes, distance, and pace. Setting battery usage to Unrestricted helps keep
              long runs recording smoothly while your phone is locked.
            </p>
            <p>
              <strong className="text-[var(--fg)]">Alarms &amp; Delivery:</strong> Scheduled
              wake-up missions and task reminders ring reliably on time. Setting battery usage to
              Unrestricted ensures alarms trigger immediately even when your device is resting in deep sleep.
            </p>
            <p>
              <strong className="text-[var(--fg)]">Screen-Time &amp; Parental Controls:</strong>{' '}
              Optional screen-time reading measures accumulated app usage time on your device.
              LEVEL UP does not block other apps, inspect screen content, or replace family supervision
              tools like Google Family Link.
            </p>
            <p>
              <strong className="text-[var(--fg)]">Secret Chamber Security:</strong> Encrypted
              locally on your device under your private PIN (with optional hardware-backed
              fingerprint unlock). Screenshots and recent-app previews are automatically blocked on
              Android while Secret Chamber or Urge Control are open; normal screens allow screenshots.
            </p>
            <p>
              <strong className="text-[var(--fg)]">Privacy Guarantee:</strong> Secret Chamber and
              Urge Control records remain strictly confidential and are never shared with cloud sync,
              notifications, or AI assistants.
            </p>
            {native && hasNativePlugin && (
              <button
                type="button"
                onClick={() => void handleOpenSettings('app')}
                className="mt-1 min-h-[32px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Open Android App Settings</span>
              </button>
            )}
          </div>
        )}
      </div>

      <PermissionDialog
        open={Boolean(prompt)}
        title={prompt?.title || ''}
        description={prompt?.description || ''}
        accessLevel={prompt?.accessLevel}
        deniedNote={prompt?.deniedNote}
        isSettingsFallback={prompt?.isSettingsFallback}
        onConfirm={() => void handleConfirmPrompt()}
        onCancel={() => setPrompt(null)}
        onOpenSettings={
          prompt ? () => void handleOpenSettings(prompt.settingsTarget) : undefined
        }
      />
    </section>
  );
};
