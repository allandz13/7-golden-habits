import {
  DailyLog,
  Habit,
  HabitLogEntry,
  HabitType,
  UserProfile,
  WeeklyCheckIn,
} from '../types';
import { createEmptyEntry, createInitialProfile } from '../data/seed';
import { recalculateMmrHistory } from './mmr';

export interface AppBackupPayload {
  version: number;
  app: string;
  exportedAt: string;
  profile: UserProfile;
  habits: Habit[];
  logs: Record<string, DailyLog>;
  weeklyCheckIns: Record<string, WeeklyCheckIn>;
}

export function exportAppBackupJson(params: {
  profile: UserProfile;
  habits: Habit[];
  logs: Record<string, DailyLog>;
  weeklyCheckIns: Record<string, WeeklyCheckIn>;
}): string {
  const payload: AppBackupPayload = {
    version: 1,
    app: '7-golden-habits',
    exportedAt: new Date().toISOString(),
    profile: params.profile,
    habits: params.habits,
    logs: params.logs,
    weeklyCheckIns: params.weeklyCheckIns,
  };
  return JSON.stringify(payload, null, 2);
}

const VALID_TYPES = new Set<HabitType>(['boolean', 'numeric', 'note_tick', 'chain']);

function isValidDateKey(key: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(key);
}

export function validateAndParseBackupJson(rawText: string):
  | { ok: true; data: AppBackupPayload }
  | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax. Please select a valid backup file.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.habits)) {
    return { ok: false, error: 'Invalid backup: missing "habits" array.' };
  }

  const sanitizedHabits: Habit[] = [];
  for (let i = 0; i < obj.habits.length; i++) {
    const h = obj.habits[i] as Partial<Habit> | null;
    if (!h || typeof h !== 'object' || typeof h.id !== 'string' || typeof h.title !== 'string') {
      return { ok: false, error: `Invalid habit at index ${i}: missing id or title.` };
    }
    if (!h.type || !VALID_TYPES.has(h.type)) {
      return { ok: false, error: `Invalid habit type for "${h.title}".` };
    }
    sanitizedHabits.push({
      id: h.id,
      title: h.title,
      type: h.type,
      target: typeof h.target === 'number' ? h.target : null,
      floor: typeof h.floor === 'number' ? h.floor : null,
      unit: typeof h.unit === 'string' ? h.unit : '',
      subHabits: Array.isArray(h.subHabits) ? h.subHabits.map(String) : [],
      dynamicBonus: Boolean(h.dynamicBonus),
      archived: Boolean(h.archived),
      archivedAt: typeof h.archivedAt === 'string' ? h.archivedAt : null,
      order: typeof h.order === 'number' ? h.order : i,
      createdAt: typeof h.createdAt === 'string' ? h.createdAt : '2020-01-01T00:00:00.000Z',
      placeholder: typeof h.placeholder === 'string' ? h.placeholder : undefined,
    });
  }

  if (!obj.logs || typeof obj.logs !== 'object' || Array.isArray(obj.logs)) {
    return { ok: false, error: 'Invalid backup: missing "logs" object.' };
  }

  const sanitizedLogs: Record<string, DailyLog> = {};
  for (const [dateKey, rawLog] of Object.entries(obj.logs as Record<string, unknown>)) {
    if (!isValidDateKey(dateKey) || !rawLog || typeof rawLog !== 'object') {
      return { ok: false, error: `Invalid log entry for key "${dateKey}".` };
    }
    const l = rawLog as Partial<DailyLog>;
    const sanitizedEntries: Record<string, HabitLogEntry> = {};
    if (l.entries && typeof l.entries === 'object') {
      for (const [hid, rawEntry] of Object.entries(l.entries)) {
        if (!rawEntry || typeof rawEntry !== 'object') continue;
        const e = rawEntry as Partial<HabitLogEntry>;
        sanitizedEntries[hid] = {
          completed: Boolean(e.completed),
          floorMet: Boolean(e.floorMet),
          value: typeof e.value === 'number' && Number.isFinite(e.value) ? e.value : null,
          subCompleted: Array.isArray(e.subCompleted) ? e.subCompleted.map(String) : [],
          note: typeof e.note === 'string' ? e.note : '',
          skippedRest: Boolean(e.skippedRest),
        };
      }
    }
    sanitizedLogs[dateKey] = {
      date: dateKey,
      isRestDay: Boolean(l.isRestDay),
      mmrDelta: typeof l.mmrDelta === 'number' ? l.mmrDelta : 0,
      mmrAfter: typeof l.mmrAfter === 'number' ? l.mmrAfter : 1000,
      entries: sanitizedEntries,
    };
  }

  const sanitizedWeekly: Record<string, WeeklyCheckIn> = {};
  if (obj.weeklyCheckIns && typeof obj.weeklyCheckIns === 'object') {
    for (const [weekId, rawW] of Object.entries(obj.weeklyCheckIns as Record<string, unknown>)) {
      if (!rawW || typeof rawW !== 'object') continue;
      const w = rawW as Partial<WeeklyCheckIn>;
      if (!w.startDate || !w.endDate) continue;
      sanitizedWeekly[weekId] = {
        weekId: w.weekId || weekId,
        startDate: w.startDate,
        endDate: w.endDate,
        physical: {
          weightKg: w.physical?.weightKg ?? null,
          waist: w.physical?.waist ?? null,
          bodyFatPct: w.physical?.bodyFatPct ?? null,
          bpSys: w.physical?.bpSys ?? null,
          bpDia: w.physical?.bpDia ?? null,
          rhr: w.physical?.rhr ?? null,
        },
        state: {
          energy: w.state?.energy ?? 3,
          social: w.state?.social ?? 3,
          purpose: w.state?.purpose ?? 3,
          sleep: w.state?.sleep ?? 3,
        },
        review: {
          biggestWin: w.review?.biggestWin ?? '',
          bottleneck: w.review?.bottleneck ?? '',
          nextWeekTweak: w.review?.nextWeekTweak ?? '',
        },
        weeklyTasks: Array.isArray(w.weeklyTasks)
          ? w.weeklyTasks.map((t) => ({
              label: String(t.label ?? ''),
              completed: Boolean(t.completed),
            }))
          : [],
        autoSummary: {
          avgMmr: w.autoSummary?.avgMmr ?? 1000,
          gymDays: w.autoSummary?.gymDays ?? 0,
          avgSteps: w.autoSummary?.avgSteps ?? 0,
          avgProtein: w.autoSummary?.avgProtein ?? 0,
          scCount: w.autoSummary?.scCount ?? 0,
          rddCount: w.autoSummary?.rddCount ?? 0,
        },
        createdAt: w.createdAt || new Date().toISOString(),
      };
    }
  }

  const baseProfile = createInitialProfile();
  const rawProf = (obj.profile || {}) as Partial<UserProfile>;
  const profile: UserProfile = {
    ...baseProfile,
    ...rawProf,
    weeklyTaskTemplates: Array.isArray(rawProf.weeklyTaskTemplates)
      ? rawProf.weeklyTaskTemplates.map(String)
      : baseProfile.weeklyTaskTemplates,
  };

  return {
    ok: true,
    data: {
      version: typeof obj.version === 'number' ? obj.version : 1,
      app: '7-golden-habits',
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      profile,
      habits: sanitizedHabits,
      logs: sanitizedLogs,
      weeklyCheckIns: sanitizedWeekly,
    },
  };
}

export function applyBackupImport(params: {
  mode: 'merge' | 'overwrite';
  incoming: AppBackupPayload;
  currentHabits: Habit[];
  currentLogs: Record<string, DailyLog>;
  currentWeeklyCheckIns: Record<string, WeeklyCheckIn>;
  currentProfile: UserProfile;
}): {
  habits: Habit[];
  logs: Record<string, DailyLog>;
  weeklyCheckIns: Record<string, WeeklyCheckIn>;
  profile: UserProfile;
} {
  const { mode, incoming, currentHabits, currentLogs, currentWeeklyCheckIns, currentProfile } =
    params;

  let mergedHabits: Habit[];
  let mergedLogs: Record<string, DailyLog>;
  let mergedWeekly: Record<string, WeeklyCheckIn>;
  let baseProfile: UserProfile;

  if (mode === 'overwrite') {
    mergedHabits = incoming.habits;
    mergedLogs = incoming.logs;
    mergedWeekly = incoming.weeklyCheckIns;
    baseProfile = incoming.profile;
  } else {
    const habitMap = new Map<string, Habit>();
    for (const h of currentHabits) habitMap.set(h.id, h);
    for (const h of incoming.habits) habitMap.set(h.id, h);
    mergedHabits = Array.from(habitMap.values()).sort((a, b) => a.order - b.order);

    mergedLogs = { ...currentLogs };
    for (const [dateKey, inLog] of Object.entries(incoming.logs)) {
      const existing = mergedLogs[dateKey];
      if (!existing) {
        mergedLogs[dateKey] = inLog;
      } else {
        mergedLogs[dateKey] = {
          ...inLog,
          entries: {
            ...existing.entries,
            ...inLog.entries,
          },
        };
      }
    }

    mergedWeekly = { ...currentWeeklyCheckIns, ...incoming.weeklyCheckIns };
    baseProfile = {
      ...currentProfile,
      ...incoming.profile,
      weeklyTaskTemplates: Array.from(
        new Set([
          ...(currentProfile.weeklyTaskTemplates || []),
          ...(incoming.profile.weeklyTaskTemplates || []),
        ])
      ),
    };
  }

  const recalc = recalculateMmrHistory({
    habits: mergedHabits,
    logs: mergedLogs,
    weeklyCheckIns: mergedWeekly,
    existingProfile: baseProfile,
  });

  return {
    habits: mergedHabits,
    logs: recalc.logs,
    weeklyCheckIns: mergedWeekly,
    profile: recalc.profile,
  };
}

// ==========================================
// CSV Export & Import Utilities
// ==========================================

function csvEscape(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function getHabitCsvKey(habit: Habit): string {
  // Keep clean deterministic key based on habit.id
  return habit.id.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function exportDailyLogsCsv(params: {
  habits: Habit[];
  logs: Record<string, DailyLog>;
}): string {
  const orderedHabits = [...params.habits].sort((a, b) => a.order - b.order);
  const headers: string[] = ['date', 'mmr', 'mmr_delta', 'is_rest_day'];

  for (const h of orderedHabits) {
    const key = getHabitCsvKey(h);
    if (h.type === 'numeric') {
      headers.push(`${key}_val`, `${key}_done`, `${key}_floor`, `${key}_rest`);
    } else if (h.type === 'note_tick') {
      headers.push(`${key}_done`, `${key}_note`, `${key}_rest`);
    } else if (h.type === 'chain') {
      headers.push(`${key}_done`, `${key}_sub`, `${key}_rest`);
    } else {
      headers.push(`${key}_done`, `${key}_rest`);
    }
  }

  const sortedDates = Object.keys(params.logs).sort();
  const rows: string[] = [headers.map(csvEscape).join(',')];

  for (const date of sortedDates) {
    const log = params.logs[date];
    const row: Array<string | number | boolean> = [
      log.date,
      log.mmrAfter,
      log.mmrDelta,
      log.isRestDay ? 1 : 0,
    ];

    for (const h of orderedHabits) {
      const e = log.entries[h.id];
      if (h.type === 'numeric') {
        row.push(
          e?.value ?? '',
          e?.completed ? 1 : 0,
          e?.floorMet ? 1 : 0,
          e?.skippedRest ? 1 : 0
        );
      } else if (h.type === 'note_tick') {
        row.push(e?.completed ? 1 : 0, e?.note ?? '', e?.skippedRest ? 1 : 0);
      } else if (h.type === 'chain') {
        row.push(
          e?.completed ? 1 : 0,
          (e?.subCompleted ?? []).join('; '),
          e?.skippedRest ? 1 : 0
        );
      } else {
        row.push(e?.completed ? 1 : 0, e?.skippedRest ? 1 : 0);
      }
    }
    rows.push(row.map(csvEscape).join(','));
  }

  return rows.join('\n');
}

export function exportWeeklyCheckInsCsv(weeklyCheckIns: Record<string, WeeklyCheckIn>): string {
  const headers = [
    'week_id',
    'start_date',
    'end_date',
    'weight_kg',
    'waist',
    'body_fat_pct',
    'bp_sys',
    'bp_dia',
    'rhr',
    'energy',
    'social',
    'purpose',
    'sleep',
    'biggest_win',
    'bottleneck',
    'next_week_tweak',
    'avg_mmr',
    'gym_days',
    'avg_steps',
    'avg_protein',
    'sc_count',
    'rdd_count',
    'weekly_tasks',
  ];

  const sorted = Object.values(weeklyCheckIns).sort((a, b) =>
    a.weekId.localeCompare(b.weekId)
  );
  const rows: string[] = [headers.map(csvEscape).join(',')];

  for (const w of sorted) {
    const tasksSummary = w.weeklyTasks
      .map((t) => `[${t.completed ? 'x' : ' '}] ${t.label}`)
      .join('; ');
    rows.push(
      [
        w.weekId,
        w.startDate,
        w.endDate,
        w.physical.weightKg ?? '',
        w.physical.waist ?? '',
        w.physical.bodyFatPct ?? '',
        w.physical.bpSys ?? '',
        w.physical.bpDia ?? '',
        w.physical.rhr ?? '',
        w.state.energy,
        w.state.social,
        w.state.purpose,
        w.state.sleep,
        w.review.biggestWin,
        w.review.bottleneck,
        w.review.nextWeekTweak,
        w.autoSummary.avgMmr,
        w.autoSummary.gymDays,
        w.autoSummary.avgSteps,
        w.autoSummary.avgProtein,
        w.autoSummary.scCount,
        w.autoSummary.rddCount,
        tasksSummary,
      ]
        .map(csvEscape)
        .join(',')
    );
  }

  return rows.join('\n');
}

/**
 * Full RFC-4180 compliant CSV parser supporting quoted newlines and escaped double-quotes.
 */
export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, ''); // strip UTF-8 BOM if present

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r') {
        if (text[i + 1] === '\n') i += 1;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else if (ch === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function parseBoolCell(raw: string | undefined): boolean {
  if (!raw) return false;
  const v = raw.trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'yes' || v === 'y' || v === 'x';
}

function parseNumCell(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function normalizeKey(str: string): string {
  return str
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function prettifyTitleFromKey(key: string): string {
  return key
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function importDailyLogsCsv(params: {
  csvText: string;
  currentHabits: Habit[];
  currentLogs: Record<string, DailyLog>;
  weeklyCheckIns: Record<string, WeeklyCheckIn>;
  profile: UserProfile;
}):
  | {
      ok: true;
      habits: Habit[];
      logs: Record<string, DailyLog>;
      profile: UserProfile;
      importedDays: number;
      createdHabits: string[];
    }
  | { ok: false; error: string } {
  const rows = parseCsvRows(params.csvText);
  if (rows.length < 2) {
    return { ok: false, error: 'CSV must contain a header row and at least one data row.' };
  }

  const headers = rows[0].map((h) => h.trim());
  const dateIdx = headers.findIndex((h) => h.toLowerCase() === 'date');
  if (dateIdx === -1) {
    return { ok: false, error: 'CSV is missing a required "date" column.' };
  }

  const restDayIdx = headers.findIndex((h) => normalizeKey(h) === 'is_rest_day');
  const reservedHeaders = new Set(['date', 'mmr', 'mmr_after', 'mmr_delta', 'is_rest_day']);

  // Group habit columns by key prefix
  interface ColGroup {
    key: string;
    valIdx?: number;
    doneIdx?: number;
    floorIdx?: number;
    noteIdx?: number;
    subIdx?: number;
    restIdx?: number;
    bareIdx?: number;
  }

  const colGroups = new Map<string, ColGroup>();
  const ensureGroup = (key: string): ColGroup => {
    const existing = colGroups.get(key);
    if (existing) return existing;
    const g: ColGroup = { key };
    colGroups.set(key, g);
    return g;
  };

  for (let i = 0; i < headers.length; i++) {
    const rawH = headers[i];
    const norm = normalizeKey(rawH);
    if (!norm || reservedHeaders.has(norm)) continue;

    if (norm.endsWith('_val')) {
      ensureGroup(norm.slice(0, -4)).valIdx = i;
    } else if (norm.endsWith('_value')) {
      ensureGroup(norm.slice(0, -6)).valIdx = i;
    } else if (norm.endsWith('_done')) {
      ensureGroup(norm.slice(0, -5)).doneIdx = i;
    } else if (norm.endsWith('_floor')) {
      ensureGroup(norm.slice(0, -6)).floorIdx = i;
    } else if (norm.endsWith('_note')) {
      ensureGroup(norm.slice(0, -5)).noteIdx = i;
    } else if (norm.endsWith('_sub')) {
      ensureGroup(norm.slice(0, -4)).subIdx = i;
    } else if (norm.endsWith('_rest')) {
      ensureGroup(norm.slice(0, -5)).restIdx = i;
    } else {
      ensureGroup(norm).bareIdx = i;
    }
  }

  const nextHabits = [...params.currentHabits];
  const createdHabits: string[] = [];
  const keyToHabit = new Map<string, Habit>();

  for (const [key, grp] of colGroups.entries()) {
    const matched = nextHabits.find(
      (h) =>
        normalizeKey(h.id) === key ||
        normalizeKey(h.title) === key ||
        normalizeKey(getHabitCsvKey(h)) === key
    );

    if (matched) {
      keyToHabit.set(key, matched);
    } else {
      // Infer habit type from CSV columns or data rows
      let inferredType: HabitType = 'boolean';
      if (grp.noteIdx !== undefined) {
        inferredType = 'note_tick';
      } else if (grp.subIdx !== undefined) {
        inferredType = 'chain';
      } else if (grp.valIdx !== undefined || grp.floorIdx !== undefined) {
        inferredType = 'numeric';
      } else if (grp.bareIdx !== undefined) {
        // Inspect sample cells to see if numeric
        const sampleNums = rows
          .slice(1, 10)
          .map((r) => parseNumCell(r[grp.bareIdx!]))
          .filter((n) => n !== null && n > 1);
        if (sampleNums.length > 0) inferredType = 'numeric';
      }

      const subSet = new Set<string>();
      if (inferredType === 'chain' && grp.subIdx !== undefined) {
        for (let r = 1; r < rows.length; r++) {
          const cell = rows[r][grp.subIdx] || '';
          cell
            .split(';')
            .map((s) => s.trim())
            .filter(Boolean)
            .forEach((s) => subSet.add(s));
        }
      }

      let maxSample = 0;
      if (inferredType === 'numeric') {
        const idx = grp.valIdx ?? grp.bareIdx;
        if (idx !== undefined) {
          for (let r = 1; r < rows.length; r++) {
            const v = parseNumCell(rows[r][idx]);
            if (v !== null && v > maxSample) maxSample = v;
          }
        }
      }

      const title = prettifyTitleFromKey(key) || key;
      const newHabit: Habit = {
        id: key,
        title,
        type: inferredType,
        target: inferredType === 'numeric' ? (maxSample > 0 ? maxSample : 100) : null,
        floor: null,
        unit: '',
        subHabits: Array.from(subSet),
        dynamicBonus: inferredType === 'note_tick',
        archived: false,
        archivedAt: null,
        order: nextHabits.length,
        createdAt: '2020-01-01T00:00:00.000Z',
      };
      nextHabits.push(newHabit);
      keyToHabit.set(key, newHabit);
      createdHabits.push(title);
    }
  }

  const nextLogs: Record<string, DailyLog> = { ...params.currentLogs };
  let importedDays = 0;

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const rawDate = (row[dateIdx] || '').trim();
    if (!isValidDateKey(rawDate)) continue;

    const existing = nextLogs[rawDate];
    const entries: Record<string, HabitLogEntry> = existing ? { ...existing.entries } : {};

    for (const [key, grp] of colGroups.entries()) {
      const habit = keyToHabit.get(key);
      if (!habit) continue;

      const entry: HabitLogEntry = entries[habit.id]
        ? { ...entries[habit.id] }
        : createEmptyEntry();

      if (grp.restIdx !== undefined) {
        entry.skippedRest = parseBoolCell(row[grp.restIdx]);
      }

      if (habit.type === 'numeric') {
        const valCell =
          grp.valIdx !== undefined ? row[grp.valIdx] : grp.bareIdx !== undefined ? row[grp.bareIdx] : undefined;
        const val = parseNumCell(valCell);
        if (val !== null) {
          entry.value = val;
        }
        const explicitDone = grp.doneIdx !== undefined ? parseBoolCell(row[grp.doneIdx]) : false;
        const explicitFloor = grp.floorIdx !== undefined ? parseBoolCell(row[grp.floorIdx]) : false;

        if (habit.target && habit.target > 0 && entry.value !== null) {
          entry.completed = entry.value >= habit.target;
          entry.floorMet =
            entry.completed ||
            (habit.floor !== null && habit.floor > 0 && entry.value >= habit.floor);
        } else {
          entry.completed = explicitDone || (entry.value !== null && entry.value > 0);
          entry.floorMet = explicitFloor || entry.completed;
        }
      } else if (habit.type === 'note_tick') {
        if (grp.noteIdx !== undefined) {
          entry.note = (row[grp.noteIdx] || '').trim();
        }
        const doneCell =
          grp.doneIdx !== undefined ? row[grp.doneIdx] : grp.bareIdx !== undefined ? row[grp.bareIdx] : undefined;
        entry.completed = parseBoolCell(doneCell);
        entry.floorMet = entry.completed;
      } else if (habit.type === 'chain') {
        if (grp.subIdx !== undefined) {
          const list = (row[grp.subIdx] || '')
            .split(';')
            .map((s) => s.trim())
            .filter(Boolean);
          entry.subCompleted = list;
        }
        const total = habit.subHabits.length;
        if (total > 0) {
          const doneCount = entry.subCompleted.filter((s) => habit.subHabits.includes(s)).length;
          entry.completed = doneCount >= total;
          entry.floorMet = doneCount / total >= 0.5;
        } else {
          const doneCell = grp.doneIdx !== undefined ? row[grp.doneIdx] : undefined;
          entry.completed = parseBoolCell(doneCell);
          entry.floorMet = entry.completed;
        }
      } else {
        const doneCell =
          grp.doneIdx !== undefined ? row[grp.doneIdx] : grp.bareIdx !== undefined ? row[grp.bareIdx] : undefined;
        entry.completed = parseBoolCell(doneCell);
        entry.floorMet = entry.completed;
      }

      entries[habit.id] = entry;
    }

    nextLogs[rawDate] = {
      date: rawDate,
      isRestDay: restDayIdx !== -1 ? parseBoolCell(row[restDayIdx]) : existing?.isRestDay ?? false,
      mmrDelta: 0,
      mmrAfter: 1000,
      entries,
    };
    importedDays += 1;
  }

  if (importedDays === 0) {
    return {
      ok: false,
      error: 'No valid YYYY-MM-DD date rows found in the CSV file.',
    };
  }

  const recalc = recalculateMmrHistory({
    habits: nextHabits,
    logs: nextLogs,
    weeklyCheckIns: params.weeklyCheckIns,
    existingProfile: params.profile,
  });

  return {
    ok: true,
    habits: nextHabits,
    logs: recalc.logs,
    profile: recalc.profile,
    importedDays,
    createdHabits,
  };
}
