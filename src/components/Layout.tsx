import React, { useState } from 'react';
import {
  CalendarCheck2,
  CalendarDays,
  Cloud,
  CloudOff,
  Flame,
  HardDrive,
  RefreshCw,
  SlidersHorizontal,
  Target,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { AppTab, SyncStatus } from '../types';
import { useApp } from '../context/AppContext';
import { getRankForMmr } from '../utils/mmr';
import { getISOWeekId, isSunday } from '../utils/date';
import { RankBadge } from './RankBadge';

interface LayoutProps {
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'daily', label: 'Daily Mission', shortLabel: 'Daily', icon: Target },
  { id: 'weekly', label: 'Weekly Matrix', shortLabel: 'Weekly', icon: CalendarDays },
  { id: 'checkin', label: 'Weekly Check-In', shortLabel: 'Check-In', icon: CalendarCheck2 },
  { id: 'mmr', label: 'MMR & Sync', shortLabel: 'MMR', icon: Trophy },
  { id: 'manage', label: 'Manage Habits', shortLabel: 'Manage', icon: SlidersHorizontal },
];

const SYNC_META: Record<
  SyncStatus,
  { label: string; dotClass: string; textClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  local: {
    label: 'Local Mode',
    dotClass: 'bg-slate-400',
    textClass: 'text-slate-300 border-slate-700/80 bg-slate-800/60',
    icon: HardDrive,
  },
  syncing: {
    label: 'Syncing...',
    dotClass: 'bg-amber-400 animate-pulse',
    textClass: 'text-amber-300 border-amber-500/40 bg-amber-950/40',
    icon: RefreshCw,
  },
  synced: {
    label: 'Cloud Synced',
    dotClass: 'bg-emerald-400',
    textClass: 'text-emerald-300 border-emerald-500/40 bg-emerald-950/40',
    icon: Cloud,
  },
  offline: {
    label: 'Offline Cached',
    dotClass: 'bg-sky-400',
    textClass: 'text-sky-300 border-sky-500/40 bg-sky-950/40',
    icon: CloudOff,
  },
  error: {
    label: 'Sync Warning',
    dotClass: 'bg-rose-400',
    textClass: 'text-rose-300 border-rose-500/40 bg-rose-950/40',
    icon: CloudOff,
  },
};

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  const {
    profile,
    syncStatus,
    activeTab,
    setActiveTab,
    closeHabitDrilldown,
    todayStr,
    weeklyCheckIns,
    toast,
    authUser,
  } = useApp();

  const [dismissedSundayBanner, setDismissedSundayBanner] = useState(false);

  const rankInfo = getRankForMmr(profile.currentMmr);
  const syncInfo = SYNC_META[syncStatus];
  const SyncIcon = syncInfo.icon;

  const currentWeekId = getISOWeekId(todayStr);
  const showSundayReminder =
    isSunday(todayStr) &&
    !weeklyCheckIns[currentWeekId] &&
    !dismissedSundayBanner &&
    activeTab !== 'checkin';

  const handleNavClick = (tab: AppTab) => {
    closeHabitDrilldown();
    setActiveTab(tab);
  };

  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 flex flex-col md:flex-row">
      {/* Desktop / Tablet Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-[#0E121A] border-r border-white/[0.07] z-30">
        <div className="px-5 pt-6 pb-5 border-b border-white/[0.06]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500/20 to-amber-700/10 border border-amber-500/40 flex items-center justify-center shadow-[0_0_20px_rgba(245,158,11,0.18)]">
              <span className="text-lg font-black text-amber-400">7</span>
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white leading-tight">
                7 Golden Habits
              </h1>
              <p className="text-[11px] uppercase tracking-widest text-amber-400/80 font-semibold">
                Mission Control
              </p>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-amber-500/12 text-amber-300 border border-amber-500/30 shadow-[0_0_16px_rgba(245,158,11,0.08)]'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-amber-400' : 'text-slate-500'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Cloud / Local Sync Status */}
        <div className="p-4 border-t border-white/[0.06]">
          <button
            onClick={() => handleNavClick('mmr')}
            className="w-full text-left p-3 rounded-xl bg-[#151A23] border border-white/[0.06] hover:border-white/[0.14] transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-slate-400">Sync Status</span>
              <span className={`w-2 h-2 rounded-full ${syncInfo.dotClass}`} />
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <SyncIcon className="w-3.5 h-3.5 text-slate-400" />
              <span className="truncate">{syncInfo.label}</span>
            </div>
            {authUser?.email && (
              <p className="mt-1 text-[11px] text-slate-500 truncate">{authUser.email}</p>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 w-full md:pl-64 flex flex-col min-h-screen pb-20 md:pb-8 overflow-x-clip">
        {/* Sticky Tactical Header */}
        <header className="sticky top-0 z-20 backdrop-blur-xl bg-[#0B0E14]/88 border-b border-white/[0.07]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            {/* Brand on Mobile + MMR Rank Cluster */}
            <div className="flex items-center gap-3 min-w-0">
              <RankBadge rankId={rankInfo.current.id} size={42} className="shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xl sm:text-2xl font-extrabold tracking-tight text-white tabular-nums">
                    {profile.currentMmr.toLocaleString()}
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    MMR
                  </span>
                  <span
                    className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${rankInfo.current.badgeClass}`}
                  >
                    {rankInfo.current.name}
                  </span>
                </div>

                {/* Progress bar to next rank */}
                <div className="flex items-center gap-2 mt-1">
                  <div className="w-28 sm:w-40 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${rankInfo.progressPct}%`,
                        backgroundColor: rankInfo.current.accentColor,
                      }}
                    />
                  </div>
                  <span className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                    {rankInfo.next
                      ? `${rankInfo.mmrToNext} to ${rankInfo.next.name}`
                      : 'Immortal Sovereign'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Status Cluster: Streak + Sync Pill */}
            <div className="flex items-center gap-2">
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold tabular-nums ${
                  profile.currentStreak >= 5
                    ? 'bg-amber-500/15 border-amber-400/50 text-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.2)]'
                    : 'bg-[#151A23] border-white/[0.08] text-slate-200'
                }`}
                title="Consecutive days at >=80% completion (5+ triggers 1.25x Double Down MMR)"
              >
                {profile.currentStreak >= 5 ? (
                  <Zap className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                ) : (
                  <Flame
                    className={`w-3.5 h-3.5 ${
                      profile.currentStreak > 0 ? 'text-amber-400' : 'text-slate-500'
                    }`}
                  />
                )}
                <span>{profile.currentStreak}d</span>
                {profile.currentStreak >= 5 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-200">
                    1.25x
                  </span>
                )}
              </div>

              <button
                onClick={() => handleNavClick('mmr')}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${syncInfo.textClass}`}
                title="View MMR Dashboard & Sync Settings"
              >
                <span className={`w-2 h-2 rounded-full ${syncInfo.dotClass}`} />
                <span className="hidden sm:inline">{syncInfo.label}</span>
                <SyncIcon className="w-3.5 h-3.5 sm:hidden" />
              </button>
            </div>
          </div>

          {/* Non-intrusive Sunday Weekly Check-In Reminder */}
          {showSundayReminder && (
            <div className="bg-amber-500/10 border-t border-amber-500/25">
              <div className="max-w-5xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-amber-200">
                  <CalendarCheck2 className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    Sunday Review ready for <strong className="font-semibold">{currentWeekId}</strong> — takes under 3 mins for{' '}
                    <strong className="text-emerald-300">+10 MMR</strong> bonus.
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleNavClick('checkin')}
                    className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400 transition-colors cursor-pointer"
                  >
                    Start Check-In
                  </button>
                  <button
                    onClick={() => setDismissedSundayBanner(true)}
                    className="p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
                    aria-label="Dismiss reminder"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </header>

        {/* Page Container */}
        <main className="flex-1 min-w-0 max-w-5xl w-full mx-auto px-4 sm:px-6 py-5">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#0E121A]/95 backdrop-blur-xl border-t border-white/[0.08] pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-amber-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'text-amber-400' : 'text-slate-500'}`} />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Global Toast */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto md:max-w-sm z-50 pointer-events-none flex justify-end">
          <div
            className={`pointer-events-auto px-4 py-3 rounded-xl border shadow-2xl text-xs sm:text-sm font-medium backdrop-blur-md ${
              toast.tone === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-200'
                : toast.tone === 'warning'
                ? 'bg-amber-950/90 border-amber-500/40 text-amber-200'
                : toast.tone === 'error'
                ? 'bg-rose-950/90 border-rose-500/40 text-rose-200'
                : 'bg-[#151A23]/95 border-white/15 text-slate-200'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
};
