import { describe, expect, it } from 'vitest';
import { buildSingleHabitEntryMergePayload, sanitizeForFirestore } from './storage';
import { createEmptyEntry } from '../data/seed';
import { DailyLog } from '../types';

describe('Cloud Storage Merge Payload Safety', () => {
  it('includes only the updated habitId in entries so sibling entries from other devices are never overwritten', () => {
    const log: DailyLog = {
      date: '2026-12-12',
      isRestDay: true,
      mmrDelta: 5,
      mmrAfter: 1005,
      entries: {
        steps: { ...createEmptyEntry(), value: 15000, completed: true, floorMet: true },
        protein: { ...createEmptyEntry(), value: 150, completed: true, floorMet: true },
        fasting: { ...createEmptyEntry(), completed: true, floorMet: true },
        gym: { ...createEmptyEntry(), value: 60, completed: true, floorMet: true },
      },
    };

    const payload = buildSingleHabitEntryMergePayload({
      log,
      habitId: 'gym',
      entry: log.entries.gym,
    });

    const entries = payload.entries as Record<string, unknown>;
    expect(Object.keys(entries)).toEqual(['gym']);
    expect('steps' in entries).toBe(false);
    expect('protein' in entries).toBe(false);
    expect('fasting' in entries).toBe(false);
    expect('isRestDay' in payload).toBe(false);
  });

  it('strips undefined values recursively while preserving nulls', () => {
    const cleaned = sanitizeForFirestore({
      a: 1,
      b: null,
      c: undefined,
      nested: { x: 'ok', y: undefined },
    });
    expect(cleaned).toEqual({ a: 1, b: null, nested: { x: 'ok' } });
    expect('c' in cleaned).toBe(false);
  });
});
