import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flame,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import {
  addDays,
  formatFullDateLabel,
  getDayOfWeekMonFirst,
  getISOWeekId,
  getMonthDaysGrid,
  getWeekRange,
  listDatesInclusive,
} from '../utils/date';
import { computeHabitAnalytics, evaluateHabitEntry } from '../utils/mmr';

interface HabitAnalyticsViewProps {
  habitId: string;
}

export const HabitAnalyticsView: React.FC<HabitAnalyticsViewProps> = ({ habitId }) => {
  const {
    habits,
    logs,
    todayStr,
    closeHabitDrilldown,
    setSelectedDate,
    setActiveTab,
  } = useApp();

  const habit = habits.find((h) => h.id === habitId);

  const todayYear = Number(todayStr.slice(0, 4));
  const todayMonth0 = Number(todayStr.slice(5, 7)) - 1;

  const [calYear, setCalYear] = useState(todayYear);
  const [calMonth0, setCalMonth0] = useState(todayMonth0);
  const [heatmapYear, setHeatmapYear] = useState(todayYear);
  const [inspectedDate, setInspectedDate] = useState<string>(todayStr);
  const [hoveredHeatmapDate, setHoveredHeatmapDate] = useState<string | null>(null);
  const [trendDays, setTrendDays] = useState<30 | 90>(30);

  const analytics = useMemo(() => {
    if (!habit) return null;
    return computeHabitAnalytics({ habit, logs, todayStr });
  }, [habit, logs, todayStr]);

  const monthGrid = useMemo(
    () => getMonthDaysGrid(calYear, calMonth0),
    [calYear, calMonth0]
  );

  // Build 53x7 yearly heatmap grid (Mon..Sun rows)
  const heatmapColumns = useMemo(() => {
    const jan1 = `${heatmapYear}-01-01`;
    const dec31 = `${heatmapYear}-12-31`;
    const offset = getDayOfWeekMonFirst(jan1);
    const gridStart = addDays(jan1, -offset);
    const endOffset = 6 - getDayOfWeekMonFirst(dec31);
    const gridEnd = addDays(dec31, endOffset);
    const allDates = listDatesInclusive(gridStart, gridEnd);

    const weeks: string[][] = [];
    for (let i = 0; i < allDates.length; i += 7) {
      weeks.push(allDates.slice(i, i + 7));
    }
    return weeks;
  }, [heatmapYear]);

  // Trend chart data
  const trendData = useMemo(() => {
    if (!habit) return [];
    if (habit.type === 'numeric') {
      const start = addDays(todayStr, -(trendDays - 1));
      return listDatesInclusive(start, todayStr).map((d) => {
        const val = logs[d]?.entries?.[habit.id]?.value ?? 0;
        return {
          date: d.slice(5),
          fullDate: d,
          value: val,
        };
      });
    }

    // Weekly consistency % over last 12 ISO weeks
    const currentW = getISOWeekId(todayStr);
    const weeks: Array<{ week: string; pct: number }> = [];
    for (let i = 11; i >= 0; i--) {
      const sampleDate = addDays(todayStr, -i * 7);
      const wId = getISOWeekId(sampleDate);
      const { dates } = getWeekRange(wId);
      let pts = 0;
      let count = 0;
      for (const d of dates) {
        if (d > todayStr) continue;
        const log = logs[d];
        const entry = log?.entries?.[habit.id];
        if (log?.isRestDay || entry?.skippedRest) continue;
        count += 1;
        pts += evaluateHabitEntry(habit, entry).points;
      }
      weeks.push({
        week: wId.replace(/^\d{4}-/, ''),
        pct: count > 0 ? Math.round((pts / count) * 100) : 0,
      });
    }
    void currentW;
    return weeks;
  }, [habit, logs, todayStr, trendDays]);

  if (!habit || !analytics) {
    return (
      <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-6 text-center space-y-3">
        <p className="text-sm text-slate-300">Habit not found.</p>
        <button
          onClick={closeHabitDrilldown}
          className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer"
        >
          Back
        </button>
      </div>
    );
  }

  const shiftMonth = (delta: number) => {
    const dt = new Date(calYear, calMonth0 + delta, 1, 12, 0, 0);
    setCalYear(dt.getFullYear());
    setCalMonth0(dt.getMonth());
  };

  const getCellAppearance = (dateStr: string) => {
    const log = logs[dateStr];
    const entry = log?.entries?.[habit.id];
    const evalRes = evaluateHabitEntry(habit, entry);
    if (dateStr > todayStr) {
      return {
        cls: 'bg-[#0B0E14]/50 border-white/[0.03] text-slate-600',
        statusText: 'Future',
      };
    }
    if (evalRes.status === 'rest' || (log?.isRestDay && evalRes.status === 'missed')) {
      return {
        cls: 'bg-sky-500/20 border-sky-500/40 text-sky-200',
        statusText: 'Rest Day',
      };
    }
    if (evalRes.status === 'full') {
      return {
        cls: 'bg-emerald-500/35 border-emerald-400/60 text-emerald-100',
        statusText: 'Complete',
      };
    }
    if (evalRes.status === 'partial') {
      return {
        cls: 'bg-amber-500/30 border-amber-400/55 text-amber-100',
        statusText: habit.type === 'numeric' ? 'Floor Safe' : 'Partial ≥50%',
      };
    }
    return {
      cls: 'bg-[#0E121A] border-white/[0.06] text-slate-400',
      statusText: 'Missed / Empty',
    };
  };

  const inspectedLog = logs[inspectedDate];
  const inspectedEntry = inspectedLog?.entries?.[habit.id];
  const inspectedAppearance = getCellAppearance(inspectedDate);

  const heatmapPreviewDate = hoveredHeatmapDate || inspectedDate;
  const heatmapPreviewEntry = logs[heatmapPreviewDate]?.entries?.[habit.id];
  const heatmapPreviewStatus = getCellAppearance(heatmapPreviewDate).statusText;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={closeHabitDrilldown}
            className="p-2 rounded-xl bg-[#0E121A] border border-white/10 text-slate-300 hover:text-white cursor-pointer"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-white">{habit.title}</h2>
              <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded-full bg-white/[0.06] text-slate-300 border border-white/10">
                {habit.type}
              </span>
              {habit.archived && (
                <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/35">
                  Archived (History Preserved)
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {habit.type === 'numeric'
                ? `Target: ${habit.target?.toLocaleString()} ${habit.unit}${
                    habit.floor ? ` · MVF Floor: ${habit.floor.toLocaleString()} ${habit.unit}` : ''
                  }`
                : habit.type === 'chain'
                ? `${habit.subHabits.length} sub-habits: ${habit.subHabits.join(', ')}`
                : habit.type === 'note_tick'
                ? `Mission brief + completion${habit.dynamicBonus ? ' (+3 MMR bonus)' : ''}`
                : 'Daily binary completion'}
            </p>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Flame className="w-3.5 h-3.5 text-amber-400" /> Current Streak
          </div>
          <div className="text-xl font-extrabold text-white tabular-nums mt-1">
            {analytics.currentStreak}d
          </div>
        </div>

        <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Award className="w-3.5 h-3.5 text-emerald-400" /> Best Streak
          </div>
          <div className="text-xl font-extrabold text-white tabular-nums mt-1">
            {analytics.bestStreak}d
          </div>
        </div>

        <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-3.5">
          <div className="text-[11px] text-slate-400">Total Full Hits</div>
          <div className="text-xl font-extrabold text-emerald-300 tabular-nums mt-1">
            {analytics.totalCompletions}
            {analytics.totalPartial > 0 && (
              <span className="text-xs font-semibold text-amber-300 ml-1">
                (+{analytics.totalPartial} partial)
              </span>
            )}
          </div>
        </div>

        <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-3.5">
          <div className="text-[11px] text-slate-400">30-Day Rate</div>
          <div className="text-xl font-extrabold text-white tabular-nums mt-1">
            {analytics.rate30DayPct}%
          </div>
        </div>

        <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-3.5 col-span-2 sm:col-span-1">
          <div className="text-[11px] text-slate-400">
            {habit.type === 'numeric' ? '30D Avg Value' : 'All-Time Partial'}
          </div>
          <div className="text-xl font-extrabold text-amber-300 tabular-nums mt-1">
            {habit.type === 'numeric'
              ? analytics.avgValue30Day !== null
                ? `${analytics.avgValue30Day.toLocaleString()} ${habit.unit}`
                : '—'
              : analytics.totalPartial}
          </div>
        </div>
      </div>

      {/* Monthly Calendar + Day Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 min-w-0">
        <div className="lg:col-span-2 min-w-0 bg-[#151A23] border border-white/[0.07] rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-bold text-white">{monthGrid.monthLabel}</h3>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => shiftMonth(-1)}
                className="p-1.5 rounded-lg bg-[#0E121A] border border-white/[0.08] text-slate-300 hover:text-white cursor-pointer"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => shiftMonth(1)}
                className="p-1.5 rounded-lg bg-[#0E121A] border border-white/[0.08] text-slate-300 hover:text-white cursor-pointer"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-slate-500 mb-1.5">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((wd) => (
              <div key={wd}>{wd}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {monthGrid.days.map(({ date, inMonth }) => {
              const app = getCellAppearance(date);
              const isSelected = date === inspectedDate;
              return (
                <button
                  key={date}
                  onClick={() => setInspectedDate(date)}
                  className={`h-10 rounded-xl border text-xs font-semibold tabular-nums flex flex-col items-center justify-center transition-all cursor-pointer ${
                    app.cls
                  } ${!inMonth ? 'opacity-35' : ''} ${
                    isSelected ? 'ring-2 ring-amber-400 ring-offset-1 ring-offset-[#151A23]' : ''
                  }`}
                >
                  <span>{Number(date.slice(-2))}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Details */}
        <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-4 flex flex-col justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Day Inspector
            </div>
            <h4 className="text-base font-bold text-white mt-1">
              {formatFullDateLabel(inspectedDate)}
            </h4>
            <div className="mt-2 inline-block text-xs font-semibold px-2.5 py-1 rounded-full border border-white/10 bg-[#0E121A] text-slate-200">
              Status: {inspectedAppearance.statusText}
            </div>

            <div className="mt-4 space-y-2.5 text-sm">
              {habit.type === 'numeric' && (
                <div className="p-3 rounded-xl bg-[#0E121A] border border-white/[0.06]">
                  <div className="text-xs text-slate-400">Logged Value</div>
                  <div className="text-lg font-bold text-white tabular-nums mt-0.5">
                    {inspectedEntry?.value !== null && inspectedEntry?.value !== undefined
                      ? `${inspectedEntry.value.toLocaleString()} ${habit.unit}`
                      : 'Not logged'}
                  </div>
                </div>
              )}

              {habit.type === 'chain' && (
                <div className="p-3 rounded-xl bg-[#0E121A] border border-white/[0.06]">
                  <div className="text-xs text-slate-400 mb-1">Sub-habits Done</div>
                  {inspectedEntry?.subCompleted?.length ? (
                    <ul className="text-xs text-emerald-300 space-y-1">
                      {inspectedEntry.subCompleted.map((s) => (
                        <li key={s}>✓ {s}</li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-xs text-slate-500">None checked</span>
                  )}
                </div>
              )}

              {inspectedEntry?.note && (
                <div className="p-3 rounded-xl bg-[#0E121A] border border-white/[0.06]">
                  <div className="text-xs text-slate-400 mb-1">Mission Note</div>
                  <p className="text-xs text-slate-200 whitespace-pre-wrap">
                    {inspectedEntry.note}
                  </p>
                </div>
              )}
            </div>
          </div>

          <button
            onClick={() => {
              setSelectedDate(inspectedDate);
              closeHabitDrilldown();
              setActiveTab('daily');
            }}
            className="mt-4 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-semibold hover:bg-amber-500/25 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Edit This Day in Daily View
          </button>
        </div>
      </div>

      {/* Yearly Contribution Heatmap */}
      <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-4 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold text-white">Yearly Activity Heatmap ({heatmapYear})</h3>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              {heatmapPreviewDate}: <strong className="text-slate-200">{heatmapPreviewStatus}</strong>
              {heatmapPreviewEntry?.value !== null && heatmapPreviewEntry?.value !== undefined
                ? ` · ${heatmapPreviewEntry.value.toLocaleString()} ${habit.unit}`
                : ''}
              {heatmapPreviewEntry?.note ? ` · "${heatmapPreviewEntry.note}"` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setHeatmapYear((y) => y - 1)}
              className="p-1.5 rounded-lg bg-[#0E121A] border border-white/[0.08] text-slate-300 hover:text-white cursor-pointer"
              aria-label="Previous year"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2.5 py-1 rounded-lg bg-[#0E121A] border border-white/[0.08] text-xs font-semibold text-white tabular-nums">
              {heatmapYear}
            </span>
            <button
              onClick={() => setHeatmapYear((y) => y + 1)}
              className="p-1.5 rounded-lg bg-[#0E121A] border border-white/[0.08] text-slate-300 hover:text-white cursor-pointer"
              aria-label="Next year"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="inline-flex gap-1">
            {heatmapColumns.map((weekDates, wIdx) => (
              <div key={wIdx} className="flex flex-col gap-1">
                {weekDates.map((d) => {
                  const inYear = d.startsWith(`${heatmapYear}-`);
                  const evalRes = evaluateHabitEntry(habit, logs[d]?.entries?.[habit.id]);
                  const isRest =
                    evalRes.status === 'rest' ||
                    (Boolean(logs[d]?.isRestDay) && evalRes.status === 'missed');

                  let bg = 'bg-[#0B0E14] border-white/[0.04]';
                  if (!inYear) {
                    bg = 'bg-transparent border-transparent opacity-0 pointer-events-none';
                  } else if (d > todayStr) {
                    bg = 'bg-[#0E121A]/50 border-white/[0.03]';
                  } else if (evalRes.status === 'full') {
                    bg = 'bg-emerald-500 border-emerald-400';
                  } else if (evalRes.status === 'partial') {
                    bg = 'bg-amber-400/80 border-amber-300';
                  } else if (isRest) {
                    bg = 'bg-sky-500/45 border-sky-400/60';
                  }

                  return (
                    <button
                      key={d}
                      type="button"
                      onMouseEnter={() => setHoveredHeatmapDate(d)}
                      onMouseLeave={() => setHoveredHeatmapDate(null)}
                      onClick={() => setInspectedDate(d)}
                      title={`${d} • ${inYear ? getCellAppearance(d).statusText : ''}`}
                      className={`w-3 h-3 rounded-[3px] border transition-transform hover:scale-125 cursor-pointer ${bg}`}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Trend Chart */}
      <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">
              {habit.type === 'numeric'
                ? `Daily ${habit.title} Trend (${trendDays}D)`
                : 'Weekly Consistency % (Last 12 Weeks)'}
            </h3>
          </div>
          {habit.type === 'numeric' && (
            <div className="flex items-center gap-1 bg-[#0E121A] p-1 rounded-xl border border-white/[0.06]">
              <button
                onClick={() => setTrendDays(30)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  trendDays === 30 ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                }`}
              >
                30D
              </button>
              <button
                onClick={() => setTrendDays(90)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  trendDays === 90 ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                }`}
              >
                90D
              </button>
            </div>
          )}
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {habit.type === 'numeric' ? (
              <AreaChart data={trendData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="habitValGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="date" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0E121A',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                {habit.target && (
                  <ReferenceLine
                    y={habit.target}
                    stroke="#10B981"
                    strokeDasharray="4 4"
                    label={{ value: 'Target', fill: '#34D399', fontSize: 10, position: 'insideTopRight' }}
                  />
                )}
                {habit.floor && (
                  <ReferenceLine
                    y={habit.floor}
                    stroke="#F59E0B"
                    strokeDasharray="4 4"
                    label={{ value: 'Floor', fill: '#FBBF24', fontSize: 10, position: 'insideBottomRight' }}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="value"
                  name={habit.unit || 'Value'}
                  stroke="#10B981"
                  strokeWidth={2}
                  fill="url(#habitValGrad)"
                />
              </AreaChart>
            ) : (
              <BarChart data={trendData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="week" stroke="#64748B" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#64748B" fontSize={11} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0E121A',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="pct" name="Consistency %" fill="#F59E0B" radius={[6, 6, 0, 0]} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
