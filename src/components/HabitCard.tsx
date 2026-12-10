import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Moon,
  Sparkles,
} from 'lucide-react';
import { Habit, HabitLogEntry } from '../types';
import { createEmptyEntry } from '../data/seed';
import { evaluateHabitEntry } from '../utils/mmr';
import { useApp } from '../context/AppContext';

interface HabitCardProps {
  habit: Habit;
  dateStr: string;
  entry?: HabitLogEntry;
  dayIsRestDay: boolean;
}

function getQuickAddIncrements(habit: Habit): number[] {
  const titleLower = habit.title.toLowerCase();
  const unitLower = habit.unit.toLowerCase();
  if (unitLower.includes('step') || titleLower.includes('step')) {
    return [1000, 2500, 5000];
  }
  if (unitLower.includes('min') || titleLower.includes('gym')) {
    return [15, 30, 60];
  }
  if (unitLower === 'g' || titleLower.includes('protein')) {
    return [25, 40, 50];
  }
  const t = habit.target ?? 100;
  if (t <= 10) return [1, 2, 5];
  if (t <= 60) return [5, 10, 20];
  if (t <= 250) return [10, 25, 50];
  const step1 = Math.max(1, Math.round((t * 0.1) / 10) * 10);
  const step2 = Math.max(1, Math.round((t * 0.25) / 10) * 10);
  const step3 = Math.max(1, Math.round((t * 0.5) / 10) * 10);
  return Array.from(new Set([step1, step2, step3]));
}

export const HabitCard: React.FC<HabitCardProps> = ({
  habit,
  dateStr,
  entry,
  dayIsRestDay,
}) => {
  const { updateHabitEntry, toggleHabitRest, openHabitDrilldown } = useApp();
  const [chainExpanded, setChainExpanded] = useState(true);

  const safeEntry = entry ?? createEmptyEntry();
  const evalResult = useMemo(() => evaluateHabitEntry(habit, safeEntry), [habit, safeEntry]);

  const isRest = safeEntry.skippedRest;
  const isFull = evalResult.status === 'full';
  const isPartial = evalResult.status === 'partial';

  const cardBorder = isRest
    ? 'border-sky-500/35 bg-[#121822]'
    : isFull
    ? 'border-emerald-500/40 bg-[#131C1B]/90'
    : isPartial
    ? 'border-amber-500/40 bg-[#1B1813]/85'
    : 'border-white/[0.07] bg-[#151A23]';

  const quickAdds = useMemo(() => getQuickAddIncrements(habit), [habit]);

  const handleNumericChange = (raw: string) => {
    if (raw.trim() === '') {
      updateHabitEntry(dateStr, habit.id, (prev) => ({ ...prev, value: null }));
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    updateHabitEntry(dateStr, habit.id, (prev) => ({
      ...prev,
      skippedRest: false,
      value: parsed,
    }));
  };

  const handleQuickAdd = (delta: number) => {
    updateHabitEntry(dateStr, habit.id, (prev) => ({
      ...prev,
      skippedRest: false,
      value: Math.max(0, (prev.value ?? 0) + delta),
    }));
  };

  const handleBooleanToggle = () => {
    updateHabitEntry(dateStr, habit.id, (prev) => ({
      ...prev,
      skippedRest: false,
      completed: !prev.completed,
    }));
  };

  const handleSubHabitToggle = (sub: string) => {
    updateHabitEntry(dateStr, habit.id, (prev) => {
      const exists = prev.subCompleted.includes(sub);
      const nextSub = exists
        ? prev.subCompleted.filter((s) => s !== sub)
        : [...prev.subCompleted, sub];
      return {
        ...prev,
        skippedRest: false,
        subCompleted: nextSub,
      };
    });
  };

  const handleCheckAllChain = () => {
    const allDone =
      habit.subHabits.length > 0 &&
      habit.subHabits.every((s) => safeEntry.subCompleted.includes(s));

    updateHabitEntry(dateStr, habit.id, (prev) => ({
      ...prev,
      skippedRest: false,
      subCompleted: allDone ? [] : [...habit.subHabits],
    }));
  };

  const handleNoteChange = (note: string) => {
    updateHabitEntry(dateStr, habit.id, (prev) => ({
      ...prev,
      note,
    }));
  };

  // Numeric progress math
  const numericVal = safeEntry.value ?? 0;
  const numericTarget = habit.target ?? 100;
  const numericFloor = habit.floor;
  const targetPct = Math.min(100, Math.max(0, (numericVal / Math.max(1, numericTarget)) * 100));
  const floorMarkerPct =
    numericFloor && numericTarget > 0
      ? Math.min(98, Math.max(2, (numericFloor / numericTarget) * 100))
      : null;

  const validSubDoneCount = habit.subHabits.filter((s) =>
    safeEntry.subCompleted.includes(s)
  ).length;

  return (
    <div
      className={`rounded-2xl border p-4 transition-all duration-200 ${cardBorder} ${
        dayIsRestDay && !isFull && !isPartial ? 'opacity-90' : ''
      }`}
    >
      {/* Card Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => openHabitDrilldown(habit.id)}
              className="group inline-flex items-center gap-1.5 text-left text-base font-semibold text-white hover:text-amber-300 transition-colors cursor-pointer"
              title="Open Habit Analytics & Calendar"
            >
              <span>{habit.title}</span>
              <BarChart3 className="w-3.5 h-3.5 text-slate-500 group-hover:text-amber-400 transition-colors" />
            </button>

            {habit.archived && (
              <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                Archived
              </span>
            )}

            {isRest && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
                Rest (Excluded)
              </span>
            )}

            {!isRest && isFull && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                Complete
              </span>
            )}

            {!isRest && isPartial && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/35">
                {habit.type === 'numeric' ? 'Floor Safe (0.5)' : 'Partial ≥50% (0.5)'}
              </span>
            )}

            {habit.type === 'note_tick' && habit.dynamicBonus && (
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                  isFull && safeEntry.note.trim().length > 0
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                    : 'bg-white/[0.04] text-slate-400 border-white/[0.08]'
                }`}
              >
                <Sparkles className="w-3 h-3 text-amber-400" />
                +3 MMR
              </span>
            )}
          </div>
        </div>

        {/* Right Controls: Per-habit Rest + Quick Tick for Boolean/NoteTick */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => toggleHabitRest(dateStr, habit.id)}
            className={`p-2 rounded-xl border text-xs transition-colors cursor-pointer ${
              isRest
                ? 'bg-sky-500/20 border-sky-400/50 text-sky-300'
                : 'bg-[#0E121A] border-white/[0.07] text-slate-500 hover:text-sky-300 hover:border-sky-500/35'
            }`}
            title={isRest ? 'Remove habit rest' : 'Mark this habit as Rest today'}
            aria-label="Toggle habit rest"
          >
            <Moon className="w-4 h-4" />
          </button>

          {(habit.type === 'boolean' || habit.type === 'note_tick') && (
            <button
              onClick={handleBooleanToggle}
              className={`h-9 px-3.5 rounded-xl border font-semibold text-xs inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                isFull
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.3)]'
                  : 'bg-[#0E121A] text-slate-200 border-white/15 hover:border-emerald-400/60 hover:text-emerald-300'
              }`}
              aria-label={`Toggle ${habit.title}`}
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>{isFull ? 'Done' : 'Complete'}</span>
            </button>
          )}

          {habit.type === 'chain' && (
            <button
              onClick={() => setChainExpanded((v) => !v)}
              className="p-2 rounded-xl bg-[#0E121A] border border-white/[0.07] text-slate-400 hover:text-white cursor-pointer"
              aria-label="Toggle checklist"
            >
              {chainExpanded ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* TYPE 2: NUMERIC BODY */}
      {habit.type === 'numeric' && (
        <div className="mt-3 space-y-3">
          {/* Dual-marker Progress Bar */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-slate-300 font-medium tabular-nums">
                <strong className="text-white text-sm">{numericVal.toLocaleString()}</strong> /{' '}
                {numericTarget.toLocaleString()} {habit.unit}
              </span>
              {numericFloor !== null && numericFloor > 0 && (
                <span
                  className={`tabular-nums font-medium ${
                    numericVal >= numericFloor ? 'text-amber-300' : 'text-slate-400'
                  }`}
                >
                  Floor: {numericFloor.toLocaleString()} {habit.unit}
                  {numericVal >= numericFloor ? ' ✓' : ''}
                </span>
              )}
            </div>

            <div className="relative h-2.5 bg-[#0B0E14] rounded-full overflow-hidden border border-white/[0.06]">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isFull
                    ? 'bg-gradient-to-r from-emerald-600 to-emerald-400'
                    : isPartial
                    ? 'bg-gradient-to-r from-amber-600 to-amber-400'
                    : 'bg-slate-600'
                }`}
                style={{ width: `${targetPct}%` }}
              />
              {floorMarkerPct !== null && (
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-amber-300/90 shadow-[0_0_6px_rgba(251,191,36,0.9)]"
                  style={{ left: `${floorMarkerPct}%` }}
                  title={`Minimum Viable Floor: ${numericFloor}`}
                />
              )}
            </div>
          </div>

          {/* Direct Input + Quick-Add Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                step="any"
                inputMode="decimal"
                value={safeEntry.value ?? ''}
                onChange={(e) => handleNumericChange(e.target.value)}
                placeholder="0"
                className="w-24 sm:w-28 px-3 py-1.5 rounded-xl bg-[#0B0E14] border border-white/10 text-sm font-semibold text-white tabular-nums focus:outline-none focus:border-amber-400/70"
              />
              {habit.unit && (
                <span className="text-xs text-slate-400 font-medium">{habit.unit}</span>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {quickAdds.map((amt) => (
                <button
                  key={amt}
                  onClick={() => handleQuickAdd(amt)}
                  className="px-2.5 py-1.5 rounded-xl bg-[#0E121A] border border-white/[0.09] text-xs font-semibold text-slate-200 hover:border-amber-400/50 hover:text-amber-300 active:scale-95 transition-all tabular-nums cursor-pointer"
                >
                  +{amt.toLocaleString()}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TYPE 3: NOTE_TICK BODY */}
      {habit.type === 'note_tick' && (
        <div className="mt-3">
          <textarea
            rows={2}
            value={safeEntry.note}
            onChange={(e) => handleNoteChange(e.target.value)}
            placeholder={habit.placeholder || 'Write your tactical mission brief...'}
            className="w-full px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/[0.09] text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/60 resize-none"
          />
        </div>
      )}

      {/* TYPE 4: CHAIN BODY */}
      {habit.type === 'chain' && (
        <div className="mt-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <span
                className={`text-xs font-bold px-2 py-0.5 rounded-md tabular-nums ${
                  isFull
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : isPartial
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-white/[0.05] text-slate-400'
                }`}
              >
                {validSubDoneCount}/{habit.subHabits.length}
              </span>
              <div className="w-24 h-1.5 bg-[#0B0E14] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    isFull ? 'bg-emerald-400' : isPartial ? 'bg-amber-400' : 'bg-slate-600'
                  }`}
                  style={{
                    width: `${
                      habit.subHabits.length > 0
                        ? (validSubDoneCount / habit.subHabits.length) * 100
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            {habit.subHabits.length > 0 && (
              <button
                onClick={handleCheckAllChain}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0E121A] border border-white/[0.08] text-xs font-medium text-slate-300 hover:text-emerald-300 hover:border-emerald-500/40 transition-colors cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                {validSubDoneCount === habit.subHabits.length ? 'Uncheck All' : 'Check All'}
              </button>
            )}
          </div>

          {chainExpanded && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
              {habit.subHabits.map((sub) => {
                const checked = safeEntry.subCompleted.includes(sub);
                return (
                  <button
                    key={sub}
                    onClick={() => handleSubHabitToggle(sub)}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left text-xs sm:text-sm transition-all cursor-pointer ${
                      checked
                        ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200'
                        : 'bg-[#0B0E14]/80 border-white/[0.06] text-slate-300 hover:border-white/15'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                        checked
                          ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                          : 'border-slate-600 bg-transparent'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                    <span className={checked ? 'line-through decoration-emerald-400/50' : ''}>
                      {sub}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
