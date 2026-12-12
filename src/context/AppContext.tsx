import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AppTab,
  DailyLog,
  DayScoreBreakdown,
  Habit,
  HabitLogEntry,
  HabitType,
  SyncStatus,
  UserProfile,
  WeeklyCheckIn,
} from '../types';
import { createEmptyEntry, createInitialProfile, createSeedHabits } from '../data/seed';
import { buildDemoDataset } from '../data/demoHistory';
import { getTodayStr } from '../utils/date';
import {
  computeWeeklyAutoSummary,
  evaluateHabitEntry,
  getRestDayUsedInWeek,
  migrateLogsForHabitUpdate,
  recalculateMmrHistory,
} from '../utils/mmr';
import {
  AppBackupPayload,
  applyBackupImport,
  importDailyLogsCsv,
} from '../utils/portability';
import {
  FirebaseWebConfig,
  getActiveFirebaseConfig,
  isFirebaseReady,
  resolveRedirectSignIn,
  saveRuntimeFirebaseConfig,
  signInWithGoogle,
  signOutFirebase,
  subscribeAuthState,
} from '../lib/firebase';
import {
  deleteHabitFromCloud,
  ensureCloudSeededOrMigrated,
  loadLocalStore,
  overwriteCloudStore,
  saveLocalStore,
  subscribeCloudStore,
  syncHabitToCloud,
  syncHabitsOrderToCloud,
  syncHabitUpdateToCloud,
  syncLogMetadataAndProfileToCloud,
  syncSingleHabitEntryToCloud,
  syncTomorrowNotesToCloud,
  syncWeeklyCheckInToCloud,
} from '../services/storage';

export interface NewHabitInput {
  title: string;
  type: HabitType;
  target: number | null;
  floor: number | null;
  unit: string;
  subHabits: string[];
  dynamicBonus: boolean;
  placeholder?: string;
}

interface ToastState {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

interface AppContextValue {
  habits: Habit[];
  activeHabits: Habit[];
  archivedHabits: Habit[];
  logs: Record<string, DailyLog>;
  weeklyCheckIns: Record<string, WeeklyCheckIn>;
  profile: UserProfile;
  breakdowns: Record<string, DayScoreBreakdown>;
  todayStr: string;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  drilldownHabitId: string | null;
  openHabitDrilldown: (habitId: string) => void;
  closeHabitDrilldown: () => void;
  syncStatus: SyncStatus;
  authUser: User | null;
  firebaseConfigured: boolean;
  firebaseConfigSource: 'env' | 'runtime' | 'none';
  toast: ToastState | null;
  showToast: (message: string, tone?: ToastState['tone']) => void;
  // Daily log actions
  updateHabitEntry: (
    dateStr: string,
    habitId: string,
    updater: (prev: HabitLogEntry, habit: Habit) => HabitLogEntry
  ) => void;
  toggleRestDay: (dateStr: string) => void;
  toggleHabitRest: (dateStr: string, habitId: string) => void;
  saveTomorrowMissions: (tomorrowDate: string, notesByHabitId: Record<string, string>) => void;
  // Weekly check-in actions
  saveWeeklyCheckIn: (checkIn: WeeklyCheckIn, updateTemplates?: boolean) => void;
  // Habit CRUD actions
  addHabit: (input: NewHabitInput) => Habit;
  updateHabit: (habit: Habit, options?: { subHabitRenames?: Record<string, string> }) => void;
  reorderHabits: (orderedActiveIds: string[]) => void;
  archiveHabit: (habitId: string) => void;
  restoreHabit: (habitId: string) => void;
  deleteHabit: (habitId: string) => void;
  // Settings / Portability / Cloud actions
  setWaistUnit: (unit: 'cm' | 'in') => void;
  importJsonBackup: (mode: 'merge' | 'overwrite', payload: AppBackupPayload) => void;
  importCsvLogs: (csvText: string) => {
    ok: boolean;
    error?: string;
    importedDays?: number;
    createdHabits?: string[];
  };
  loadDemoHistory: () => void;
  resetAllData: () => void;
  signInGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  saveRuntimeFirebase: (config: FirebaseWebConfig | null) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialLocal = useMemo(() => {
    const loaded = loadLocalStore();
    const today = getTodayStr();
    const recalc = recalculateMmrHistory({
      habits: loaded.habits,
      logs: loaded.logs,
      weeklyCheckIns: loaded.weeklyCheckIns,
      existingProfile: loaded.profile,
      todayStr: today,
    });
    return {
      habits: loaded.habits,
      logs: recalc.logs,
      weeklyCheckIns: loaded.weeklyCheckIns,
      profile: recalc.profile,
      breakdowns: recalc.breakdowns,
      today,
    };
  }, []);

  const [habits, setHabits] = useState<Habit[]>(initialLocal.habits);
  const [logs, setLogs] = useState<Record<string, DailyLog>>(initialLocal.logs);
  const [weeklyCheckIns, setWeeklyCheckIns] = useState<Record<string, WeeklyCheckIn>>(
    initialLocal.weeklyCheckIns
  );
  const [profile, setProfile] = useState<UserProfile>(initialLocal.profile);
  const [breakdowns, setBreakdowns] = useState<Record<string, DayScoreBreakdown>>(
    initialLocal.breakdowns
  );
  const [todayStr, setTodayStr] = useState<string>(initialLocal.today);
  const [selectedDate, setSelectedDate] = useState<string>(initialLocal.today);
  const [activeTab, setActiveTab] = useState<AppTab>('daily');
  const [drilldownHabitId, setDrilldownHabitId] = useState<string | null>(null);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [cloudMeta, setCloudMeta] = useState<{
    fromCache: boolean;
    hasPendingWrites: boolean;
    hasError: boolean;
  }>({ fromCache: false, hasPendingWrites: false, hasError: false });

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (message: string, tone: ToastState['tone'] = 'info') => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setToast({ id: Date.now(), message, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 3600);
    },
    []
  );

  // Keep refs to latest state for async cloud callbacks
  const stateRef = useRef({ habits, logs, weeklyCheckIns, profile, todayStr });
  stateRef.current = { habits, logs, weeklyCheckIns, profile, todayStr };

  // Keep local storage synchronized as offline-first cache
  useEffect(() => {
    saveLocalStore({ habits, logs, weeklyCheckIns, profile });
  }, [habits, logs, weeklyCheckIns, profile]);

  // Monitor browser online/offline state
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Refresh todayStr cleanly if app stays open across midnight
  useEffect(() => {
    const interval = window.setInterval(() => {
      const currentToday = getTodayStr();
      if (currentToday !== stateRef.current.todayStr) {
        setTodayStr(currentToday);
        const recalc = recalculateMmrHistory({
          habits: stateRef.current.habits,
          logs: stateRef.current.logs,
          weeklyCheckIns: stateRef.current.weeklyCheckIns,
          existingProfile: stateRef.current.profile,
          todayStr: currentToday,
        });
        setLogs(recalc.logs);
        setProfile(recalc.profile);
        setBreakdowns(recalc.breakdowns);
      }
    }, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  // Firebase Auth & Real-time Firestore subscriptions
  useEffect(() => {
    if (!isFirebaseReady()) return;
    let unsubCloud: (() => void) | null = null;

    resolveRedirectSignIn().catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Google redirect sign-in failed.';
      showToast(msg, 'error');
    });

    const unsubAuth = subscribeAuthState(async (user) => {
      setAuthUser(user);
      if (unsubCloud) {
        unsubCloud();
        unsubCloud = null;
      }

      if (!user) {
        setCloudMeta({ fromCache: false, hasPendingWrites: false, hasError: false });
        return;
      }

      try {
        const migrated = await ensureCloudSeededOrMigrated(user, {
          habits: stateRef.current.habits,
          logs: stateRef.current.logs,
          weeklyCheckIns: stateRef.current.weeklyCheckIns,
          profile: stateRef.current.profile,
        });
        if (migrated) {
          showToast('Local habits & logs synced to your Firebase account!', 'success');
        }
      } catch {
        // Offline or rule issue — Firestore persistence handles pending writes cleanly
      }

      let sawAnyCloudHabits = false;

      const applyCloudRecalc = (meta: { fromCache: boolean; hasPendingWrites: boolean }) => {
        const recalc = recalculateMmrHistory({
          habits: stateRef.current.habits,
          logs: stateRef.current.logs,
          weeklyCheckIns: stateRef.current.weeklyCheckIns,
          existingProfile: stateRef.current.profile,
          todayStr: stateRef.current.todayStr,
        });
        stateRef.current.logs = recalc.logs;
        stateRef.current.profile = recalc.profile;
        setLogs(recalc.logs);
        setProfile(recalc.profile);
        setBreakdowns(recalc.breakdowns);
        setCloudMeta({
          fromCache: meta.fromCache,
          hasPendingWrites: meta.hasPendingWrites,
          hasError: false,
        });
      };

      unsubCloud = subscribeCloudStore({
        user,
        onHabits: (nextHabits, meta) => {
          if (nextHabits.length > 0 || sawAnyCloudHabits) {
            if (nextHabits.length > 0) sawAnyCloudHabits = true;
            stateRef.current.habits = nextHabits;
            setHabits(nextHabits);
          }
          applyCloudRecalc(meta);
        },
        onLogs: (nextLogs, meta) => {
          stateRef.current.logs = nextLogs;
          applyCloudRecalc(meta);
        },
        onWeeklyCheckIns: (nextWeekly, meta) => {
          stateRef.current.weeklyCheckIns = nextWeekly;
          setWeeklyCheckIns(nextWeekly);
          applyCloudRecalc(meta);
        },
        onProfile: (nextProfile, meta) => {
          if (nextProfile) {
            stateRef.current.profile = {
              ...stateRef.current.profile,
              weeklyTaskTemplates:
                nextProfile.weeklyTaskTemplates ?? stateRef.current.profile.weeklyTaskTemplates,
              waistUnit: nextProfile.waistUnit ?? stateRef.current.profile.waistUnit,
            };
          }
          applyCloudRecalc(meta);
        },
        onError: () => {
          setCloudMeta((prev) => ({ ...prev, hasError: true }));
        },
      });
    });

    return () => {
      unsubAuth();
      if (unsubCloud) unsubCloud();
    };
  }, [showToast]);

  const syncStatus: SyncStatus = useMemo(() => {
    if (!authUser) return 'local';
    if (!isOnline || cloudMeta.fromCache) return 'offline';
    if (cloudMeta.hasError) return 'error';
    if (cloudMeta.hasPendingWrites) return 'syncing';
    return 'synced';
  }, [authUser, isOnline, cloudMeta]);

  const applyLogsMutation = useCallback(
    (
      nextLogsInput: Record<string, DailyLog>,
      nextHabitsInput: Habit[] = stateRef.current.habits,
      nextWeeklyInput: Record<string, WeeklyCheckIn> = stateRef.current.weeklyCheckIns,
      nextProfileBase: UserProfile = stateRef.current.profile,
      changedDates?: string[],
      skipCloudSync = false
    ) => {
      const recalc = recalculateMmrHistory({
        habits: nextHabitsInput,
        logs: nextLogsInput,
        weeklyCheckIns: nextWeeklyInput,
        existingProfile: nextProfileBase,
        todayStr: stateRef.current.todayStr,
      });

      stateRef.current.habits = nextHabitsInput;
      stateRef.current.logs = recalc.logs;
      stateRef.current.weeklyCheckIns = nextWeeklyInput;
      stateRef.current.profile = recalc.profile;

      setHabits(nextHabitsInput);
      setLogs(recalc.logs);
      setWeeklyCheckIns(nextWeeklyInput);
      setProfile(recalc.profile);
      setBreakdowns(recalc.breakdowns);

      if (authUser && !skipCloudSync) {
        syncLogMetadataAndProfileToCloud({
          user: authUser,
          logs: recalc.logs,
          changedDates,
          profile: recalc.profile,
        }).catch((err) => {
          console.error('Failed to sync log metadata/profile to cloud:', err);
          setCloudMeta((prev) => ({ ...prev, hasError: true }));
        });
      }
      return recalc;
    },
    [authUser]
  );

  const updateHabitEntry = useCallback(
    (
      dateStr: string,
      habitId: string,
      updater: (prev: HabitLogEntry, habit: Habit) => HabitLogEntry
    ) => {
      const habit = stateRef.current.habits.find((h) => h.id === habitId);
      if (!habit) return;

      const existingLog = stateRef.current.logs[dateStr] ?? {
        date: dateStr,
        isRestDay: false,
        mmrDelta: 0,
        mmrAfter: stateRef.current.profile.currentMmr,
        entries: {},
      };

      const prevEntry = existingLog.entries[habitId] ?? createEmptyEntry();
      const rawUpdated = updater(prevEntry, habit);
      const evalRes = evaluateHabitEntry(habit, rawUpdated);

      const finalEntry: HabitLogEntry = {
        ...rawUpdated,
        completed: evalRes.completed,
        floorMet: evalRes.floorMet,
      };

      const nextLogs: Record<string, DailyLog> = {
        ...stateRef.current.logs,
        [dateStr]: {
          ...existingLog,
          entries: {
            ...existingLog.entries,
            [habitId]: finalEntry,
          },
        },
      };

      // When a past date is updated, downstream dates also get updated mmrAfter
      const affectedDates = Object.keys(nextLogs).filter((d) => d >= dateStr);
      const recalc = applyLogsMutation(
        nextLogs,
        stateRef.current.habits,
        stateRef.current.weeklyCheckIns,
        stateRef.current.profile,
        affectedDates.length > 0 ? affectedDates : [dateStr],
        true
      );

      if (authUser) {
        syncSingleHabitEntryToCloud({
          user: authUser,
          dateStr,
          habitId,
          entry: finalEntry,
          logs: recalc.logs,
          affectedDates: affectedDates.length > 0 ? affectedDates : [dateStr],
          profile: recalc.profile,
        }).catch((err) => {
          console.error('Failed to sync habit entry to cloud:', err);
          setCloudMeta((prev) => ({ ...prev, hasError: true }));
        });
      }
    },
    [applyLogsMutation, authUser]
  );

  const toggleRestDay = useCallback(
    (dateStr: string) => {
      const existingLog = stateRef.current.logs[dateStr] ?? {
        date: dateStr,
        isRestDay: false,
        mmrDelta: 0,
        mmrAfter: stateRef.current.profile.currentMmr,
        entries: {},
      };

      const turningOn = !existingLog.isRestDay;
      if (turningOn) {
        const usedOn = getRestDayUsedInWeek(dateStr, stateRef.current.logs);
        if (usedOn && usedOn !== dateStr) {
          showToast(
            `Weekly Rest Day already used on ${usedOn}. Limit is 1 full Rest Day per week (individual habits can still be toggled to Rest).`,
            'warning'
          );
          return;
        }
      }

      const nextLogs: Record<string, DailyLog> = {
        ...stateRef.current.logs,
        [dateStr]: {
          ...existingLog,
          isRestDay: turningOn,
        },
      };

      const affectedDates = Object.keys(nextLogs).filter((d) => d >= dateStr);
      const recalc = applyLogsMutation(
        nextLogs,
        stateRef.current.habits,
        stateRef.current.weeklyCheckIns,
        stateRef.current.profile,
        affectedDates.length > 0 ? affectedDates : [dateStr],
        true
      );
      if (authUser) {
        syncLogMetadataAndProfileToCloud({
          user: authUser,
          logs: recalc.logs,
          changedDates: affectedDates.length > 0 ? affectedDates : [dateStr],
          restDayDate: dateStr,
          profile: recalc.profile,
        }).catch((err) => {
          console.error('Failed to sync rest day to cloud:', err);
          setCloudMeta((prev) => ({ ...prev, hasError: true }));
        });
      }
      showToast(
        turningOn
          ? `Rest Day activated for ${dateStr}. MMR protected.`
          : `Rest Day removed for ${dateStr}.`,
        'info'
      );
    },
    [applyLogsMutation, authUser, showToast]
  );

  const toggleHabitRest = useCallback(
    (dateStr: string, habitId: string) => {
      updateHabitEntry(dateStr, habitId, (prev) => ({
        ...prev,
        skippedRest: !prev.skippedRest,
      }));
    },
    [updateHabitEntry]
  );

  const saveTomorrowMissions = useCallback(
    (tomorrowDate: string, notesByHabitId: Record<string, string>) => {
      const existingLog = stateRef.current.logs[tomorrowDate] ?? {
        date: tomorrowDate,
        isRestDay: false,
        mmrDelta: 0,
        mmrAfter: stateRef.current.profile.currentMmr,
        entries: {},
      };

      const nextEntries = { ...existingLog.entries };
      const changedEntries: Record<string, HabitLogEntry> = {};
      for (const [hid, noteText] of Object.entries(notesByHabitId)) {
        const prev = nextEntries[hid] ?? createEmptyEntry();
        const updatedEntry: HabitLogEntry = {
          ...prev,
          note: noteText,
        };
        nextEntries[hid] = updatedEntry;
        changedEntries[hid] = updatedEntry;
      }

      const nextLogs: Record<string, DailyLog> = {
        ...stateRef.current.logs,
        [tomorrowDate]: {
          ...existingLog,
          entries: nextEntries,
        },
      };

      const recalc = applyLogsMutation(
        nextLogs,
        stateRef.current.habits,
        stateRef.current.weeklyCheckIns,
        stateRef.current.profile,
        [tomorrowDate],
        true
      );
      if (authUser && recalc.logs[tomorrowDate]) {
        syncTomorrowNotesToCloud({
          user: authUser,
          tomorrowDate,
          updatedEntries: changedEntries,
          log: recalc.logs[tomorrowDate],
        }).catch((err) => {
          console.error('Failed to sync tomorrow notes to cloud:', err);
          setCloudMeta((prev) => ({ ...prev, hasError: true }));
        });
      }
      showToast(`Pre-planned missions saved for ${tomorrowDate}!`, 'success');
    },
    [applyLogsMutation, authUser, showToast]
  );

  const saveWeeklyCheckIn = useCallback(
    (checkIn: WeeklyCheckIn, updateTemplates = false) => {
      const autoSummary = computeWeeklyAutoSummary({
        weekId: checkIn.weekId,
        habits: stateRef.current.habits,
        logs: stateRef.current.logs,
        fallbackMmr: stateRef.current.profile.currentMmr,
      });

      const finalized: WeeklyCheckIn = {
        ...checkIn,
        autoSummary,
        createdAt: checkIn.createdAt || new Date().toISOString(),
      };

      const nextWeekly = {
        ...stateRef.current.weeklyCheckIns,
        [checkIn.weekId]: finalized,
      };

      const nextProfileBase: UserProfile = updateTemplates
        ? {
            ...stateRef.current.profile,
            weeklyTaskTemplates: finalized.weeklyTasks.map((t) => t.label).filter(Boolean),
          }
        : stateRef.current.profile;

      const isFirstTimeForWeek = !stateRef.current.weeklyCheckIns[checkIn.weekId];
      const recalc = applyLogsMutation(
        stateRef.current.logs,
        stateRef.current.habits,
        nextWeekly,
        nextProfileBase
      );

      // Refresh autoSummary with newly calculated MMR
      const refreshedSummary = computeWeeklyAutoSummary({
        weekId: checkIn.weekId,
        habits: stateRef.current.habits,
        logs: recalc.logs,
        fallbackMmr: recalc.profile.currentMmr,
      });
      finalized.autoSummary = refreshedSummary;
      nextWeekly[checkIn.weekId] = finalized;
      setWeeklyCheckIns({ ...nextWeekly });

      if (authUser) {
        syncWeeklyCheckInToCloud(authUser, finalized).catch(() => {});
      }

      showToast(
        isFirstTimeForWeek
          ? `Weekly Check-In (${checkIn.weekId}) saved! +10 MMR bonus awarded.`
          : `Weekly Check-In (${checkIn.weekId}) updated.`,
        'success'
      );
    },
    [applyLogsMutation, authUser, showToast]
  );

  const addHabit = useCallback(
    (input: NewHabitInput): Habit => {
      const idBase = input.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 24);
      const uniqueId = `${idBase || 'habit'}_${Date.now().toString(36)}`;
      const maxOrder = stateRef.current.habits.reduce((m, h) => Math.max(m, h.order), -1);

      const trimmedPlaceholder =
        input.type === 'note_tick' ? input.placeholder?.trim() || '' : '';

      const created: Habit = {
        id: uniqueId,
        title: input.title.trim(),
        type: input.type,
        target: input.type === 'numeric' ? input.target : null,
        floor: input.type === 'numeric' ? input.floor : null,
        unit: input.type === 'numeric' ? input.unit.trim() : '',
        subHabits:
          input.type === 'chain'
            ? input.subHabits.map((s) => s.trim()).filter(Boolean)
            : [],
        dynamicBonus: input.type === 'note_tick' ? input.dynamicBonus : false,
        archived: false,
        archivedAt: null,
        order: maxOrder + 1,
        createdAt: `${stateRef.current.todayStr}T00:00:00.000Z`,
        ...(trimmedPlaceholder ? { placeholder: trimmedPlaceholder } : {}),
      };

      const nextHabits = [...stateRef.current.habits, created];
      applyLogsMutation(stateRef.current.logs, nextHabits);
      if (authUser) {
        syncHabitToCloud(authUser, created).catch((err) => {
          console.error('Failed to sync new habit to cloud:', err);
          setCloudMeta((prev) => ({ ...prev, hasError: true }));
          showToast('Saved locally, but cloud sync failed for new habit.', 'warning');
        });
      }
      showToast(`Created habit "${created.title}".`, 'success');
      return created;
    },
    [applyLogsMutation, authUser, showToast]
  );

  const updateHabit = useCallback(
    (updated: Habit, options?: { subHabitRenames?: Record<string, string> }) => {
      const nextHabits = stateRef.current.habits.map((h) => (h.id === updated.id ? updated : h));
      const prevLogs = stateRef.current.logs;
      const migrated = migrateLogsForHabitUpdate({
        updatedHabit: updated,
        logs: prevLogs,
        subHabitRenames: options?.subHabitRenames,
      });

      const recalc = recalculateMmrHistory({
        habits: nextHabits,
        logs: migrated.logs,
        weeklyCheckIns: stateRef.current.weeklyCheckIns,
        existingProfile: stateRef.current.profile,
        todayStr: stateRef.current.todayStr,
      });

      const mmrChangedDates: string[] = [];
      for (const [d, log] of Object.entries(recalc.logs)) {
        const oldLog = prevLogs[d];
        if (!oldLog || oldLog.mmrDelta !== log.mmrDelta || oldLog.mmrAfter !== log.mmrAfter) {
          mmrChangedDates.push(d);
        }
      }

      stateRef.current.habits = nextHabits;
      stateRef.current.logs = recalc.logs;
      stateRef.current.profile = recalc.profile;

      setHabits(nextHabits);
      setLogs(recalc.logs);
      setProfile(recalc.profile);
      setBreakdowns(recalc.breakdowns);

      if (authUser) {
        syncHabitUpdateToCloud({
          user: authUser,
          habit: updated,
          logs: recalc.logs,
          entryChangedDates: migrated.changedDates,
          mmrChangedDates,
          profile: recalc.profile,
        }).catch((err) => {
          console.error('Failed to sync habit update to cloud:', err);
          setCloudMeta((prev) => ({ ...prev, hasError: true }));
          showToast('Updated locally, but cloud sync failed. Check connection.', 'warning');
        });
      }
      showToast(`Updated "${updated.title}".`, 'success');
    },
    [authUser, showToast]
  );

  const reorderHabits = useCallback(
    (orderedActiveIds: string[]) => {
      const orderMap = new Map<string, number>();
      orderedActiveIds.forEach((id, idx) => orderMap.set(id, idx));

      let archivedCounter = orderedActiveIds.length;
      const nextHabits = stateRef.current.habits
        .map((h) => {
          if (orderMap.has(h.id)) {
            return { ...h, order: orderMap.get(h.id)! };
          }
          return { ...h, order: archivedCounter++ };
        })
        .sort((a, b) => a.order - b.order);

      setHabits(nextHabits);
      if (authUser) {
        syncHabitsOrderToCloud(authUser, nextHabits).catch(() => {});
      }
    },
    [authUser]
  );

  const archiveHabit = useCallback(
    (habitId: string) => {
      const target = stateRef.current.habits.find((h) => h.id === habitId);
      if (!target) return;
      const updated: Habit = {
        ...target,
        archived: true,
        archivedAt: stateRef.current.todayStr,
      };
      const nextHabits = stateRef.current.habits.map((h) => (h.id === habitId ? updated : h));
      applyLogsMutation(stateRef.current.logs, nextHabits);
      if (authUser) {
        syncHabitToCloud(authUser, updated).catch(() => {});
      }
      showToast(`Archived "${target.title}". Historical logs preserved.`, 'info');
    },
    [applyLogsMutation, authUser, showToast]
  );

  const restoreHabit = useCallback(
    (habitId: string) => {
      const target = stateRef.current.habits.find((h) => h.id === habitId);
      if (!target) return;
      const updated: Habit = {
        ...target,
        archived: false,
        archivedAt: null,
      };
      const nextHabits = stateRef.current.habits.map((h) => (h.id === habitId ? updated : h));
      applyLogsMutation(stateRef.current.logs, nextHabits);
      if (authUser) {
        syncHabitToCloud(authUser, updated).catch(() => {});
      }
      showToast(`Restored "${target.title}" to active missions.`, 'success');
    },
    [applyLogsMutation, authUser, showToast]
  );

  const deleteHabit = useCallback(
    (habitId: string) => {
      const target = stateRef.current.habits.find((h) => h.id === habitId);
      const nextHabits = stateRef.current.habits.filter((h) => h.id !== habitId);
      const nextLogs: Record<string, DailyLog> = {};
      const datesWithDeletedHabit: string[] = [];
      for (const [d, log] of Object.entries(stateRef.current.logs)) {
        const entries = { ...log.entries };
        if (habitId in entries) {
          delete entries[habitId];
          datesWithDeletedHabit.push(d);
        }
        nextLogs[d] = { ...log, entries };
      }

      if (drilldownHabitId === habitId) {
        setDrilldownHabitId(null);
      }

      const recalc = applyLogsMutation(
        nextLogs,
        nextHabits,
        stateRef.current.weeklyCheckIns,
        stateRef.current.profile,
        undefined,
        true
      );
      if (authUser) {
        const allAffected = Array.from(
          new Set([...datesWithDeletedHabit, ...Object.keys(recalc.logs)])
        );
        deleteHabitFromCloud(authUser, habitId, allAffected, recalc.logs, recalc.profile).catch(
          (err) => {
            console.error('Failed to delete habit from cloud:', err);
            setCloudMeta((prev) => ({ ...prev, hasError: true }));
          }
        );
      }
      showToast(`Permanently deleted "${target?.title ?? 'habit'}".`, 'warning');
    },
    [applyLogsMutation, authUser, drilldownHabitId, showToast]
  );

  const setWaistUnit = useCallback(
    (unit: 'cm' | 'in') => {
      const nextProfile: UserProfile = {
        ...stateRef.current.profile,
        waistUnit: unit,
      };
      stateRef.current.profile = nextProfile;
      setProfile(nextProfile);
      if (authUser) {
        syncLogMetadataAndProfileToCloud({
          user: authUser,
          logs: {},
          changedDates: [],
          profile: nextProfile,
        }).catch(() => {});
      }
    },
    [authUser]
  );

  const importJsonBackup = useCallback(
    (mode: 'merge' | 'overwrite', payload: AppBackupPayload) => {
      const applied = applyBackupImport({
        mode,
        incoming: payload,
        currentHabits: stateRef.current.habits,
        currentLogs: stateRef.current.logs,
        currentWeeklyCheckIns: stateRef.current.weeklyCheckIns,
        currentProfile: stateRef.current.profile,
      });

      const recalc = recalculateMmrHistory({
        habits: applied.habits,
        logs: applied.logs,
        weeklyCheckIns: applied.weeklyCheckIns,
        existingProfile: applied.profile,
        todayStr: stateRef.current.todayStr,
      });

      setHabits(applied.habits);
      setLogs(recalc.logs);
      setWeeklyCheckIns(applied.weeklyCheckIns);
      setProfile(recalc.profile);
      setBreakdowns(recalc.breakdowns);

      if (authUser) {
        overwriteCloudStore(authUser, {
          habits: applied.habits,
          logs: recalc.logs,
          weeklyCheckIns: applied.weeklyCheckIns,
          profile: recalc.profile,
        }).catch(() => {});
      }

      showToast(
        `JSON backup imported (${mode === 'merge' ? 'merged' : 'overwritten'}). MMR recalculated.`,
        'success'
      );
    },
    [authUser, showToast]
  );

  const importCsvLogs = useCallback(
    (csvText: string) => {
      const result = importDailyLogsCsv({
        csvText,
        currentHabits: stateRef.current.habits,
        currentLogs: stateRef.current.logs,
        weeklyCheckIns: stateRef.current.weeklyCheckIns,
        profile: stateRef.current.profile,
      });

      if (!result.ok) {
        showToast(result.error, 'error');
        return { ok: false, error: result.error };
      }

      const recalc = recalculateMmrHistory({
        habits: result.habits,
        logs: result.logs,
        weeklyCheckIns: stateRef.current.weeklyCheckIns,
        existingProfile: result.profile,
        todayStr: stateRef.current.todayStr,
      });

      setHabits(result.habits);
      setLogs(recalc.logs);
      setProfile(recalc.profile);
      setBreakdowns(recalc.breakdowns);

      if (authUser) {
        overwriteCloudStore(authUser, {
          habits: result.habits,
          logs: recalc.logs,
          weeklyCheckIns: stateRef.current.weeklyCheckIns,
          profile: recalc.profile,
        }).catch(() => {});
      }

      const createdMsg =
        result.createdHabits.length > 0
          ? ` Created ${result.createdHabits.length} new habit(s).`
          : '';
      showToast(`Imported ${result.importedDays} day(s) from CSV.${createdMsg}`, 'success');

      return {
        ok: true,
        importedDays: result.importedDays,
        createdHabits: result.createdHabits,
      };
    },
    [authUser, showToast]
  );

  const loadDemoHistory = useCallback(() => {
    const demo = buildDemoDataset();
    const recalc = recalculateMmrHistory({
      habits: demo.habits,
      logs: demo.logs,
      weeklyCheckIns: demo.weeklyCheckIns,
      existingProfile: demo.profile,
      todayStr: stateRef.current.todayStr,
    });

    setHabits(demo.habits);
    setLogs(recalc.logs);
    setWeeklyCheckIns(demo.weeklyCheckIns);
    setProfile(recalc.profile);
    setBreakdowns(recalc.breakdowns);

    if (authUser) {
      overwriteCloudStore(authUser, {
        habits: demo.habits,
        logs: recalc.logs,
        weeklyCheckIns: demo.weeklyCheckIns,
        profile: recalc.profile,
      }).catch(() => {});
    }

    showToast('Loaded 21-day tactical sample history & 3 weekly check-ins!', 'success');
  }, [authUser, showToast]);

  const resetAllData = useCallback(() => {
    const seedHabits = createSeedHabits();
    const initProf = createInitialProfile();
    setHabits(seedHabits);
    setLogs({});
    setWeeklyCheckIns({});
    setProfile(initProf);
    setBreakdowns({});
    setDrilldownHabitId(null);

    if (authUser) {
      overwriteCloudStore(authUser, {
        habits: seedHabits,
        logs: {},
        weeklyCheckIns: {},
        profile: initProf,
      }).catch(() => {});
    }

    showToast('Reset to default 7 Golden Habits at 1000 MMR.', 'info');
  }, [authUser, showToast]);

  const signInGoogle = useCallback(async () => {
    try {
      const user = await signInWithGoogle();
      if (user) {
        showToast('Signed in with Google. Syncing data...', 'success');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      showToast(msg, 'error');
    }
  }, [showToast]);

  const signOut = useCallback(async () => {
    await signOutFirebase();
    showToast('Signed out. Running in LocalStorage mode.', 'info');
  }, [showToast]);

  const saveRuntimeFirebase = useCallback(
    (config: FirebaseWebConfig | null) => {
      saveRuntimeFirebaseConfig(config);
      showToast(
        config
          ? 'Firebase config saved. Reloading app to connect...'
          : 'Cleared custom Firebase config. Reloading...',
        'info'
      );
      window.setTimeout(() => window.location.reload(), 650);
    },
    [showToast]
  );

  const openHabitDrilldown = useCallback((habitId: string) => {
    setDrilldownHabitId(habitId);
  }, []);

  const closeHabitDrilldown = useCallback(() => {
    setDrilldownHabitId(null);
  }, []);

  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived).sort((a, b) => a.order - b.order),
    [habits]
  );

  const archivedHabits = useMemo(
    () => habits.filter((h) => h.archived).sort((a, b) => a.order - b.order),
    [habits]
  );

  const fbCfgInfo = getActiveFirebaseConfig();

  const value: AppContextValue = {
    habits,
    activeHabits,
    archivedHabits,
    logs,
    weeklyCheckIns,
    profile,
    breakdowns,
    todayStr,
    selectedDate,
    setSelectedDate,
    activeTab,
    setActiveTab,
    drilldownHabitId,
    openHabitDrilldown,
    closeHabitDrilldown,
    syncStatus,
    authUser,
    firebaseConfigured: fbCfgInfo.config !== null,
    firebaseConfigSource: fbCfgInfo.source,
    toast,
    showToast,
    updateHabitEntry,
    toggleRestDay,
    toggleHabitRest,
    saveTomorrowMissions,
    saveWeeklyCheckIn,
    addHabit,
    updateHabit,
    reorderHabits,
    archiveHabit,
    restoreHabit,
    deleteHabit,
    setWaistUnit,
    importJsonBackup,
    importCsvLogs,
    loadDemoHistory,
    resetAllData,
    signInGoogle,
    signOut,
    saveRuntimeFirebase,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
