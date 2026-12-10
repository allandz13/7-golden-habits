export type HabitType = 'boolean' | 'numeric' | 'note_tick' | 'chain';

export interface Habit {
  id: string;
  title: string;
  type: HabitType;
  target: number | null;
  floor: number | null;
  unit: string;
  subHabits: string[];
  dynamicBonus: boolean;
  archived: boolean;
  archivedAt?: string | null;
  order: number;
  createdAt: string;
  placeholder?: string;
}

export interface HabitLogEntry {
  completed: boolean;
  floorMet: boolean;
  value: number | null;
  subCompleted: string[];
  note: string;
  skippedRest: boolean;
}

export interface DailyLog {
  date: string; // YYYY-MM-DD
  isRestDay: boolean;
  mmrDelta: number;
  mmrAfter: number;
  entries: Record<string, HabitLogEntry>;
}

export interface PhysicalOutputs {
  weightKg: number | null;
  waist: number | null;
  bodyFatPct: number | null;
  bpSys: number | null;
  bpDia: number | null;
  rhr: number | null;
}

export interface SubjectiveState {
  energy: number; // 1-5
  social: number; // 1-5
  purpose: number; // 1-5
  sleep: number; // 1-5
}

export interface TacticalReview {
  biggestWin: string;
  bottleneck: string;
  nextWeekTweak: string;
}

export interface WeeklyTask {
  label: string;
  completed: boolean;
}

export interface WeeklyAutoSummary {
  avgMmr: number;
  gymDays: number;
  avgSteps: number;
  avgProtein: number;
  scCount: number;
  rddCount: number;
}

export interface WeeklyCheckIn {
  weekId: string; // YYYY-Www
  startDate: string; // YYYY-MM-DD (Monday)
  endDate: string; // YYYY-MM-DD (Sunday)
  physical: PhysicalOutputs;
  state: SubjectiveState;
  review: TacticalReview;
  weeklyTasks: WeeklyTask[];
  autoSummary: WeeklyAutoSummary;
  createdAt: string;
}

export interface UserProfile {
  currentMmr: number;
  highestMmr: number;
  currentStreak: number;
  bestStreak: number;
  lastCalculatedDate: string;
  weeklyTaskTemplates: string[];
  waistUnit?: 'cm' | 'in';
}

export type RankId =
  | 'herald'
  | 'guardian'
  | 'crusader'
  | 'archon'
  | 'legend'
  | 'ancient'
  | 'divine'
  | 'immortal';

export interface RankTier {
  id: RankId;
  name: string;
  minMmr: number;
  maxMmr: number | null;
  accentColor: string;
  badgeClass: string;
  description: string;
}

export interface DayScoreBreakdown {
  date: string;
  activeHabitCount: number;
  nonRestHabitCount: number;
  totalPoints: number;
  completionPct: number;
  baseDelta: number;
  dynamicBonus: number;
  multiplierApplied: boolean;
  multiplierFactor: number;
  weeklyCheckInBonus: number;
  isRestDay: boolean;
  hasAnyActivity: boolean;
  isPendingToday: boolean;
  finalDelta: number;
  projectedDelta: number;
  mmrAfter: number;
  streakAfter: number;
}

export type HabitStatusKind = 'full' | 'partial' | 'missed' | 'rest';

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'offline' | 'error';

export type AppTab = 'daily' | 'weekly' | 'checkin' | 'mmr' | 'manage';
