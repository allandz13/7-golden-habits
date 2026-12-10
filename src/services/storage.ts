import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { getFirebaseInstances } from '../lib/firebase';
import { DailyLog, Habit, UserProfile, WeeklyCheckIn } from '../types';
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

  const habitsSnap = await getDocs(collection(db, 'users', user.uid, 'habits'));
  const logsSnap = await getDocs(collection(db, 'users', user.uid, 'logs'));
  const weeklySnap = await getDocs(collection(db, 'users', user.uid, 'weeklyCheckIns'));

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
    ops.push({ type: 'set', ref: doc(db, 'users', user.uid, 'habits', h.id), data: h });
  }

  const nextLogIds = new Set(Object.keys(snapshot.logs));
  oldLogs.forEach((d) => {
    if (!nextLogIds.has(d.id)) {
      ops.push({ type: 'delete', ref: d.ref });
    }
  });
  for (const [dateKey, log] of Object.entries(snapshot.logs)) {
    ops.push({ type: 'set', ref: doc(db, 'users', user.uid, 'logs', dateKey), data: log });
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
      data: checkIn,
    });
  }

  ops.push({
    type: 'set',
    ref: doc(db, 'users', user.uid, 'meta', 'profile'),
    data: snapshot.profile,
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
  await setDoc(doc(fb.db, 'users', user.uid, 'habits', habit.id), habit);
}

export async function syncHabitsOrderToCloud(user: User, habits: Habit[]): Promise<void> {
  const fb = getFirebaseInstances();
  if (!fb) return;
  const batch = writeBatch(fb.db);
  for (const h of habits) {
    batch.set(doc(fb.db, 'users', user.uid, 'habits', h.id), h);
  }
  await batch.commit();
}

export async function deleteHabitFromCloud(user: User, habitId: string): Promise<void> {
  const fb = getFirebaseInstances();
  if (!fb) return;
  await deleteDoc(doc(fb.db, 'users', user.uid, 'habits', habitId));
}

export async function syncLogsAndProfileToCloud(params: {
  user: User;
  logs: Record<string, DailyLog>;
  changedDates?: string[];
  profile: UserProfile;
}): Promise<void> {
  const fb = getFirebaseInstances();
  if (!fb) return;

  const datesToWrite = params.changedDates ?? Object.keys(params.logs);
  const ops: Array<{ ref: ReturnType<typeof doc>; data: unknown }> = [];

  for (const d of datesToWrite) {
    const log = params.logs[d];
    if (log) {
      ops.push({
        ref: doc(fb.db, 'users', params.user.uid, 'logs', d),
        data: log,
      });
    }
  }
  ops.push({
    ref: doc(fb.db, 'users', params.user.uid, 'meta', 'profile'),
    data: params.profile,
  });

  for (let i = 0; i < ops.length; i += 450) {
    const batch = writeBatch(fb.db);
    for (const op of ops.slice(i, i + 450)) {
      batch.set(op.ref, op.data);
    }
    await batch.commit();
  }
}

export async function syncWeeklyCheckInToCloud(
  user: User,
  checkIn: WeeklyCheckIn
): Promise<void> {
  const fb = getFirebaseInstances();
  if (!fb) return;
  await setDoc(doc(fb.db, 'users', user.uid, 'weeklyCheckIns', checkIn.weekId), checkIn);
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
