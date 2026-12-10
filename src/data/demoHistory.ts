import { DailyLog, Habit, UserProfile, WeeklyCheckIn } from '../types';
import { addDays, getISOWeekId, getTodayStr, getWeekRange } from '../utils/date';
import { computeWeeklyAutoSummary, recalculateMmrHistory } from '../utils/mmr';
import { createEmptyEntry, createInitialProfile, createSeedHabits } from './seed';

/**
 * Generates an optional 21-day sample mission history (plus 3 Weekly Check-Ins)
 * when the user clicks "Load Demo Data" in Settings.
 */
export function buildDemoDataset(): {
  habits: Habit[];
  logs: Record<string, DailyLog>;
  weeklyCheckIns: Record<string, WeeklyCheckIn>;
  profile: UserProfile;
} {
  const habits = createSeedHabits();
  const today = getTodayStr();
  const logs: Record<string, DailyLog> = {};

  const scNotes = [
    'Coffee walk with Sam',
    'Called Mom & caught up',
    'Dinner with college crew',
    'Pair session with Elena',
    'Gym partner workout & shake',
    'Sunday brunch with family',
  ];
  const rddNotes = [
    'Prototyped PWA offline sync',
    'Read Systems Performance ch. 4',
    'Benchmarked Recharts dual-axis layout',
    'Explored Firestore local cache patterns',
    'Built TypeScript CSV RFC-4180 parser',
    'Refactored MMR timeline recalculation',
  ];

  for (let offset = 21; offset >= 1; offset--) {
    const d = addDays(today, -offset);
    const mod = offset % 7;

    if (mod === 0) {
      // Rest day once per week
      logs[d] = {
        date: d,
        isRestDay: true,
        mmrDelta: 0,
        mmrAfter: 1000,
        entries: {
          steps: { ...createEmptyEntry(), value: 8200, floorMet: true },
          fasting: { ...createEmptyEntry(), completed: true, floorMet: true },
        },
      };
      continue;
    }

    const isLowerDay = offset === 18 || offset === 11;
    const isStrongDay = offset <= 7 || mod === 2 || mod === 3 || mod === 5;

    const stepsVal = isLowerDay ? 6200 : isStrongDay ? 15400 + (offset % 4) * 450 : 9800;
    const gymVal = isLowerDay ? 0 : isStrongDay ? 65 : 35;
    const proteinVal = isLowerDay ? 105 : isStrongDay ? 158 : 122;

    logs[d] = {
      date: d,
      isRestDay: false,
      mmrDelta: 0,
      mmrAfter: 1000,
      entries: {
        steps: {
          ...createEmptyEntry(),
          value: stepsVal,
          completed: stepsVal >= 15000,
          floorMet: stepsVal >= 7500,
        },
        gym: {
          ...createEmptyEntry(),
          value: gymVal,
          completed: gymVal >= 60,
          floorMet: gymVal >= 30,
        },
        fasting: {
          ...createEmptyEntry(),
          completed: !isLowerDay,
          floorMet: !isLowerDay,
        },
        protein: {
          ...createEmptyEntry(),
          value: proteinVal,
          completed: proteinVal >= 150,
          floorMet: proteinVal >= 110,
        },
        supplements: {
          ...createEmptyEntry(),
          subCompleted: isLowerDay
            ? ['Creatine', 'Omega-3']
            : isStrongDay
            ? ['Creatine', 'Omega-3', 'Vitamin D3', 'Magnesium', 'Multivitamin']
            : ['Creatine', 'Omega-3', 'Vitamin D3'],
          completed: isStrongDay,
          floorMet: !isLowerDay,
        },
        social_connection: {
          ...createEmptyEntry(),
          completed: isStrongDay || offset % 2 === 0,
          floorMet: isStrongDay || offset % 2 === 0,
          note: scNotes[offset % scNotes.length],
        },
        rdd: {
          ...createEmptyEntry(),
          completed: !isLowerDay,
          floorMet: !isLowerDay,
          note: rddNotes[offset % rddNotes.length],
        },
      },
    };
  }

  // Build 3 completed weekly check-ins for the last 3 past weeks
  const rawWeekly: Record<string, WeeklyCheckIn> = {};
  const baseProfile = createInitialProfile();

  const initialCalc = recalculateMmrHistory({
    habits,
    logs,
    weeklyCheckIns: {},
    existingProfile: baseProfile,
    todayStr: today,
  });

  const weekOffsets = [-21, -14, -7];
  weekOffsets.forEach((dayOff, idx) => {
    const sampleDate = addDays(today, dayOff);
    const weekId = getISOWeekId(sampleDate);
    const { startDate, endDate } = getWeekRange(weekId);
    if (endDate >= today) return;

    const autoSummary = computeWeeklyAutoSummary({
      weekId,
      habits,
      logs: initialCalc.logs,
      fallbackMmr: 1000,
    });

    rawWeekly[weekId] = {
      weekId,
      startDate,
      endDate,
      physical: {
        weightKg: Number((80.4 - idx * 0.6).toFixed(1)),
        waist: Number((85.5 - idx * 0.7).toFixed(1)),
        bodyFatPct: Number((17.2 - idx * 0.4).toFixed(1)),
        bpSys: 122 - idx * 2,
        bpDia: 79 - idx,
        rhr: 63 - idx * 2,
      },
      state: {
        energy: Math.min(5, 3 + idx),
        social: Math.min(5, 3 + (idx > 0 ? 1 : 0)),
        purpose: Math.min(5, 4 + (idx > 1 ? 1 : 0)),
        sleep: Math.min(5, 3 + idx),
      },
      review: {
        biggestWin:
          idx === 2
            ? 'Triggered 1.25x Double Down streak & hit every gym floor'
            : 'Locked in morning steps before noon',
        bottleneck: idx === 0 ? 'Late dinner broke fasting window twice' : 'Afternoon screen drift',
        nextWeekTweak: 'Pre-plan SC & RDD missions every evening at 9 PM',
      },
      weeklyTasks: [
        { label: 'Weekly meal / protein prep', completed: true },
        { label: 'Review finances & schedule', completed: idx > 0 },
        { label: 'Pre-plan Social & RDD missions for next week', completed: true },
      ],
      autoSummary,
      createdAt: `${endDate}T20:00:00.000Z`,
    };
  });

  const finalCalc = recalculateMmrHistory({
    habits,
    logs,
    weeklyCheckIns: rawWeekly,
    existingProfile: baseProfile,
    todayStr: today,
  });

  // Refresh autoSummary with final MMR numbers
  for (const wId of Object.keys(rawWeekly)) {
    rawWeekly[wId].autoSummary = computeWeeklyAutoSummary({
      weekId: wId,
      habits,
      logs: finalCalc.logs,
      fallbackMmr: 1000,
    });
  }

  return {
    habits,
    logs: finalCalc.logs,
    weeklyCheckIns: rawWeekly,
    profile: finalCalc.profile,
  };
}
