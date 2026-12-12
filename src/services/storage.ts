import { User } from 'firebase/auth';
import {
  collection,
  deleteField,
  doc,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { getFirebaseInstances } from '../lib/firebase';
import { DailyLog, Habit, HabitLogEntry, UserProfile, WeeklyCheckIn } from '../types';
import { createInitialProfile, createSeedHabits } from '../data/seed';

const LS_KEYS = {
  habits: 'sgh_habits_v1',
  logs: 'sgh_logs_v1',
  weeklyCheckIns: 'sgh_weekly_checkins_v1',
  profile: 'sgh_profile_v1',
  initialized: 'sgh_initialized_v1',
};

export interface AppStoreSnapshot {
  habits: Habit[];
  logs: Record<string, DailyLog>;
  weeklyCheckIns: Record<string, WeeklyCheckIn>;
  profile: UserProfile;
}

/**
 * Recursively strips `undefined` properties so Firestore setDoc/batch.set never fails
 * with "Unsupported field value: undefined". Preserves `null`, primitives, and arrays.
 */
export function sanitizeForFirestore<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = sanitizeForFirestore(v);
      }
    }
    return out as T;
  }
  return value;
}

export function loadLocalStore(): AppStoreSnapshot {
  const isInit = localStorage.getItem(LS_KEYS.initialized) === 'true';

  if (!isInit) {
    const seedHabits = createSeedHabits();
    const initialProfile = createInitialProfile();
    saveLocalStore({
      habits: seedHabits,
      logs: {},
      weeklyCheckIns: {},
      profile: initialProfile,
    });
    return {
      habits: seedHabits,
      logs: {},
      weeklyCheckIns: {},
      profile: initialProfile,
    };
  }

  try {
    const rawHabits = localStorage.getItem(LS_KEYS.habits);
    const rawLogs = localStorage.getItem(LS_KEYS.logs);
    const rawWeekly = localStorage.getItem(LS_KEYS.weeklyCheckIns);
    const rawProfile = localStorage.getItem(LS_KEYS.profile);

    const habits: Habit[] = rawHabits ? JSON.parse(rawHabits) : createSeedHabits();
    const logs: Record<string, DailyLog> = rawLogs ? JSON.parse(rawLogs) : {};
    const weeklyCheckIns: Record<string, WeeklyCheckIn> = rawWeekly ? JSON.parse(rawWeekly) : {};
    const profile: UserProfile = rawProfile
      ? { ...createInitialProfile(), ...JSON.parse(rawProfile) }
      : createInitialProfile();

    return { habits, logs, weeklyCheckIns, profile };
  } catch {
    const seedHabits = createSeedHabits();
    const initialProfile = createInitialProfile();
    return {
      habits: seedHabits,
      logs: {},
      weeklyCheckIns: {},
      profile: initialProfile,
    };
  }
}

export function saveLocalStore(snapshot: AppStoreSnapshot): void {
  localStorage.setItem(LS_KEYS.initialized, 'true');
  localStorage.setItem(LS_KEYS.habits, JSON.stringify(snapshot.habits));
  localStorage.setItem(LS_KEYS.logs, JSON.stringify(snapshot.logs));
  localStorage.setItem(LS_KEYS.weeklyCheckIns, JSON.stringify(snapshot.weeklyCheckIns));
  localStorage.setItem(LS_KEYS.profile, JSON.stringify(snapshot.profile));
}

/**
 * Firestore Sync Layer under `users/{uid}/`:
 * - users/{uid}/habits/{habitId}
 * - users/{uid}/logs/{YYYY-MM-DD}
 * - users/{uid}/weeklyCheckIns/{YYYY-Www}
 * - users/{uid}/meta/profile
 */

export async function ensureCloudSeededOrMigrated(
  user: User,
  localFallback: AppStoreSnapshot
): Promise<boolean> {
  const fb = getFirebaseInstances();
  if (!fb) return false;
  const { db } = fb;

  // Query server directly so a cold/offline local cache never falsely looks like an empty account
  const [habitsSnap, logsSnap, weeklySnap] = await Promise.all([
    getDocsFromServer(collection(db, 'users', user.uid, 'habits')),
    getDocsFromServer(collection(db, 'users', user.uid, 'logs')),
    getDocsFromServer(collection(db, 'users', user.uid, 'weeklyCheckIns')),
  ]);

  if (habitsSnap.empty && logsSnap.empty && weeklySnap.empty) {
    // First-time cloud setup: migrate existing local workspace cleanly
    await overwriteCloudStore(user, localFallback);
    return true;
  }
  return false;
}

export async function overwriteCloudStore(
  user: User,
  snapshot: AppStoreSnapshot
): Promise<void> {
  const fb = getFirebaseInstances();
  if (!fb) return;
  const { db } = fb;

  // Delete removed docs in habits/logs/weeklyCheckIns if any
  const [oldHabits, oldLogs, oldWeekly] = await Promise.all([
    getDocs(collection(db, 'users', user.uid, 'habits')),
    getDocs(collection(db, 'users', user.uid, 'logs')),
    getDocs(collection(db, 'users', user.uid, 'weeklyCheckIns')),
  ]);

  const ops: Array<{ type: 'set' | 'delete'; ref: ReturnType<typeof doc>; data?: unknown }> = [];

  const nextHabitIds = new Set(snapshot.habits.map((h) => h.id));
  oldHabits.forEach((d) => {
    if (!nextHabitIds.has(d.id)) {
      ops.push({ type: 'delete', ref: d.ref });
    }
  });
  for (const h of snapshot.habits) {
    ops.push({
      type: 'set',
      ref: doc(db, 'users', user.uid, 'habits', h.id),
      data: sanitizeForFirestore(h),
    });
  }

  const nextLogIds = new Set(Object.keys(snapshot.logs));
  oldLogs.forEach((d) => {
    if (!nextLogIds.has(d.id)) {
      ops.push({ type: 'delete', ref: d.ref });
    }
  });
  for (const [dateKey, log] of Object.entries(snapshot.logs)) {
    ops.push({
      type: 'set',
      ref: doc(db, 'users', user.uid, 'logs', dateKey),
      data: sanitizeForFirestore(log),
    });
  }

  const nextWeekIds = new Set(Object.keys(snapshot.weeklyCheckIns));
  oldWeekly.forEach((d) => {
    if (!nextWeekIds.has(d.id)) {
      ops.push({ type: 'delete', ref: d.ref });
    }
  });
  for (const [weekId, checkIn] of Object.entries(snapshot.weeklyCheckIns)) {
    ops.push({
      type: 'set',
      ref: doc(db, 'users', user.uid, 'weeklyCheckIns', weekId),
      data: sanitizeForFirestore(checkIn),
    });
  }

  ops.push({
    type: 'set',
    ref: doc(db, 'users', user.uid, 'meta', 'profile'),
    data: sanitizeForFirestore(snapshot.profile),
  });

  // Commit in chunks of 450 operations (Firestore batch limit is 500)
  for (let i = 0; i < ops.length; i += 450) {
    const batch = writeBatch(db);
    const chunk = ops.slice(i, i + 450);
    for (const op of chunk) {
      if (op.type === 'delete') batch.delete(op.ref);
      else batch.set(op.ref, op.data);
    }
    await batch.commit();
  }
}

export async function syncHabitToCloud(user: User, habit: Habit): Promise<void> {
  const fb = getFirebaseInstances();
  if (!fb) return;
  await setDoc(doc(fb.db, 'users', user.uid, 'habits', habit.id), sanitizeForFirestore(habit));
}

export async function syncHabitUpdateToCloud(params: {
  user: User;
  habit: Habit;
  logs: Record<string, DailyLog>;
  entryChangedDates: string[];
  mmrChangedDates: string[];
  profile: UserProfile;
}): Promise<void> {
  const fb = getFirebaseInstances();
  if (!fb) return;

  const entryChangedSet = new Set(params.entryChangedDates);
  const allDates = Array.from(new Set([...params.entryChangedDates, ...params.mmrChangedDates]));

  const ops: Array<{
    ref: ReturnType<typeof doc>;
    data: Record<string, unknown>;
    merge?: boolean;
  }> = [
    {
      ref: doc(fb.db, 'users', params.user.uid, 'habits', params.habit.id),
      data: sanitizeForFirestore(params.habit) as unknown as Record<string, unknown>,
    },
    {
      ref: doc(fb.db, 'users', params.user.uid, 'meta', 'profile'),
      data: sanitizeForFirestore(params.profile) as unknown as Record<string, unknown>,
      merge: true,
    },
  ];

  for (const d of allDates) {
    const log = params.logs[d];
    if (!log) continue;
    const payload: Record<string, unknown> = {
      date: log.date,
      mmrDelta: log.mmrDelta,
      mmrAfter: log.mmrAfter,
    };
    if (entryChangedSet.has(d) && log.entries[params.habit.id]) {
      payload.entries = {
        [params.habit.id]: sanitizeForFirestore(log.entries[params.habit.id]),
      };
    }
    ops.push({
      ref: doc(fb.db, 'users', params.user.uid, 'logs', d),
      data: payload,
      merge: true,
    });
  }

  for (let i = 0; i < ops.length; i += 450) {
    const batch = writeBatch(fb.db);
    for (const op of ops.slice(i, i + 450)) {
      if (op.merge) batch.set(op.ref, op.data, { merge: true });
      else batch.set(op.ref, op.data);
    }
    await batch.commit();
  }
}

export async function syncHabitsOrderToCloud(user: User, habits: Habit[]): Promise<void> {
  const fb = getFirebaseInstances();
  if (!fb) return;
  const batch = writeBatch(fb.db);
  for (const h of habits) {
    batch.set(doc(fb.db, 'users', user.uid, 'habits', h.id), sanitizeForFirestore(h));
  }
  await batch.commit();
}

export async function deleteHabitFromCloud(
  user: User,
  habitId: string,
  affectedDates: string[] = [],
  logs: Record<string, DailyLog> = {},
  profile?: UserProfile
): Promise<void> {
  const fb = getFirebaseInstances();
  if (!fb) return;

  const batch = writeBatch(fb.db);
  batch.delete(doc(fb.db, 'users', user.uid, 'habits', habitId));

  for (const d of affectedDates) {
    const log = logs[d];
    if (!log) continue;
    batch.set(
      doc(fb.db, 'users', user.uid, 'logs', d),
      {
        date: log.date,
        mmrDelta: log.mmrDelta,
        mmrAfter: log.mmrAfter,
        entries: {
          [habitId]: deleteField(),
        },
      },
      { merge: true }
    );
  }

  if (profile) {
    batch.set(
      doc(fb.db, 'users', user.uid, 'meta', 'profile'),
      sanitizeForFirestore(profile),
      { merge: true }
    );
  }
  await batch.commit();
}

export function buildSingleHabitEntryMergePayload(params: {
  log: DailyLog;
  habitId: string;
  entry: HabitLogEntry;
}): Record<string, unknown> {
  return {
    date: params.log.date,
    mmrDelta: params.log.mmrDelta,
    mmrAfter: params.log.mmrAfter,
    entries: {
      [params.habitId]: sanitizeForFirestore(params.entry),
    },
  };
}

/**
 * Merges a single habit entry update (plus recalculated MMR metadata) into Firestore
 * without overwriting sibling entries (`steps`, `protein`, `fasting`, etc.) logged from other devices.
 */
export async function syncSingleHabitEntryToCloud(params: {
  user: User;
  dateStr: string;
  habitId: string;
  entry: HabitLogEntry;
  logs: Record<string, DailyLog>;
  affectedDates: string[];
  profile: UserProfile;
}): Promise<void> {
  const fb = getFirebaseInstances();
  if (!fb) return;

  const ops: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];
  const targetLog = params.logs[params.dateStr];

  if (targetLog) {
    ops.push({
      ref: doc(fb.db, 'users', params.user.uid, 'logs', params.dateStr),
      data: buildSingleHabitEntryMergePayload({
        log: targetLog,
        habitId: params.habitId,
        entry: params.entry,
      }),
    });
  }

  for (const d of params.affectedDates) {
    if (d === params.dateStr) continue;
    const log = params.logs[d];
    if (!log) continue;
    ops.push({
      ref: doc(fb.db, 'users', params.user.uid, 'logs', d),
      data: {
        date: log.date,
        mmrDelta: log.mmrDelta,
        mmrAfter: log.mmrAfter,
      },
    });
  }

  ops.push({
    ref: doc(fb.db, 'users', params.user.uid, 'meta', 'profile'),
    data: sanitizeForFirestore(params.profile) as unknown as Record<string, unknown>,
  });

  for (let i = 0; i < ops.length; i += 450) {
    const batch = writeBatch(fb.db);
    for (const op of ops.slice(i, i + 450)) {
      batch.set(op.ref, op.data, { merge: true });
    }
    await batch.commit();
  }
}

/**
 * Merges ONLY daily metadata (`mmrDelta`, `mmrAfter`, and `isRestDay` when toggled) and profile
 * into Firestore, preserving all habit entries across devices.
 */
export async function syncLogMetadataAndProfileToCloud(params: {
  user: User;
  logs: Record<string, DailyLog>;
  changedDates?: string[];
  restDayDate?: string;
  profile: UserProfile;
}): Promise<void> {
  const fb = getFirebaseInstances();
  if (!fb) return;

  const datesToWrite = params.changedDates ?? Object.keys(params.logs);
  const ops: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];

  for (const d of datesToWrite) {
    const log = params.logs[d];
    if (log) {
      const payload: Record<string, unknown> = {
        date: log.date,
        mmrDelta: log.mmrDelta,
        mmrAfter: log.mmrAfter,
      };
      if (params.restDayDate === d) {
        payload.isRestDay = log.isRestDay;
      }
      ops.push({
        ref: doc(fb.db, 'users', params.user.uid, 'logs', d),
        data: payload,
      });
    }
  }
  ops.push({
    ref: doc(fb.db, 'users', params.user.uid, 'meta', 'profile'),
    data: sanitizeForFirestore(params.profile) as unknown as Record<string, unknown>,
  });

  for (let i = 0; i < ops.length; i += 450) {
    const batch = writeBatch(fb.db);
    for (const op of ops.slice(i, i + 450)) {
      batch.set(op.ref, op.data, { merge: true });
    }
    await batch.commit();
  }
}

/**
 * Merges only the edited note entries for tomorrow's pre-planned missions.
 */
export async function syncTomorrowNotesToCloud(params: {
  user: User;
  tomorrowDate: string;
  updatedEntries: Record<string, HabitLogEntry>;
  log: DailyLog;
}): Promise<void> {
  const fb = getFirebaseInstances();
  if (!fb) return;
  await setDoc(
    doc(fb.db, 'users', params.user.uid, 'logs', params.tomorrowDate),
    {
      date: params.log.date,
      mmrDelta: params.log.mmrDelta,
      mmrAfter: params.log.mmrAfter,
      entries: sanitizeForFirestore(params.updatedEntries),
    },
    { merge: true }
  );
}

export async function syncWeeklyCheckInToCloud(
  user: User,
  checkIn: WeeklyCheckIn
): Promise<void> {
  const fb = getFirebaseInstances();
  if (!fb) return;
  await setDoc(
    doc(fb.db, 'users', user.uid, 'weeklyCheckIns', checkIn.weekId),
    sanitizeForFirestore(checkIn)
  );
}

export function subscribeCloudStore(params: {
  user: User;
  onHabits: (habits: Habit[], meta: { fromCache: boolean; hasPendingWrites: boolean }) => void;
  onLogs: (
    logs: Record<string, DailyLog>,
    meta: { fromCache: boolean; hasPendingWrites: boolean }
  ) => void;
  onWeeklyCheckIns: (
    checkIns: Record<string, WeeklyCheckIn>,
    meta: { fromCache: boolean; hasPendingWrites: boolean }
  ) => void;
  onProfile: (
    profile: UserProfile | null,
    meta: { fromCache: boolean; hasPendingWrites: boolean }
  ) => void;
  onError: (err: Error) => void;
}): () => void {
  const fb = getFirebaseInstances();
  if (!fb) return () => {};
  const { db } = fb;
  const uid = params.user.uid;

  const unsubHabits = onSnapshot(
    collection(db, 'users', uid, 'habits'),
    { includeMetadataChanges: true },
    (snap) => {
      const list: Habit[] = [];
      snap.forEach((docSnap) => list.push(docSnap.data() as Habit));
      list.sort((a, b) => a.order - b.order);
      params.onHabits(list, {
        fromCache: snap.metadata.fromCache,
        hasPendingWrites: snap.metadata.hasPendingWrites,
      });
    },
    params.onError
  );

  const unsubLogs = onSnapshot(
    collection(db, 'users', uid, 'logs'),
    { includeMetadataChanges: true },
    (snap) => {
      const map: Record<string, DailyLog> = {};
      snap.forEach((docSnap) => {
        map[docSnap.id] = docSnap.data() as DailyLog;
      });
      params.onLogs(map, {
        fromCache: snap.metadata.fromCache,
        hasPendingWrites: snap.metadata.hasPendingWrites,
      });
    },
    params.onError
  );

  const unsubWeekly = onSnapshot(
    collection(db, 'users', uid, 'weeklyCheckIns'),
    { includeMetadataChanges: true },
    (snap) => {
      const map: Record<string, WeeklyCheckIn> = {};
      snap.forEach((docSnap) => {
        map[docSnap.id] = docSnap.data() as WeeklyCheckIn;
      });
      params.onWeeklyCheckIns(map, {
        fromCache: snap.metadata.fromCache,
        hasPendingWrites: snap.metadata.hasPendingWrites,
      });
    },
    params.onError
  );

  const unsubProfile = onSnapshot(
    doc(db, 'users', uid, 'meta', 'profile'),
    { includeMetadataChanges: true },
    (snap) => {
      params.onProfile(snap.exists() ? (snap.data() as UserProfile) : null, {
        fromCache: snap.metadata.fromCache,
        hasPendingWrites: snap.metadata.hasPendingWrites,
      });
    },
    params.onError
  );

  return () => {
    unsubHabits();
    unsubLogs();
    unsubWeekly();
    unsubProfile();
  };
}
