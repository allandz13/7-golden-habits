import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  Moon,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  addWeeks,
  formatMonthDay,
  formatShortWeekday,
  getISOWeekId,
  getWeekRange,
} from '../utils/date';
import { evaluateHabitEntry, isHabitActiveOnDate, scoreSingleDay } from '../utils/mmr';

function formatCompactValue(val: number | null): string {
  if (val === null || val === 0) return '—';
  if (val >= 1000) {
    const k = val / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return String(val);
}

export const WeeklyOverview: React.FC = () => {
  const {
    habits,
    logs,
    breakdowns,
    weeklyCheckIns,
    todayStr,
    profile,
    setSelectedDate,
    setActiveTab,
    openHabitDrilldown,
  } = useApp();

  const currentWeekId = getISOWeekId(todayStr);
  const [weekId, setWeekId] = useState<string>(currentWeekId);

  const { startDate, endDate, dates } = useMemo(() => getWeekRange(weekId), [weekId]);

  // Habits to display: all active habits plus any archived habit that has activity during this week
  const visibleHabits = useMemo(() => {
    return [...habits]
      .sort((a, b) => a.order - b.order)
      .filter((h) => {
        if (!h.archived) return true;
        return dates.some((d) => isHabitActiveOnDate(h, d, logs[d]?.entries?.[h.id]));
      });
  }, [habits, dates, logs]);

  const dayBreakdowns = useMemo(() => {
    return dates.map((d) => {
      if (breakdowns[d]) return breakdowns[d];
      if (d < todayStr) {
        // Dates prior to the user's earliest active tracking date are untracked (0 MMR impact)
        return null;
      }
      return scoreSingleDay({
        date: d,
        habits,
        log: logs[d],
        prevStreak: profile.currentStreak,
        todayStr,
      });
    });
  }, [dates, breakdowns, habits, logs, profile.currentStreak, todayStr]);

  const weeklyStats = useMemo(() => {
    let netMmr = 0;
    let pctSum = 0;
    let scoredDays = 0;
    let restDays = 0;

    for (let i = 0; i < dates.length; i++) {
      const d = dates[i];
      const bd = dayBreakdowns[i];
      if (d > todayStr || !bd) continue;
      if (logs[d]?.isRestDay) restDays += 1;
      if (!bd.isPendingToday) {
        netMmr += bd.finalDelta;
        pctSum += bd.completionPct;
        scoredDays += 1;
      }
    }

    return {
      netMmr,
      avgPct: scoredDays > 0 ? Math.round(pctSum / scoredDays) : 0,
      restDays,
      checkInSaved: Boolean(weeklyCheckIns[weekId]),
    };
  }, [dates, dayBreakdowns, todayStr, logs, weeklyCheckIns, weekId]);

  const handleOpenCellInDaily = (dateStr: string) => {
    setSelectedDate(dateStr);
    setActiveTab('daily');
  };

  return (
    <div className="space-y-4">
      {/* Week Header & Navigator */}
      <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-white">Weekly Overview</h2>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white/[0.06] text-slate-300 border border-white/10 tabular-nums">
                {weekId}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {formatMonthDay(startDate)} – {formatMonthDay(endDate)} · Tap any cell to open that day, or tap a habit to view analytics.
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {weekId !== currentWeekId && (
              <button
                onClick={() => setWeekId(currentWeekId)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-semibold hover:bg-amber-500/25 cursor-pointer mr-1"
              >
                <RotateCcw className="w-3 h-3" />
                This Week
              </button>
            )}
            <button
              onClick={() => setWeekId((w) => addWeeks(w, -1))}
              className="p-2 rounded-xl bg-[#0E121A] border border-white/[0.08] text-slate-300 hover:text-white cursor-pointer"
              aria-label="Previous week"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 py-1.5 rounded-xl bg-[#0E121A] border border-white/[0.08] text-xs font-semibold text-slate-200 tabular-nums">
              {formatMonthDay(startDate)} – {formatMonthDay(endDate)}
            </span>
            <button
              onClick={() => setWeekId((w) => addWeeks(w, 1))}
              className="p-2 rounded-xl bg-[#0E121A] border border-white/[0.08] text-slate-300 hover:text-white cursor-pointer"
              aria-label="Next week"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
          <div className="p-3 rounded-xl bg-[#0E121A] border border-white/[0.06]">
            <div className="text-[11px] text-slate-400">Net Week MMR</div>
            <div
              className={`text-base font-bold tabular-nums mt-0.5 ${
                weeklyStats.netMmr > 0
                  ? 'text-emerald-400'
                  : weeklyStats.netMmr < 0
                  ? 'text-rose-400'
                  : 'text-slate-200'
              }`}
            >
              {weeklyStats.netMmr > 0 ? `+${weeklyStats.netMmr}` : weeklyStats.netMmr} MMR
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#0E121A] border border-white/[0.06]">
            <div className="text-[11px] text-slate-400">Avg Completion</div>
            <div className="text-base font-bold text-white tabular-nums mt-0.5">
              {weeklyStats.avgPct}%
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#0E121A] border border-white/[0.06]">
            <div className="text-[11px] text-slate-400">Rest Day Allowance</div>
            <div className="text-base font-bold text-sky-300 tabular-nums mt-0.5">
              {weeklyStats.restDays}/1 Used
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#0E121A] border border-white/[0.06]">
            <div className="text-[11px] text-slate-400">Weekly Check-In</div>
            <div className="mt-0.5">
              {weeklyStats.checkInSaved ? (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300">
                  <CalendarCheck2 className="w-3.5 h-3.5" /> Saved (+10 MMR)
                </span>
              ) : (
                <button
                  onClick={() => setActiveTab('checkin')}
                  className="text-xs font-semibold text-amber-300 hover:underline cursor-pointer"
                >
                  Open Check-In →
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 7-Day Matrix Grid */}
      <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[660px] border-collapse">
            <thead>
              <tr className="bg-[#0E121A] border-b border-white/[0.07]">
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider w-56 sticky left-0 bg-[#0E121A] z-10">
                  Habit
                </th>
                {dates.map((d) => {
                  const isToday = d === todayStr;
                  const isRest = Boolean(logs[d]?.isRestDay);
                  return (
                    <th key={d} className="px-2 py-3 text-center">
                      <button
                        onClick={() => handleOpenCellInDaily(d)}
                        className={`w-full py-1 px-1.5 rounded-lg transition-colors cursor-pointer ${
                          isToday
                            ? 'bg-amber-500/15 text-amber-300 border border-amber-500/35'
                            : 'hover:bg-white/[0.05] text-slate-300'
                        }`}
                      >
                        <div className="text-[11px] font-bold uppercase">
                          {formatShortWeekday(d)}
                        </div>
                        <div className="text-xs font-medium text-slate-400 tabular-nums flex items-center justify-center gap-1">
                          <span>{d.slice(8)}</span>
                          {isRest && <Moon className="w-3 h-3 text-sky-400" />}
                        </div>
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-white/[0.05]">
              {visibleHabits.map((habit) => (
                <tr key={habit.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="px-4 py-3 sticky left-0 bg-[#151A23] z-10 border-r border-white/[0.05]">
                    <button
                      onClick={() => openHabitDrilldown(habit.id)}
                      className="group flex items-center gap-2 text-left text-sm font-medium text-slate-200 hover:text-amber-300 cursor-pointer"
                    >
                      <span className="truncate max-w-[165px]">{habit.title}</span>
                      <BarChart3 className="w-3.5 h-3.5 text-slate-600 group-hover:text-amber-400 shrink-0" />
                    </button>
                  </td>

                  {dates.map((d) => {
                    const log = logs[d];
                    const entry = log?.entries?.[habit.id];
                    const isFuture = d > todayStr;
                    const active = isHabitActiveOnDate(habit, d, entry);
                    const evalRes = evaluateHabitEntry(habit, entry);
                    const dayIsRest = Boolean(log?.isRestDay);

                    let cellClass = 'bg-[#0E121A] border-white/[0.06] text-slate-500';
                    let label = '—';

                    if (!active && !isFuture) {
                      cellClass = 'bg-transparent border-transparent text-slate-700';
                      label = '·';
                    } else if (isFuture) {
                      const hasNote = Boolean(entry?.note?.trim());
                      cellClass = hasNote
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                        : 'bg-[#0E121A]/50 border-white/[0.04] text-slate-600';
                      label = hasNote ? 'Plan' : '·';
                    } else if (evalRes.status === 'rest' || (dayIsRest && evalRes.status === 'missed')) {
                      cellClass = 'bg-sky-500/12 border-sky-500/30 text-sky-300';
                      label = 'Rest';
                    } else if (evalRes.status === 'full') {
                      cellClass = 'bg-emerald-500/20 border-emerald-500/45 text-emerald-300 font-semibold';
                      label =
                        habit.type === 'numeric'
                          ? formatCompactValue(entry?.value ?? null)
                          : '✓';
                    } else if (evalRes.status === 'partial') {
                      cellClass = 'bg-amber-500/18 border-amber-500/45 text-amber-300 font-semibold';
                      if (habit.type === 'numeric') {
                        label = formatCompactValue(entry?.value ?? null);
                      } else if (habit.type === 'chain') {
                        const done = entry?.subCompleted.filter((s) =>
                          habit.subHabits.includes(s)
                        ).length ?? 0;
                        label = `${done}/${habit.subHabits.length}`;
                      } else {
                        label = '½';
                      }
                    } else {
                      // Missed
                      if (habit.type === 'numeric' && entry?.value && entry.value > 0) {
                        cellClass = 'bg-rose-500/10 border-rose-500/25 text-rose-300/80';
                        label = formatCompactValue(entry.value);
                      } else if (habit.type === 'chain' && entry && entry.subCompleted.length > 0) {
                        cellClass = 'bg-rose-500/10 border-rose-500/25 text-rose-300/80';
                        label = `${entry.subCompleted.length}/${habit.subHabits.length}`;
                      } else {
                        cellClass = 'bg-rose-950/25 border-rose-500/20 text-rose-400/60';
                        label = '×';
                      }
                    }

                    const tooltipParts = [d, habit.title];
                    if (entry?.value !== null && entry?.value !== undefined) {
                      tooltipParts.push(`${entry.value} ${habit.unit}`);
                    }
                    if (entry?.note?.trim()) {
                      tooltipParts.push(`Note: ${entry.note}`);
                    }

                    return (
                      <td key={d} className="px-1.5 py-2 text-center">
                        <button
                          onClick={() => handleOpenCellInDaily(d)}
                          title={tooltipParts.join(' • ')}
                          className={`w-full h-9 rounded-lg border text-xs tabular-nums flex items-center justify-center transition-all hover:scale-[1.03] cursor-pointer ${cellClass}`}
                        >
                          {label}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>

            {/* Daily Completion & MMR Delta Footer */}
            <tfoot className="bg-[#0E121A] border-t border-white/[0.08]">
              <tr>
                <td className="px-4 py-2.5 text-xs font-semibold text-slate-400 sticky left-0 bg-[#0E121A] z-10 border-r border-white/[0.05]">
                  Completion %
                </td>
                {dayBreakdowns.map((bd, idx) => {
                  const d = dates[idx];
                  const isFuture = d > todayStr;
                  return (
                    <td
                      key={d}
                      className="px-1.5 py-2.5 text-center text-xs font-semibold tabular-nums text-slate-300"
                    >
                      {isFuture || !bd || bd.isPendingToday ? '—' : `${Math.round(bd.completionPct)}%`}
                    </td>
                  );
                })}
              </tr>
              <tr className="border-t border-white/[0.05]">
                <td className="px-4 py-3 text-xs font-bold text-amber-300 sticky left-0 bg-[#0E121A] z-10 border-r border-white/[0.05]">
                  MMR Delta
                </td>
                {dayBreakdowns.map((bd, idx) => {
                  const d = dates[idx];
                  const isFuture = d > todayStr;
                  if (isFuture || !bd || bd.isPendingToday) {
                    return (
                      <td key={d} className="px-1.5 py-3 text-center text-xs text-slate-600">
                        —
                      </td>
                    );
                  }
                  const delta = bd.finalDelta;
                  const cls =
                    delta > 0
                      ? 'text-emerald-400'
                      : delta < 0
                      ? 'text-rose-400'
                      : 'text-slate-400';
                  return (
                    <td key={d} className={`px-1.5 py-3 text-center text-xs font-bold tabular-nums ${cls}`}>
                      {delta > 0 ? `+${delta}` : delta}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 px-2 text-xs text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-emerald-500/30 border border-emerald-500/50" /> Full
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-amber-500/30 border border-amber-500/50" /> Floor / ≥50% Partial
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-sky-500/20 border border-sky-500/40" /> Rest Day
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-rose-950/40 border border-rose-500/30" /> Missed
        </span>
      </div>
    </div>
  );
};
