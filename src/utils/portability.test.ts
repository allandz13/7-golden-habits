import { describe, expect, it } from 'vitest';
import { createEmptyEntry, createInitialProfile, createSeedHabits } from '../data/seed';
import { DailyLog } from '../types';
import {
  exportAppBackupJson,
  exportDailyLogsCsv,
  importDailyLogsCsv,
  validateAndParseBackupJson,
} from './portability';

describe('JSON and CSV Portability', () => {
  it('round-trips JSON backup with schema validation', () => {
    const habits = createSeedHabits();
    const profile = createInitialProfile();
    const logs: Record<string, DailyLog> = {
      '2026-12-09': {
        date: '2026-12-09',
        isRestDay: false,
        mmrDelta: 25,
        mmrAfter: 1025,
        entries: {
          steps: { ...createEmptyEntry(), value: 15200, completed: true, floorMet: true },
          rdd: {
            ...createEmptyEntry(),
            completed: true,
            floorMet: true,
            note: 'Tested "quoted", multiline\nnotes!',
          },
        },
      },
    };

    const json = exportAppBackupJson({ profile, habits, logs, weeklyCheckIns: {} });
    const parsed = validateAndParseBackupJson(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.habits).toHaveLength(7);
      expect(parsed.data.logs['2026-12-09'].entries.rdd.note).toContain('multiline');
    }

    const bad = validateAndParseBackupJson('{"habits": "nope"}');
    expect(bad.ok).toBe(false);
  });

  it('round-trips Daily Logs CSV including quoted multiline notes and auto-creates unknown columns', () => {
    const habits = createSeedHabits();
    const profile = createInitialProfile();
    const logs: Record<string, DailyLog> = {
      '2026-12-09': {
        date: '2026-12-09',
        isRestDay: false,
        mmrDelta: 0,
        mmrAfter: 1000,
        entries: {
          steps: { ...createEmptyEntry(), value: 15500, completed: true, floorMet: true },
          supplements: {
            ...createEmptyEntry(),
            subCompleted: ['Creatine', 'Omega-3', 'Vitamin D3'],
            floorMet: true,
          },
          rdd: {
            ...createEmptyEntry(),
            completed: true,
            floorMet: true,
            note: 'Built CSV parser, tested "quotes"\nand newlines',
          },
        },
      },
    };

    const csv = exportDailyLogsCsv({ habits, logs });
    const imported = importDailyLogsCsv({
      csvText: csv,
      currentHabits: habits,
      currentLogs: {},
      weeklyCheckIns: {},
      profile,
    });

    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.importedDays).toBe(1);
      expect(imported.logs['2026-12-09'].entries.steps.value).toBe(15500);
      expect(imported.logs['2026-12-09'].entries.supplements.subCompleted).toHaveLength(3);
      expect(imported.logs['2026-12-09'].entries.rdd.note).toBe(
        'Built CSV parser, tested "quotes"\nand newlines'
      );
    }

    // Also test importing CSV with an unknown habit column
    const customCsv = 'date,steps_val,meditation_done,journal_note,journal_done\n2026-12-08,10000,1,"Clear mind",1';
    const importedCustom = importDailyLogsCsv({
      csvText: customCsv,
      currentHabits: habits,
      currentLogs: {},
      weeklyCheckIns: {},
      profile,
    });
    expect(importedCustom.ok).toBe(true);
    if (importedCustom.ok) {
      expect(importedCustom.createdHabits).toContain('Meditation');
      expect(importedCustom.createdHabits).toContain('Journal');
      expect(importedCustom.logs['2026-12-08'].entries.steps.floorMet).toBe(true);
    }
  });
});
