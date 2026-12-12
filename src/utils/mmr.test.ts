import { describe, expect, it } from 'vitest';
import {
  computeWeeklyAutoSummary,
  evaluateHabitEntry,
  getRankForMmr,
  getRestDayUsedInWeek,
  migrateLogsForHabitUpdate,
  recalculateMmrHistory,
} from './mmr';
import { sanitizeForFirestore } from '../services/storage';
import { createEmptyEntry, createSeedHabits } from '../data/seed';
import { DailyLog, Habit, WeeklyCheckIn } from '../types';

describe('MMR Calculation & Rank System', () => {
  it('maps MMR to exact Dota-inspired rank tiers', () => {
    expect(getRankForMmr(0).current.id).toBe('herald');
    expect(getRankForMmr(799).current.id).toBe('herald');
    expect(getRankForMmr(800).current.id).toBe('guardian');
    expect(getRankForMmr(999).current.id).toBe('guardian');
    expect(getRankForMmr(1000).current.id).toBe('crusader');
    expect(getRankForMmr(1299).current.id).toBe('crusader');
    expect(getRankForMmr(1300).current.id).toBe('archon');
    expect(getRankForMmr(1600).current.id).toBe('legend');
    expect(getRankForMmr(1900).current.id).toBe('ancient');
    expect(getRankForMmr(2200).current.id).toBe('divine');
    expect(getRankForMmr(2500).current.id).toBe('immortal');
    expect(getRankForMmr(3200).next).toBeNull();
  });

  it('evaluates numeric MVF floor vs target and chain >=50% vs 100%', () => {
    const habits = createSeedHabits();
    const steps = habits.find((h) => h.id === 'steps')!;
    const supp = habits.find((h) => h.id === 'supplements')!;

    expect(evaluateHabitEntry(steps, { ...createEmptyEntry(), value: 7499 }).points).toBe(0);
    expect(evaluateHabitEntry(steps, { ...createEmptyEntry(), value: 7500 }).points).toBe(0.5);
    expect(evaluateHabitEntry(steps, { ...createEmptyEntry(), value: 14999 }).points).toBe(0.5);
    expect(evaluateHabitEntry(steps, { ...createEmptyEntry(), value: 15000 }).points).toBe(1);

    // 5 sub-habits: 2/5 = 40% (0), 3/5 = 60% (0.5), 5/5 = 100% (1)
    expect(
      evaluateHabitEntry(supp, {
        ...createEmptyEntry(),
        subCompleted: ['Creatine', 'Omega-3'],
      }).points
    ).toBe(0);
    expect(
      evaluateHabitEntry(supp, {
        ...createEmptyEntry(),
        subCompleted: ['Creatine', 'Omega-3', 'Vitamin D3'],
      }).points
    ).toBe(0.5);
    expect(
      evaluateHabitEntry(supp, {
        ...createEmptyEntry(),
        subCompleted: supp.subHabits,
      }).points
    ).toBe(1);
  });

  it('computes dynamic mission bonus (+3 each, capped at +6) and 1.25x streak multiplier on day 5+', () => {
    const habits = createSeedHabits();
    const fullDay = (): DailyLog['entries'] => ({
      steps: { ...createEmptyEntry(), value: 15000, completed: true, floorMet: true },
      gym: { ...createEmptyEntry(), value: 60, completed: true, floorMet: true },
      fasting: { ...createEmptyEntry(), completed: true, floorMet: true },
      protein: { ...createEmptyEntry(), value: 150, completed: true, floorMet: true },
      supplements: {
        ...createEmptyEntry(),
        subCompleted: ['Creatine', 'Omega-3', 'Vitamin D3', 'Magnesium', 'Multivitamin'],
        completed: true,
        floorMet: true,
      },
      social_connection: {
        ...createEmptyEntry(),
        completed: true,
        floorMet: true,
        note: 'Coffee with Alex',
      },
      rdd: {
        ...createEmptyEntry(),
        completed: true,
        floorMet: true,
        note: 'Built MMR engine',
      },
    });

    const logs: Record<string, DailyLog> = {
      '2026-12-01': { date: '2026-12-01', isRestDay: false, mmrDelta: 0, mmrAfter: 1000, entries: fullDay() },
      '2026-12-02': { date: '2026-12-02', isRestDay: false, mmrDelta: 0, mmrAfter: 1000, entries: fullDay() },
      '2026-12-03': { date: '2026-12-03', isRestDay: false, mmrDelta: 0, mmrAfter: 1000, entries: fullDay() },
      '2026-12-04': { date: '2026-12-04', isRestDay: false, mmrDelta: 0, mmrAfter: 1000, entries: fullDay() },
      '2026-12-05': { date: '2026-12-05', isRestDay: false, mmrDelta: 0, mmrAfter: 1000, entries: fullDay() },
    };

    const result = recalculateMmrHistory({
      habits,
      logs,
      weeklyCheckIns: {},
      todayStr: '2026-12-05',
    });

    // Days 1-4: 100% (+25) + 2 dynamic missions (+6) = +31 MMR/day
    expect(result.logs['2026-12-01'].mmrDelta).toBe(31);
    expect(result.logs['2026-12-04'].mmrAfter).toBe(1000 + 31 * 4);
    // Day 5 triggers 1.25x Double Down multiplier: round(31 * 1.25) = 39
    expect(result.breakdowns['2026-12-05'].multiplierApplied).toBe(true);
    expect(result.logs['2026-12-05'].mmrDelta).toBe(39);
    expect(result.profile.currentMmr).toBe(1000 + 31 * 4 + 39);
    expect(result.profile.currentStreak).toBe(5);
  });

  it('caps dynamic mission bonus at +6 even with 3+ note_tick habits', () => {
    const habits: Habit[] = [
      ...createSeedHabits(),
      {
        id: 'journal',
        title: 'Journal',
        type: 'note_tick',
        target: null,
        floor: null,
        unit: '',
        subHabits: [],
        dynamicBonus: true,
        archived: false,
        order: 7,
        createdAt: '2020-01-01T00:00:00.000Z',
      },
    ];
    const logs: Record<string, DailyLog> = {
      '2026-12-01': {
        date: '2026-12-01',
        isRestDay: false,
        mmrDelta: 0,
        mmrAfter: 1000,
        entries: {
          steps: { ...createEmptyEntry(), value: 15000 },
          gym: { ...createEmptyEntry(), value: 60 },
          fasting: { ...createEmptyEntry(), completed: true },
          protein: { ...createEmptyEntry(), value: 150 },
          supplements: {
            ...createEmptyEntry(),
            subCompleted: ['Creatine', 'Omega-3', 'Vitamin D3', 'Magnesium', 'Multivitamin'],
          },
          social_connection: { ...createEmptyEntry(), completed: true, note: 'Lunch' },
          rdd: { ...createEmptyEntry(), completed: true, note: 'Reading' },
          journal: { ...createEmptyEntry(), completed: true, note: 'Reflected' },
        },
      },
    };
    const res = recalculateMmrHistory({
      habits,
      logs,
      weeklyCheckIns: {},
      todayStr: '2026-12-02',
    });
    expect(res.breakdowns['2026-12-01'].dynamicBonus).toBe(6);
    expect(res.logs['2026-12-01'].mmrDelta).toBe(31);
  });

  it('protects Rest Day from negative MMR and preserves streak, and enforces per-habit skippedRest', () => {
    const habits = createSeedHabits();
    const logs: Record<string, DailyLog> = {
      '2026-12-01': {
        date: '2026-12-01',
        isRestDay: false,
        mmrDelta: 0,
        mmrAfter: 1000,
        entries: {
          steps: { ...createEmptyEntry(), value: 15000 },
          gym: { ...createEmptyEntry(), skippedRest: true }, // excluded from denominator -> 6 habits left
          fasting: { ...createEmptyEntry(), completed: true },
          protein: { ...createEmptyEntry(), value: 150 },
          supplements: {
            ...createEmptyEntry(),
            subCompleted: ['Creatine', 'Omega-3', 'Vitamin D3', 'Magnesium', 'Multivitamin'],
          },
          social_connection: { ...createEmptyEntry(), completed: true, note: 'Call' },
          rdd: { ...createEmptyEntry(), completed: true, note: 'Study' },
        },
      },
      '2026-12-02': {
        date: '2026-12-02',
        isRestDay: true, // Full rest day with 0 completions
        mmrDelta: 0,
        mmrAfter: 1000,
        entries: {},
      },
    };

    const res = recalculateMmrHistory({
      habits,
      logs,
      weeklyCheckIns: {},
      todayStr: '2026-12-03',
    });

    // Day 1: 6/6 non-rest habits = 100% -> +25 +6 = +31
    expect(res.breakdowns['2026-12-01'].nonRestHabitCount).toBe(6);
    expect(res.logs['2026-12-01'].mmrDelta).toBe(31);
    // Day 2: Rest Day -> 0 delta, streak preserved at 1
    expect(res.logs['2026-12-02'].mmrDelta).toBe(0);
    expect(res.profile.currentStreak).toBe(1);
    expect(getRestDayUsedInWeek('2026-12-04', res.logs)).toBe('2026-12-02');
    // Day 3 (missed past day with no log): -25 MMR, streak 0
    expect(res.logs['2026-12-03']).toBeUndefined(); // todayStr is pending when untouched
  });

  it('retroactively recalculates MMR forward when past date is edited and applies Weekly Check-In +10 bonus', () => {
    const habits = createSeedHabits();
    const checkIn: WeeklyCheckIn = {
      weekId: '2026-W49',
      startDate: '2026-11-30',
      endDate: '2026-12-06',
      physical: { weightKg: 78, waist: 84, bodyFatPct: 16, bpSys: 118, bpDia: 76, rhr: 58 },
      state: { energy: 4, social: 4, purpose: 5, sleep: 4 },
      review: { biggestWin: 'Hit gym', bottleneck: 'Late nights', nextWeekTweak: 'Sleep 10pm' },
      weeklyTasks: [],
      autoSummary: { avgMmr: 1000, gymDays: 3, avgSteps: 10000, avgProtein: 140, scCount: 3, rddCount: 4 },
      createdAt: '2026-12-06T18:00:00.000Z',
    };

    const logs: Record<string, DailyLog> = {
      '2026-12-05': {
        date: '2026-12-05',
        isRestDay: false,
        mmrDelta: 0,
        mmrAfter: 1000,
        entries: {
          steps: { ...createEmptyEntry(), value: 15000 },
          gym: { ...createEmptyEntry(), value: 60 },
          fasting: { ...createEmptyEntry(), completed: true },
          protein: { ...createEmptyEntry(), value: 150 },
        },
      },
      '2026-12-06': {
        date: '2026-12-06',
        isRestDay: false,
        mmrDelta: 0,
        mmrAfter: 1000,
        entries: {
          steps: { ...createEmptyEntry(), value: 15000 },
          gym: { ...createEmptyEntry(), value: 60 },
          fasting: { ...createEmptyEntry(), completed: true },
          protein: { ...createEmptyEntry(), value: 150 },
          supplements: {
            ...createEmptyEntry(),
            subCompleted: ['Creatine', 'Omega-3', 'Vitamin D3', 'Magnesium', 'Multivitamin'],
          },
          social_connection: { ...createEmptyEntry(), completed: true, note: 'Dinner' },
          rdd: { ...createEmptyEntry(), completed: true, note: 'Architecture' },
        },
      },
    };

    const res = recalculateMmrHistory({
      habits,
      logs,
      weeklyCheckIns: { '2026-W49': checkIn },
      todayStr: '2026-12-07',
    });

    // Dec 5: 4/7 = 57.14% -> +5 MMR -> 1005
    expect(res.logs['2026-12-05'].mmrDelta).toBe(5);
    expect(res.logs['2026-12-05'].mmrAfter).toBe(1005);
    // Dec 6: 100% (+25) + dynamic (+6) + weekly check-in (+10) = +41 -> 1046
    expect(res.logs['2026-12-06'].mmrDelta).toBe(41);
    expect(res.logs['2026-12-06'].mmrAfter).toBe(1046);

    const auto = computeWeeklyAutoSummary({
      weekId: '2026-W49',
      habits,
      logs: res.logs,
      fallbackMmr: 1000,
    });
    expect(auto.gymDays).toBe(2);
    expect(auto.avgSteps).toBe(15000);
    expect(auto.scCount).toBe(1);
    expect(auto.rddCount).toBe(1);
  });

  it('migrates sub-habit renames across all historical logs without splitting the habit', () => {
    const habits = createSeedHabits();
    const supp = habits.find((h) => h.id === 'supplements')!;
    const updatedSupp: Habit = {
      ...supp,
      title: 'Daily Stack',
      subHabits: ['Creatine 5g', 'Fish Oil', 'Vitamin D3', 'Magnesium', 'Multivitamin'],
    };
    const nextHabits = habits.map((h) => (h.id === 'supplements' ? updatedSupp : h));

    const logs: Record<string, DailyLog> = {
      '2026-12-08': {
        date: '2026-12-08',
        isRestDay: false,
        mmrDelta: 0,
        mmrAfter: 1000,
        entries: {
          supplements: {
            ...createEmptyEntry(),
            subCompleted: ['Creatine', 'Omega-3', 'Vitamin D3', 'Magnesium', 'Multivitamin'],
            completed: true,
            floorMet: true,
          },
        },
      },
      '2026-12-09': {
        date: '2026-12-09',
        isRestDay: false,
        mmrDelta: 0,
        mmrAfter: 1000,
        entries: {
          supplements: {
            ...createEmptyEntry(),
            subCompleted: ['Creatine', 'Omega-3'],
            completed: false,
            floorMet: false,
          },
        },
      },
    };

    const migrated = migrateLogsForHabitUpdate({
      updatedHabit: updatedSupp,
      logs,
      subHabitRenames: {
        Creatine: 'Creatine 5g',
        'Omega-3': 'Fish Oil',
      },
    });

    expect(migrated.changedDates).toEqual(['2026-12-08', '2026-12-09']);
    expect(migrated.logs['2026-12-08'].entries.supplements.subCompleted).toEqual([
      'Creatine 5g',
      'Fish Oil',
      'Vitamin D3',
      'Magnesium',
      'Multivitamin',
    ]);
    expect(migrated.logs['2026-12-08'].entries.supplements.completed).toBe(true);
    expect(migrated.logs['2026-12-09'].entries.supplements.subCompleted).toEqual([
      'Creatine 5g',
      'Fish Oil',
    ]);
    expect(evaluateHabitEntry(updatedSupp, migrated.logs['2026-12-08'].entries.supplements).points).toBe(1);
    expect(nextHabits.filter((h) => h.id === 'supplements')).toHaveLength(1);
  });

  it('re-evaluates historical numeric logs when target/floor is edited and strips undefined for Firestore', () => {
    const habits = createSeedHabits();
    const steps = habits.find((h) => h.id === 'steps')!;
    const updatedSteps: Habit = {
      ...steps,
      title: 'Daily Walk',
      target: 10000,
      floor: 5000,
    };
    const nextHabits = habits.map((h) => (h.id === 'steps' ? updatedSteps : h));

    const logs: Record<string, DailyLog> = {
      '2026-12-09': {
        date: '2026-12-09',
        isRestDay: false,
        mmrDelta: 0,
        mmrAfter: 1000,
        entries: {
          steps: {
            ...createEmptyEntry(),
            value: 10500,
            completed: false,
            floorMet: true,
          },
        },
      },
    };

    const migrated = migrateLogsForHabitUpdate({
      updatedHabit: updatedSteps,
      logs,
    });
    expect(migrated.changedDates).toEqual(['2026-12-09']);
    expect(migrated.logs['2026-12-09'].entries.steps.completed).toBe(true);

    const recalc = recalculateMmrHistory({
      habits: nextHabits,
      logs: migrated.logs,
      weeklyCheckIns: {},
      todayStr: '2026-12-10',
    });
    expect(recalc.logs['2026-12-09'].entries.steps.completed).toBe(true);

    const sanitized = sanitizeForFirestore({
      ...updatedSteps,
      placeholder: undefined,
      nested: { keepNull: null, dropMe: undefined },
    });
    expect('placeholder' in sanitized).toBe(false);
    expect(sanitized.nested).toEqual({ keepNull: null });
  });
});
