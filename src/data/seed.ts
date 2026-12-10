import { Habit, HabitLogEntry, UserProfile } from '../types';
import { getTodayStr } from '../utils/date';

export const STARTING_MMR = 1000;

export const DEFAULT_WEEKLY_TASK_TEMPLATES: string[] = [
  'Weekly meal / protein prep',
  'Review finances & schedule',
  'Pre-plan Social & RDD missions for next week',
];

export function createSeedHabits(): Habit[] {
  // Use a baseline createdAt so newly onboarded users can also backfill recent past days cleanly
  const baselineDate = '2020-01-01T00:00:00.000Z';
  return [
    {
      id: 'steps',
      title: 'Steps',
      type: 'numeric',
      target: 15000,
      floor: 7500,
      unit: 'steps',
      subHabits: [],
      dynamicBonus: false,
      archived: false,
      archivedAt: null,
      order: 0,
      createdAt: baselineDate,
    },
    {
      id: 'gym',
      title: 'Gym',
      type: 'numeric',
      target: 60,
      floor: 30,
      unit: 'mins',
      subHabits: [],
      dynamicBonus: false,
      archived: false,
      archivedAt: null,
      order: 1,
      createdAt: baselineDate,
    },
    {
      id: 'fasting',
      title: 'Fasting (2pm – 8am)',
      type: 'boolean',
      target: null,
      floor: null,
      unit: '',
      subHabits: [],
      dynamicBonus: false,
      archived: false,
      archivedAt: null,
      order: 2,
      createdAt: baselineDate,
    },
    {
      id: 'protein',
      title: 'Protein',
      type: 'numeric',
      target: 150,
      floor: 110,
      unit: 'g',
      subHabits: [],
      dynamicBonus: false,
      archived: false,
      archivedAt: null,
      order: 3,
      createdAt: baselineDate,
    },
    {
      id: 'supplements',
      title: 'Supplements',
      type: 'chain',
      target: null,
      floor: null,
      unit: '',
      subHabits: ['Creatine', 'Omega-3', 'Vitamin D3', 'Magnesium', 'Multivitamin'],
      dynamicBonus: false,
      archived: false,
      archivedAt: null,
      order: 4,
      createdAt: baselineDate,
    },
    {
      id: 'social_connection',
      title: 'Social Connection [SC]',
      type: 'note_tick',
      target: null,
      floor: null,
      unit: '',
      subHabits: [],
      dynamicBonus: true,
      archived: false,
      archivedAt: null,
      order: 5,
      createdAt: baselineDate,
      placeholder: 'Who are you reaching out to or meeting today?',
    },
    {
      id: 'rdd',
      title: 'RDD [Research, Discovery & Dev]',
      type: 'note_tick',
      target: null,
      floor: null,
      unit: '',
      subHabits: [],
      dynamicBonus: true,
      archived: false,
      archivedAt: null,
      order: 6,
      createdAt: baselineDate,
      placeholder: 'What are you exploring, building, or learning today?',
    },
  ];
}

export function createInitialProfile(): UserProfile {
  return {
    currentMmr: STARTING_MMR,
    highestMmr: STARTING_MMR,
    currentStreak: 0,
    bestStreak: 0,
    lastCalculatedDate: getTodayStr(),
    weeklyTaskTemplates: [...DEFAULT_WEEKLY_TASK_TEMPLATES],
    waistUnit: 'cm',
  };
}

export function createEmptyEntry(): HabitLogEntry {
  return {
    completed: false,
    floorMet: false,
    value: null,
    subCompleted: [],
    note: '',
    skippedRest: false,
  };
}
