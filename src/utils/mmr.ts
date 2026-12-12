import {
  DailyLog,
  DayScoreBreakdown,
  Habit,
  HabitLogEntry,
  HabitStatusKind,
  RankTier,
  UserProfile,
  WeeklyAutoSummary,
  WeeklyCheckIn,
} from '../types';
import { STARTING_MMR } from '../data/seed';
import { addDays, getISOWeekId, getTodayStr, getWeekRange, listDatesInclusive } from './date';

export const RANK_TIERS: RankTier[] = [
  {
    id: 'herald',
    name: 'Herald',
    minMmr: 0,
    maxMmr: 799,
    accentColor: '#94A3B8',
    badgeClass: 'text-slate-300 bg-slate-800/80 border-slate-600/50',
    description: 'Building foundational discipline',
  },
  {
    id: 'guardian',
    name: 'Guardian',
    minMmr: 800,
    maxMmr: 999,
    accentColor: '#4ADE80',
    badgeClass: 'text-emerald-300 bg-emerald-950/60 border-emerald-700/40',
    description: 'Holding the daily defensive line',
  },
  {
    id: 'crusader',
    name: 'Crusader',
    minMmr: 1000,
    maxMmr: 1299,
    accentColor: '#2DD4BF',
    badgeClass: 'text-teal-300 bg-teal-950/60 border-teal-700/40',
    description: 'Consistent execution & rising momentum',
  },
  {
    id: 'archon',
    name: 'Archon',
    minMmr: 1300,
    maxMmr: 1599,
    accentColor: '#38BDF8',
    badgeClass: 'text-sky-300 bg-sky-950/60 border-sky-700/40',
    description: 'Tactical command over daily habits',
  },
  {
    id: 'legend',
    name: 'Legend',
    minMmr: 1600,
    maxMmr: 1899,
    accentColor: '#A78BFA',
    badgeClass: 'text-violet-300 bg-violet-950/60 border-violet-700/40',
    description: 'High-output consistency under pressure',
  },
  {
    id: 'ancient',
    name: 'Ancient',
    minMmr: 1900,
    maxMmr: 2199,
    accentColor: '#F43F5E',
    badgeClass: 'text-rose-300 bg-rose-950/60 border-rose-700/40',
    description: 'Elite compounding habits & recovery',
  },
  {
    id: 'divine',
    name: 'Divine',
    minMmr: 2200,
    maxMmr: 2499,
    accentColor: '#FBBF24',
    badgeClass: 'text-amber-300 bg-amber-950/60 border-amber-600/50',
    description: 'Mastery across body, mind & craft',
  },
  {
    id: 'immortal',
    name: 'Immortal',
    minMmr: 2500,
    maxMmr: null,
    accentColor: '#F59E0B',
    badgeClass: 'text-amber-200 bg-gradient-to-r from-amber-950/90 to-yellow-900/60 border-amber-400/60',
    description: 'Golden Sovereign — Peak relentless clarity',
  },
];

export function getRankForMmr(mmr: number): {
  current: RankTier;
  next: RankTier | null;
  progressPct: number;
  mmrToNext: number;
} {
  const safeMmr = Math.max(0, Math.round(mmr));
  let currentIdx = 0;
  for (let i = 0; i < RANK_TIERS.length; i++) {
    const tier = RANK_TIERS[i];
    if (safeMmr >= tier.minMmr && (tier.maxMmr === null || safeMmr <= tier.maxMmr)) {
      currentIdx = i;
      break;
    }
  }
  const current = RANK_TIERS[currentIdx];
  const next = currentIdx < RANK_TIERS.length - 1 ? RANK_TIERS[currentIdx + 1] : null;
  if (!next) {
    // Immortal: show milestone progress in 500 MMR bands
    const bandStart = Math.floor((safeMmr - 2500) / 500) * 500 + 2500;
    const progressPct = Math.min(100, Math.max(0, ((safeMmr - bandStart) / 500) * 100));
    return {
      current,
      next: null,
      progressPct,
      mmrToNext: 0,
    };
  }
  const span = next.minMmr - current.minMmr;
  const progressPct = Math.min(100, Math.max(0, ((safeMmr - current.minMmr) / span) * 100));
  return {
    current,
    next,
    progressPct,
    mmrToNext: Math.max(0, next.minMmr - safeMmr),
  };
}

export function getHabitCreatedDate(habit: Habit): string {
  if (!habit.createdAt) return '2020-01-01';
  return habit.createdAt.slice(0, 10);
}

/**
 * Determines whether a habit should be visible and scored on `dateStr`.
 */
export function isHabitActiveOnDate(
  habit: Habit,
  dateStr: string,
  entry?: HabitLogEntry
): boolean {
  const hasEntry = Boolean(
    entry &&
      (entry.completed ||
        entry.floorMet ||
        entry.skippedRest ||
        (entry.value !== null && entry.value > 0) ||
        entry.subCompleted.length > 0 ||
        entry.note.trim().length > 0)
  );

  if (habit.archived) {
    // If archived on `archivedAt`, dates strictly before `archivedAt` retain it if it existed then.
    if (habit.archivedAt) {
      const createdDate = getHabitCreatedDate(habit);
      if (dateStr < habit.archivedAt && (dateStr >= createdDate || hasEntry)) {
        return true;
      }
    }
    return false;
  }

  const createdDate = getHabitCreatedDate(habit);
  return dateStr >= createdDate || hasEntry;
}

/**
 * Migrates existing daily logs when a habit is edited (e.g., renaming sub-habits in a chain
 * or changing numeric target/floor/type), updating historical entries in-place on the same habitId.
 */
export function migrateLogsForHabitUpdate(params: {
  updatedHabit: Habit;
  logs: Record<string, DailyLog>;
  subHabitRenames?: Record<string, string>;
}): {
  logs: Record<string, DailyLog>;
  changedDates: string[];
} {
  const { updatedHabit, logs, subHabitRenames = {} } = params;
  const hasRenames = Object.keys(subHabitRenames).length > 0;
  const nextLogs: Record<string, DailyLog> = { ...logs };
  const changedDates: string[] = [];

  for (const [dateKey, log] of Object.entries(logs)) {
    const prevEntry = log.entries?.[updatedHabit.id];
    if (!prevEntry) continue;

    let nextSubCompleted = prevEntry.subCompleted;
    if (updatedHabit.type === 'chain') {
      const mapped = hasRenames
        ? prevEntry.subCompleted.map((s) => subHabitRenames[s] ?? s)
        : prevEntry.subCompleted;
      const validSet = new Set(updatedHabit.subHabits);
      nextSubCompleted = Array.from(new Set(mapped)).filter((s) => validSet.has(s));
    }

    const candidateEntry: HabitLogEntry = {
      ...prevEntry,
      subCompleted: nextSubCompleted,
    };

    const evalRes = evaluateHabitEntry(updatedHabit, candidateEntry);
    const finalEntry: HabitLogEntry = {
      ...candidateEntry,
      completed: evalRes.completed,
      floorMet: evalRes.floorMet,
    };

    const subChanged =
      finalEntry.subCompleted.length !== prevEntry.subCompleted.length ||
      finalEntry.subCompleted.some((s, idx) => s !== prevEntry.subCompleted[idx]);

    if (
      subChanged ||
      finalEntry.completed !== prevEntry.completed ||
      finalEntry.floorMet !== prevEntry.floorMet
    ) {
      nextLogs[dateKey] = {
        ...log,
        entries: {
          ...log.entries,
          [updatedHabit.id]: finalEntry,
        },
      };
      changedDates.push(dateKey);
    }
  }

  return { logs: nextLogs, changedDates };
}

/**
 * Evaluates a single habit entry to points (0, 0.5, 1.0) and status.
 */
export function evaluateHabitEntry(
  habit: Habit,
  entry?: HabitLogEntry
): {
  points: number;
  status: HabitStatusKind;
  completed: boolean;
  floorMet: boolean;
} {
  if (!entry) {
    return { points: 0, status: 'missed', completed: false, floorMet: false };
  }
  if (entry.skippedRest) {
    return { points: 0, status: 'rest', completed: false, floorMet: false };
  }

  switch (habit.type) {
    case 'boolean':
    case 'note_tick': {
      if (entry.completed) {
        return { points: 1, status: 'full', completed: true, floorMet: true };
      }
      return { points: 0, status: 'missed', completed: false, floorMet: false };
    }

    case 'numeric': {
      const val = entry.value ?? 0;
      const target = habit.target ?? 0;
      const floor = habit.floor ?? null;

      if (target > 0) {
        if (val >= target) {
          return { points: 1, status: 'full', completed: true, floorMet: true };
        }
        if (floor !== null && floor > 0 && val >= floor) {
          return { points: 0.5, status: 'partial', completed: false, floorMet: true };
        }
        return { points: 0, status: 'missed', completed: false, floorMet: false };
      }

      // Fallback if target is not positive
      if (entry.completed || val > 0) {
        return { points: 1, status: 'full', completed: true, floorMet: true };
      }
      return { points: 0, status: 'missed', completed: false, floorMet: false };
    }

    case 'chain': {
      const total = habit.subHabits.length;
      if (total === 0) {
        if (entry.completed) {
          return { points: 1, status: 'full', completed: true, floorMet: true };
        }
        return { points: 0, status: 'missed', completed: false, floorMet: false };
      }

      const validDone = new Set(entry.subCompleted.filter((s) => habit.subHabits.includes(s)));
      const doneCount = validDone.size;
      if (doneCount >= total) {
        return { points: 1, status: 'full', completed: true, floorMet: true };
      }
      if (doneCount / total >= 0.5) {
        return { points: 0.5, status: 'partial', completed: false, floorMet: true };
      }
      return { points: 0, status: 'missed', completed: false, floorMet: false };
    }
  }
}

export function getBaseDeltaForPct(completionPct: number, isPerfect: boolean): number {
  if (isPerfect || completionPct >= 100) return 25;
  if (completionPct >= 75) return 15;
  if (completionPct >= 55) return 5;
  if (completionPct >= 40) return 0;
  if (completionPct >= 20) return -15;
  return -25;
}

export function hasLogActivity(log?: DailyLog): boolean {
  if (!log) return false;
  if (log.isRestDay) return true;
  return Object.values(log.entries || {}).some(
    (e) =>
      e.completed ||
      e.floorMet ||
      e.skippedRest ||
      (e.value !== null && e.value > 0) ||
      e.subCompleted.length > 0
  );
}

/**
 * Evaluates a single day's score & delta given previous streak and optional Weekly Check-In bonus.
 */
export function scoreSingleDay(params: {
  date: string;
  habits: Habit[];
  log?: DailyLog;
  prevStreak: number;
  todayStr: string;
  weeklyCheckInBonus?: number;
  includeNegativeToday?: boolean;
}): DayScoreBreakdown {
  const {
    date,
    habits,
    log,
    prevStreak,
    todayStr,
    weeklyCheckInBonus = 0,
    includeNegativeToday = false,
  } = params;

  const isRestDay = Boolean(log?.isRestDay);
  const entries = log?.entries ?? {};

  const activeHabits = habits.filter((h) => isHabitActiveOnDate(h, date, entries[h.id]));
  const nonRestHabits = activeHabits.filter((h) => !entries[h.id]?.skippedRest);

  let totalPoints = 0;
  let dynamicBonusCount = 0;

  for (const habit of nonRestHabits) {
    const entry = entries[habit.id];
    const evalResult = evaluateHabitEntry(habit, entry);
    totalPoints += evalResult.points;

    if (
      habit.type === 'note_tick' &&
      habit.dynamicBonus &&
      evalResult.completed &&
      entry &&
      entry.note.trim().length > 0
    ) {
      dynamicBonusCount += 1;
    }
  }

  const maxPoints = nonRestHabits.length;
  const isPerfect = maxPoints > 0 && totalPoints >= maxPoints;
  const completionPct = maxPoints > 0 ? (totalPoints / maxPoints) * 100 : isRestDay ? 100 : 0;

  const activeActivity = hasLogActivity(log);
  const isToday = date === todayStr;
  const isPendingToday = isToday && !activeActivity && weeklyCheckInBonus === 0;

  let baseDelta = 0;
  if (maxPoints === 0) {
    baseDelta = 0;
  } else {
    baseDelta = getBaseDeltaForPct(completionPct, isPerfect);
  }

  const dynamicBonus = Math.min(6, dynamicBonusCount * 3);

  let streakAfter = prevStreak;
  if (isPendingToday) {
    streakAfter = prevStreak;
  } else if (completionPct >= 80 && maxPoints > 0) {
    streakAfter = prevStreak + 1;
  } else if (isRestDay) {
    // Rest day preserves streak without breaking or incrementing
    streakAfter = prevStreak;
  } else if (isToday && !includeNegativeToday) {
    // Don't break streak mid-day before the day finishes
    streakAfter = prevStreak;
  } else {
    streakAfter = 0;
  }

  let dailyEarned = baseDelta + dynamicBonus;
  if (isRestDay && dailyEarned < 0) {
    dailyEarned = 0;
  }

  const multiplierApplied = streakAfter >= 5 && dailyEarned > 0;
  const multiplierFactor = multiplierApplied ? 1.25 : 1;
  if (multiplierApplied) {
    dailyEarned = Math.round(dailyEarned * 1.25);
  }

  const projectedDelta = dailyEarned + weeklyCheckInBonus;

  let finalDelta = projectedDelta;
  if (isPendingToday) {
    finalDelta = 0;
  } else if (isToday && !includeNegativeToday && dailyEarned < 0) {
    // While Today is still in progress, hold off negative deduction until day closes
    finalDelta = weeklyCheckInBonus;
  }

  return {
    date,
    activeHabitCount: activeHabits.length,
    nonRestHabitCount: nonRestHabits.length,
    totalPoints,
    completionPct,
    baseDelta,
    dynamicBonus,
    multiplierApplied,
    multiplierFactor,
    weeklyCheckInBonus,
    isRestDay,
    hasAnyActivity: activeActivity,
    isPendingToday,
    finalDelta,
    projectedDelta,
    mmrAfter: 0, // populated by recalculateMmrHistory
    streakAfter,
  };
}

/**
 * Pure deterministic MMR timeline recalculation from earliest active date up to todayStr.
 * Future dates (> todayStr) keep their pre-planned notes/entries with mmrDelta = 0.
 */
export function recalculateMmrHistory(params: {
  habits: Habit[];
  logs: Record<string, DailyLog>;
  weeklyCheckIns: Record<string, WeeklyCheckIn>;
  existingProfile?: UserProfile;
  todayStr?: string;
  includeNegativeToday?: boolean;
}): {
  logs: Record<string, DailyLog>;
  breakdowns: Record<string, DayScoreBreakdown>;
  profile: UserProfile;
} {
  const {
    habits,
    logs,
    weeklyCheckIns,
    existingProfile,
    todayStr = getTodayStr(),
    includeNegativeToday = false,
  } = params;

  // Map each completed Weekly Check-In (+10 MMR) to a deterministic date <= todayStr
  const weeklyBonusByDate: Record<string, number> = {};
  for (const checkIn of Object.values(weeklyCheckIns)) {
    // Apply on week's Sunday (endDate), or todayStr if the user logged the current week early
    const awardDate = checkIn.endDate <= todayStr ? checkIn.endDate : todayStr;
    weeklyBonusByDate[awardDate] = (weeklyBonusByDate[awardDate] || 0) + 10;
  }

  // Find earliest relevant date (logs with activity or rest day, or check-in award dates)
  const activeLogDates = Object.keys(logs).filter((d) => {
    if (d > todayStr) return false;
    const l = logs[d];
    if (hasLogActivity(l)) return true;
    // Note-only logs on past dates count if they are not purely pre-planned future items
    return false;
  });

  const bonusDates = Object.keys(weeklyBonusByDate).filter((d) => d <= todayStr);
  const allStartCandidates = [...activeLogDates, ...bonusDates].sort();

  const updatedLogs: Record<string, DailyLog> = {};
  for (const [d, log] of Object.entries(logs)) {
    updatedLogs[d] = {
      ...log,
      entries: { ...log.entries },
    };
  }

  const breakdowns: Record<string, DayScoreBreakdown> = {};

  if (allStartCandidates.length === 0) {
    // Nothing logged yet — clean starting state
    for (const d of Object.keys(updatedLogs)) {
      if (d > todayStr) {
        updatedLogs[d].mmrDelta = 0;
        updatedLogs[d].mmrAfter = STARTING_MMR;
      }
    }
    return {
      logs: updatedLogs,
      breakdowns,
      profile: {
        currentMmr: STARTING_MMR,
        highestMmr: Math.max(STARTING_MMR, existingProfile?.highestMmr ?? STARTING_MMR),
        currentStreak: 0,
        bestStreak: existingProfile?.bestStreak ?? 0,
        lastCalculatedDate: todayStr,
        weeklyTaskTemplates:
          existingProfile?.weeklyTaskTemplates ?? [
            'Weekly meal / protein prep',
            'Review finances & schedule',
            'Pre-plan Social & RDD missions for next week',
          ],
        waistUnit: existingProfile?.waistUnit ?? 'cm',
      },
    };
  }

  const earliestDate = allStartCandidates[0];
  const timelineDates = listDatesInclusive(earliestDate, todayStr);

  let runningMmr = STARTING_MMR;
  let highestMmr = STARTING_MMR;
  let runningStreak = 0;
  let bestStreak = 0;

  for (const date of timelineDates) {
    const existingLog = updatedLogs[date];
    const weeklyBonus = weeklyBonusByDate[date] || 0;

    const scored = scoreSingleDay({
      date,
      habits,
      log: existingLog,
      prevStreak: runningStreak,
      todayStr,
      weeklyCheckInBonus: weeklyBonus,
      includeNegativeToday,
    });

    runningMmr = Math.max(0, runningMmr + scored.finalDelta);
    if (runningMmr > highestMmr) highestMmr = runningMmr;

    runningStreak = scored.streakAfter;
    if (runningStreak > bestStreak) bestStreak = runningStreak;

    scored.mmrAfter = runningMmr;
    breakdowns[date] = scored;

    if (existingLog) {
      updatedLogs[date] = {
        ...existingLog,
        mmrDelta: scored.finalDelta,
        mmrAfter: runningMmr,
      };
    } else if (date < todayStr || weeklyBonus > 0) {
      // Materialize missed past day or check-in bonus day so MMR history chart & weekly grid stay accurate
      updatedLogs[date] = {
        date,
        isRestDay: false,
        mmrDelta: scored.finalDelta,
        mmrAfter: runningMmr,
        entries: {},
      };
    }
  }

  // Keep future pre-planned logs non-scoring
  for (const d of Object.keys(updatedLogs)) {
    if (d > todayStr) {
      updatedLogs[d].mmrDelta = 0;
      updatedLogs[d].mmrAfter = runningMmr;
    }
  }

  return {
    logs: updatedLogs,
    breakdowns,
    profile: {
      currentMmr: runningMmr,
      highestMmr,
      currentStreak: runningStreak,
      bestStreak,
      lastCalculatedDate: todayStr,
      weeklyTaskTemplates: existingProfile?.weeklyTaskTemplates ?? [
        'Weekly meal / protein prep',
        'Review finances & schedule',
        'Pre-plan Social & RDD missions for next week',
      ],
      waistUnit: existingProfile?.waistUnit ?? 'cm',
    },
  };
}

/**
 * Checks whether a weekly Rest Day allowance (1 per ISO week) is already used on another day in that week.
 */
export function getRestDayUsedInWeek(
  dateStr: string,
  logs: Record<string, DailyLog>
): string | null {
  const weekId = getISOWeekId(dateStr);
  const { dates } = getWeekRange(weekId);
  for (const d of dates) {
    if (logs[d]?.isRestDay) {
      return d;
    }
  }
  return null;
}

/**
 * Computes auto-pulled weekly habit metrics for a given ISO week (`YYYY-Www`).
 */
export function computeWeeklyAutoSummary(params: {
  weekId: string;
  habits: Habit[];
  logs: Record<string, DailyLog>;
  fallbackMmr: number;
}): WeeklyAutoSummary {
  const { weekId, habits, logs, fallbackMmr } = params;
  const { dates } = getWeekRange(weekId);

  const stepsHabit =
    habits.find((h) => h.id === 'steps') ||
    habits.find((h) => h.title.toLowerCase().includes('step'));
  const gymHabit =
    habits.find((h) => h.id === 'gym') ||
    habits.find((h) => h.title.toLowerCase().includes('gym'));
  const proteinHabit =
    habits.find((h) => h.id === 'protein') ||
    habits.find((h) => h.title.toLowerCase().includes('protein'));
  const scHabit =
    habits.find((h) => h.id === 'social_connection') ||
    habits.find((h) => h.title.toLowerCase().includes('[sc]') || h.title.toLowerCase().includes('social'));
  const rddHabit =
    habits.find((h) => h.id === 'rdd') ||
    habits.find((h) => h.title.toLowerCase().includes('rdd'));

  let mmrSum = 0;
  let mmrDays = 0;
  let gymDays = 0;
  let stepsSum = 0;
  let stepsDays = 0;
  let proteinSum = 0;
  let proteinDays = 0;
  let scCount = 0;
  let rddCount = 0;

  for (const d of dates) {
    const log = logs[d];
    if (!log) continue;

    if (log.mmrAfter > 0 || hasLogActivity(log)) {
      mmrSum += log.mmrAfter || fallbackMmr;
      mmrDays += 1;
    }

    if (stepsHabit) {
      const e = log.entries[stepsHabit.id];
      if (e && e.value !== null && e.value > 0) {
        stepsSum += e.value;
        stepsDays += 1;
      }
    }

    if (proteinHabit) {
      const e = log.entries[proteinHabit.id];
      if (e && e.value !== null && e.value > 0) {
        proteinSum += e.value;
        proteinDays += 1;
      }
    }

    if (gymHabit) {
      const e = log.entries[gymHabit.id];
      const res = evaluateHabitEntry(gymHabit, e);
      if (res.status === 'full' || res.status === 'partial') {
        gymDays += 1;
      }
    }

    if (scHabit) {
      const e = log.entries[scHabit.id];
      if (evaluateHabitEntry(scHabit, e).completed) {
        scCount += 1;
      }
    }

    if (rddHabit) {
      const e = log.entries[rddHabit.id];
      if (evaluateHabitEntry(rddHabit, e).completed) {
        rddCount += 1;
      }
    }
  }

  return {
    avgMmr: mmrDays > 0 ? Math.round(mmrSum / mmrDays) : fallbackMmr,
    gymDays,
    avgSteps: stepsDays > 0 ? Math.round(stepsSum / stepsDays) : 0,
    avgProtein: proteinDays > 0 ? Math.round(proteinSum / proteinDays) : 0,
    scCount,
    rddCount,
  };
}

/**
 * Generates an explicit date-ordered habit streak and completion summary for Drilldown Analytics.
 */
export function computeHabitAnalytics(params: {
  habit: Habit;
  logs: Record<string, DailyLog>;
  todayStr?: string;
}): {
  currentStreak: number;
  bestStreak: number;
  totalCompletions: number;
  totalPartial: number;
  rate30DayPct: number;
  avgValue30Day: number | null;
  avgValueAll: number | null;
} {
  const { habit, logs, todayStr = getTodayStr() } = params;

  const logDates = Object.keys(logs)
    .filter((d) => d <= todayStr)
    .sort();

  let totalCompletions = 0;
  let totalPartial = 0;
  let bestStreak = 0;
  let runningStreak = 0;

  let valueSumAll = 0;
  let valueCountAll = 0;

  const startDate = logDates.length > 0 ? logDates[0] : todayStr;
  const allDates = logDates.length > 0 ? listDatesInclusive(startDate, todayStr) : [];

  for (const d of allDates) {
    const log = logs[d];
    const entry = log?.entries?.[habit.id];
    const res = evaluateHabitEntry(habit, entry);

    if (res.status === 'full') totalCompletions += 1;
    if (res.status === 'partial') totalPartial += 1;

    if (habit.type === 'numeric' && entry?.value !== null && entry?.value !== undefined && entry.value > 0) {
      valueSumAll += entry.value;
      valueCountAll += 1;
    }

    // Streak: full or partial (floor) extends streak; rest preserves; missed breaks (except pending today)
    if (res.status === 'full' || res.status === 'partial') {
      runningStreak += 1;
      if (runningStreak > bestStreak) bestStreak = runningStreak;
    } else if (res.status === 'rest' || log?.isRestDay) {
      // Rest preserves streak
    } else if (d === todayStr && !hasLogActivity(log)) {
      // Pending today doesn't break streak prematurely
    } else {
      runningStreak = 0;
    }
  }

  // 30-day rolling window
  const windowStart = addDays(todayStr, -29);
  const windowDates = listDatesInclusive(windowStart, todayStr);
  let activeWindowDays = 0;
  let windowPoints = 0;
  let valueSum30 = 0;
  let valueCount30 = 0;

  for (const d of windowDates) {
    const log = logs[d];
    const entry = log?.entries?.[habit.id];
    if (!isHabitActiveOnDate(habit, d, entry)) continue;
    if (entry?.skippedRest || log?.isRestDay) continue;
    // Exclude pending today if no activity yet
    if (d === todayStr && !hasLogActivity(log)) continue;

    activeWindowDays += 1;
    const res = evaluateHabitEntry(habit, entry);
    windowPoints += res.points;

    if (habit.type === 'numeric' && entry?.value !== null && entry?.value !== undefined && entry.value > 0) {
      valueSum30 += entry.value;
      valueCount30 += 1;
    }
  }

  const rate30DayPct =
    activeWindowDays > 0 ? Math.round((windowPoints / activeWindowDays) * 100) : 0;

  return {
    currentStreak: runningStreak,
    bestStreak,
    totalCompletions,
    totalPartial,
    rate30DayPct,
    avgValue30Day: valueCount30 > 0 ? Math.round((valueSum30 / valueCount30) * 10) / 10 : null,
    avgValueAll: valueCountAll > 0 ? Math.round((valueSumAll / valueCountAll) * 10) / 10 : null,
  };
}
