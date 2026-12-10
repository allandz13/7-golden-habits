import React, { useMemo, useState } from 'react';
import { CalendarPlus, Moon, Sparkles, ShieldCheck, Zap } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { addDays, formatFullDateLabel } from '../utils/date';
import { getRestDayUsedInWeek, isHabitActiveOnDate, scoreSingleDay } from '../utils/mmr';
import { DateStrip } from './DateStrip';
import { HabitCard } from './HabitCard';
import { PlanTomorrowDrawer } from './PlanTomorrowDrawer';

export const DailyView: React.FC = () => {
  const {
    habits,
    logs,
    selectedDate,
    todayStr,
    breakdowns,
    profile,
    toggleRestDay,
  } = useApp();

  const [planOpen, setPlanOpen] = useState(false);

  const selectedLog = logs[selectedDate];
  const isFutureDate = selectedDate > todayStr;
  const isToday = selectedDate === todayStr;

  // Habits visible on selectedDate: active habits plus any archived habit that was active/logged on that past date
  const visibleHabits = useMemo(() => {
    return [...habits]
      .sort((a, b) => a.order - b.order)
      .filter((h) => isHabitActiveOnDate(h, selectedDate, selectedLog?.entries?.[h.id]));
  }, [habits, selectedDate, selectedLog]);

  const dayBreakdown = useMemo(() => {
    if (breakdowns[selectedDate]) return breakdowns[selectedDate];
    return scoreSingleDay({
      date: selectedDate,
      habits,
      log: selectedLog,
      prevStreak: profile.currentStreak,
      todayStr,
    });
  }, [breakdowns, selectedDate, habits, selectedLog, profile.currentStreak, todayStr]);

  const restUsedDate = useMemo(
    () => getRestDayUsedInWeek(selectedDate, logs),
    [selectedDate, logs]
  );

  const tomorrowStr = addDays(todayStr, 1);
  const tomorrowPlannedCount = useMemo(() => {
    const tLog = logs[tomorrowStr];
    if (!tLog) return 0;
    return Object.values(tLog.entries).filter((e) => e.note.trim().length > 0).length;
  }, [logs, tomorrowStr]);

  const pctRounded = Math.round(dayBreakdown.completionPct);

  const isPriorUntrackedPast = selectedDate < todayStr && !breakdowns[selectedDate] && !selectedLog;

  const renderDeltaBadge = () => {
    if (isFutureDate) {
      return (
        <span className="px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-semibold">
          Pre-Planning Mode
        </span>
      );
    }

    if (isPriorUntrackedPast) {
      return (
        <span className="px-2.5 py-1 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-300 text-xs font-semibold">
          Pre-Tracking Day (Log to Backfill)
        </span>
      );
    }

    if (dayBreakdown.isPendingToday) {
      return (
        <span className="px-2.5 py-1 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-300 text-xs font-semibold">
          Ready to Log
        </span>
      );
    }

    if (isToday && dayBreakdown.projectedDelta < 0 && dayBreakdown.finalDelta >= 0) {
      return (
        <span
          className="px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-semibold tabular-nums"
          title="Reach >=40% before midnight to avoid losing MMR today"
        >
          Projected {dayBreakdown.projectedDelta} MMR (Live)
        </span>
      );
    }

    const delta = dayBreakdown.finalDelta;
    const positive = delta > 0;
    const negative = delta < 0;
    return (
      <span
        className={`px-2.5 py-1 rounded-xl border text-xs font-bold tabular-nums ${
          positive
            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
            : negative
            ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
            : 'bg-slate-800/80 border-slate-700 text-slate-300'
        }`}
      >
        {delta > 0 ? `+${delta}` : delta} MMR
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <DateStrip />

      {/* Daily Mission Score & Controls Summary */}
      <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-white">
                {formatFullDateLabel(selectedDate)}
              </h2>
              {isToday && (
                <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Today
                </span>
              )}
              {selectedLog?.isRestDay && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/35">
                  <ShieldCheck className="w-3 h-3" /> Rest Day Protected
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-1 tabular-nums">
              {isFutureDate ? (
                'Write your SC & RDD mission briefs ahead of time — MMR scoring begins when the day arrives.'
              ) : isPriorUntrackedPast ? (
                'Prior to your tracking start date — log habits here anytime to backfill and recalculate MMR forward.'
              ) : (
                <>
                  Completion:{' '}
                  <strong className="text-slate-200">{pctRounded}%</strong> (
                  {dayBreakdown.totalPoints}/{dayBreakdown.nonRestHabitCount} active habits)
                  {dayBreakdown.dynamicBonus > 0 && (
                    <span className="text-amber-300">
                      {' '}
                      · +{dayBreakdown.dynamicBonus} Mission Bonus
                    </span>
                  )}
                  {dayBreakdown.multiplierApplied && (
                    <span className="inline-flex items-center gap-0.5 text-amber-300 font-semibold ml-1.5">
                      <Zap className="w-3 h-3 fill-amber-400" /> 1.25x Double Down
                    </span>
                  )}
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {renderDeltaBadge()}

            {!isFutureDate && (
              <button
                onClick={() => toggleRestDay(selectedDate)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  selectedLog?.isRestDay
                    ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                    : restUsedDate && restUsedDate !== selectedDate
                    ? 'bg-[#0E121A] border-white/[0.06] text-slate-500 hover:text-slate-300'
                    : 'bg-[#0E121A] border-white/10 text-slate-300 hover:border-sky-400/50 hover:text-sky-300'
                }`}
                title={
                  restUsedDate && restUsedDate !== selectedDate
                    ? `Weekly Rest Day already used on ${restUsedDate}`
                    : 'Toggle Rest Day (1 per week prevents MMR deduction)'
                }
              >
                <Moon className="w-3.5 h-3.5" />
                <span>
                  {selectedLog?.isRestDay
                    ? 'Rest Active'
                    : restUsedDate
                    ? 'Rest Used (0/1)'
                    : 'Rest Day (1/1)'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Completion Progress Bar */}
        {!isFutureDate && (
          <div className="mt-3 h-2 bg-[#0B0E14] rounded-full overflow-hidden border border-white/[0.05]">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                pctRounded >= 75
                  ? 'bg-gradient-to-r from-emerald-600 to-emerald-400'
                  : pctRounded >= 40
                  ? 'bg-gradient-to-r from-amber-600 to-amber-400'
                  : 'bg-gradient-to-r from-rose-600 to-rose-400'
              }`}
              style={{ width: `${Math.min(100, pctRounded)}%` }}
            />
          </div>
        )}
      </div>

      {/* Habit List */}
      <div className="space-y-3">
        {visibleHabits.length === 0 ? (
          <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-8 text-center">
            <p className="text-sm text-slate-400">
              No active habits for this date. Add or restore habits in the Manage tab.
            </p>
          </div>
        ) : (
          visibleHabits.map((habit) => (
            <HabitCard
              key={habit.id}
              habit={habit}
              dateStr={selectedDate}
              entry={selectedLog?.entries?.[habit.id]}
              dayIsRestDay={Boolean(selectedLog?.isRestDay)}
            />
          ))
        )}
      </div>

      {/* One-Tap "Plan Tomorrow" Drawer Trigger */}
      <div className="pt-2">
        <button
          onClick={() => setPlanOpen(true)}
          className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-gradient-to-r from-[#151A23] to-[#191F2C] border border-amber-500/25 hover:border-amber-400/55 transition-all group cursor-pointer"
        >
          <div className="flex items-center gap-3 text-left">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center">
              <CalendarPlus className="w-4 h-4 text-amber-400" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white group-hover:text-amber-200 transition-colors">
                Plan Tomorrow&apos;s SC &amp; RDD Missions
              </div>
              <div className="text-xs text-slate-400">
                {tomorrowPlannedCount > 0
                  ? `${tomorrowPlannedCount} mission brief(s) queued for ${tomorrowStr}`
                  : `Jot down tomorrow's (${tomorrowStr}) briefs before bed`}
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
            Open
          </span>
        </button>
      </div>

      <PlanTomorrowDrawer open={planOpen} onClose={() => setPlanOpen(false)} />
    </div>
  );
};
