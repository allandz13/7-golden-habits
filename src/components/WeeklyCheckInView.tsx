import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Check,
  ChevronLeft,
  ChevronRight,
  HeartPulse,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { WeeklyCheckIn, WeeklyTask } from '../types';
import { addWeeks, formatMonthDay, getISOWeekId, getWeekRange } from '../utils/date';
import { computeWeeklyAutoSummary } from '../utils/mmr';

type InputMetricKey = 'avgMmr' | 'avgSteps' | 'avgProtein' | 'gymDays' | 'scRdd';
type OutputMetricKey =
  | 'weightKg'
  | 'waist'
  | 'bodyFatPct'
  | 'bpSys'
  | 'bpDia'
  | 'rhr'
  | 'energy'
  | 'social'
  | 'purpose'
  | 'sleep'
  | 'stateAvg';

const INPUT_METRICS: Array<{ key: InputMetricKey; label: string }> = [
  { key: 'avgMmr', label: 'Avg MMR' },
  { key: 'avgSteps', label: 'Avg Daily Steps' },
  { key: 'avgProtein', label: 'Avg Protein (g)' },
  { key: 'gymDays', label: 'Gym Days Hit' },
  { key: 'scRdd', label: 'SC + RDD Completions' },
];

const STATE_FIELDS: Array<{
  key: 'energy' | 'social' | 'purpose' | 'sleep';
  label: string;
}> = [
  { key: 'energy', label: 'Energy & Mental Clarity' },
  { key: 'social', label: 'Social Fulfillment' },
  { key: 'purpose', label: 'Momentum / Purpose' },
  { key: 'sleep', label: 'Sleep Quality' },
];

function parseOptNum(val: string): number | null {
  if (val.trim() === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

export const WeeklyCheckInView: React.FC = () => {
  const {
    habits,
    logs,
    weeklyCheckIns,
    profile,
    todayStr,
    saveWeeklyCheckIn,
    setWaistUnit,
  } = useApp();

  const currentWeekId = getISOWeekId(todayStr);
  const [weekId, setWeekId] = useState<string>(currentWeekId);

  const { startDate, endDate } = useMemo(() => getWeekRange(weekId), [weekId]);
  const waistUnit = profile.waistUnit ?? 'cm';

  // Auto-pulled live summary for selected week
  const autoSummary = useMemo(
    () =>
      computeWeeklyAutoSummary({
        weekId,
        habits,
        logs,
        fallbackMmr: profile.currentMmr,
      }),
    [weekId, habits, logs, profile.currentMmr]
  );

  // Form State
  const [weightKg, setWeightKg] = useState<string>('');
  const [waist, setWaist] = useState<string>('');
  const [bodyFatPct, setBodyFatPct] = useState<string>('');
  const [bpSys, setBpSys] = useState<string>('');
  const [bpDia, setBpDia] = useState<string>('');
  const [rhr, setRhr] = useState<string>('');

  const [energy, setEnergy] = useState<number>(3);
  const [social, setSocial] = useState<number>(3);
  const [purpose, setPurpose] = useState<number>(3);
  const [sleep, setSleep] = useState<number>(3);

  const [biggestWin, setBiggestWin] = useState<string>('');
  const [bottleneck, setBottleneck] = useState<string>('');
  const [nextWeekTweak, setNextWeekTweak] = useState<string>('');

  const [weeklyTasks, setWeeklyTasks] = useState<WeeklyTask[]>([]);
  const [newTaskLabel, setNewTaskLabel] = useState<string>('');
  const [updateTemplates, setUpdateTemplates] = useState<boolean>(false);

  // Hydrate form whenever weekId or saved weeklyCheckIns changes
  useEffect(() => {
    const existing = weeklyCheckIns[weekId];
    if (existing) {
      setWeightKg(existing.physical.weightKg !== null ? String(existing.physical.weightKg) : '');
      setWaist(existing.physical.waist !== null ? String(existing.physical.waist) : '');
      setBodyFatPct(
        existing.physical.bodyFatPct !== null ? String(existing.physical.bodyFatPct) : ''
      );
      setBpSys(existing.physical.bpSys !== null ? String(existing.physical.bpSys) : '');
      setBpDia(existing.physical.bpDia !== null ? String(existing.physical.bpDia) : '');
      setRhr(existing.physical.rhr !== null ? String(existing.physical.rhr) : '');
      setEnergy(existing.state.energy);
      setSocial(existing.state.social);
      setPurpose(existing.state.purpose);
      setSleep(existing.state.sleep);
      setBiggestWin(existing.review.biggestWin);
      setBottleneck(existing.review.bottleneck);
      setNextWeekTweak(existing.review.nextWeekTweak);
      setWeeklyTasks(existing.weeklyTasks.map((t) => ({ ...t })));
    } else {
      setWeightKg('');
      setWaist('');
      setBodyFatPct('');
      setBpSys('');
      setBpDia('');
      setRhr('');
      setEnergy(3);
      setSocial(3);
      setPurpose(3);
      setSleep(3);
      setBiggestWin('');
      setBottleneck('');
      setNextWeekTweak('');
      setWeeklyTasks(
        (profile.weeklyTaskTemplates || []).map((label) => ({ label, completed: false }))
      );
    }
  }, [weekId, weeklyCheckIns, profile.weeklyTaskTemplates]);

  const handleAddWeeklyTask = () => {
    const trimmed = newTaskLabel.trim();
    if (!trimmed) return;
    setWeeklyTasks((prev) => [...prev, { label: trimmed, completed: false }]);
    setNewTaskLabel('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: WeeklyCheckIn = {
      weekId,
      startDate,
      endDate,
      physical: {
        weightKg: parseOptNum(weightKg),
        waist: parseOptNum(waist),
        bodyFatPct: parseOptNum(bodyFatPct),
        bpSys: parseOptNum(bpSys),
        bpDia: parseOptNum(bpDia),
        rhr: parseOptNum(rhr),
      },
      state: { energy, social, purpose, sleep },
      review: {
        biggestWin: biggestWin.trim(),
        bottleneck: bottleneck.trim(),
        nextWeekTweak: nextWeekTweak.trim(),
      },
      weeklyTasks,
      autoSummary,
      createdAt: weeklyCheckIns[weekId]?.createdAt || new Date().toISOString(),
    };
    saveWeeklyCheckIn(payload, updateTemplates);
  };

  // Correlation Chart state & dataset
  const [inputMetric, setInputMetric] = useState<InputMetricKey>('avgMmr');
  const [outputMetric, setOutputMetric] = useState<OutputMetricKey>('weightKg');
  const [timeframe, setTimeframe] = useState<'4W' | '12W' | 'ALL'>('12W');

  const outputMetrics = useMemo<Array<{ key: OutputMetricKey; label: string }>>(
    () => [
      { key: 'weightKg', label: 'Body Weight (kg)' },
      { key: 'waist', label: `Waist (${waistUnit})` },
      { key: 'bodyFatPct', label: 'Body Fat %' },
      { key: 'bpSys', label: 'BP Systolic (mmHg)' },
      { key: 'bpDia', label: 'BP Diastolic (mmHg)' },
      { key: 'rhr', label: 'Resting HR (bpm)' },
      { key: 'energy', label: 'Energy & Clarity (1–5)' },
      { key: 'social', label: 'Social Fulfillment (1–5)' },
      { key: 'purpose', label: 'Momentum / Purpose (1–5)' },
      { key: 'sleep', label: 'Sleep Quality (1–5)' },
      { key: 'stateAvg', label: 'Overall Subjective Avg (1–5)' },
    ],
    [waistUnit]
  );

  const correlationSeries = useMemo(() => {
    const sorted = Object.values(weeklyCheckIns).sort((a, b) =>
      a.weekId.localeCompare(b.weekId)
    );
    const sliced =
      timeframe === '4W' ? sorted.slice(-4) : timeframe === '12W' ? sorted.slice(-12) : sorted;

    return sliced.map((w) => {
      const liveSummary = computeWeeklyAutoSummary({
        weekId: w.weekId,
        habits,
        logs,
        fallbackMmr: w.autoSummary.avgMmr || profile.currentMmr,
      });

      const inputVal =
        inputMetric === 'scRdd'
          ? liveSummary.scCount + liveSummary.rddCount
          : liveSummary[inputMetric];

      let outputVal: number | null = null;
      if (outputMetric === 'stateAvg') {
        outputVal = Number(
          ((w.state.energy + w.state.social + w.state.purpose + w.state.sleep) / 4).toFixed(2)
        );
      } else if (
        outputMetric === 'energy' ||
        outputMetric === 'social' ||
        outputMetric === 'purpose' ||
        outputMetric === 'sleep'
      ) {
        outputVal = w.state[outputMetric];
      } else {
        outputVal = w.physical[outputMetric];
      }

      return {
        week: w.weekId.replace(/^\d{4}-/, ''),
        weekId: w.weekId,
        inputVal,
        outputVal,
      };
    });
  }, [weeklyCheckIns, timeframe, habits, logs, profile.currentMmr, inputMetric, outputMetric]);

  const inputLabel = INPUT_METRICS.find((m) => m.key === inputMetric)?.label ?? '';
  const outputLabel = outputMetrics.find((m) => m.key === outputMetric)?.label ?? '';
  const isSaved = Boolean(weeklyCheckIns[weekId]);

  const trendInsight = useMemo(() => {
    const validOutputs = correlationSeries.filter((p) => p.outputVal !== null);
    if (validOutputs.length < 2) return null;
    const first = validOutputs[0];
    const last = validOutputs[validOutputs.length - 1];
    const outDelta = Number(((last.outputVal ?? 0) - (first.outputVal ?? 0)).toFixed(2));
    const inDelta = Number((last.inputVal - first.inputVal).toFixed(1));
    return {
      firstWeek: first.weekId,
      lastWeek: last.weekId,
      inDelta,
      outDelta,
    };
  }, [correlationSeries]);

  return (
    <div className="space-y-5">
      {/* Header & Week Selector */}
      <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-white">Weekly Check-In &amp; Review</h2>
              <span
                className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                  isSaved
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                {isSaved ? '+10 MMR Earned ✓' : '+10 MMR Bonus (0 penalty if skipped)'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {formatMonthDay(startDate)} – {formatMonthDay(endDate)} ({weekId}) · Correlate weekly habit inputs with body &amp; mind outputs.
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {weekId !== currentWeekId && (
              <button
                onClick={() => setWeekId(currentWeekId)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-semibold cursor-pointer mr-1"
              >
                <RotateCcw className="w-3 h-3" /> This Week
              </button>
            )}
            <button
              onClick={() => setWeekId((w) => addWeeks(w, -1))}
              className="p-2 rounded-xl bg-[#0E121A] border border-white/[0.08] text-slate-300 hover:text-white cursor-pointer"
              aria-label="Previous week"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 py-1.5 rounded-xl bg-[#0E121A] border border-white/[0.08] text-xs font-semibold text-white tabular-nums">
              {weekId}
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
      </div>

      {/* Auto-Pulled Weekly Context */}
      <div className="bg-gradient-to-br from-[#151A23] to-[#121822] border border-amber-500/20 rounded-2xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <Activity className="w-4 h-4 text-amber-400" />
          <h3 className="text-sm font-bold text-white">
            Auto-Pulled Habit Inputs ({weekId})
          </h3>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div className="p-3 rounded-xl bg-[#0B0E14]/90 border border-white/[0.06]">
            <div className="text-[11px] text-slate-400">Avg MMR</div>
            <div className="text-lg font-extrabold text-amber-300 tabular-nums mt-0.5">
              {autoSummary.avgMmr}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#0B0E14]/90 border border-white/[0.06]">
            <div className="text-[11px] text-slate-400">Gym Days Hit</div>
            <div className="text-lg font-extrabold text-emerald-300 tabular-nums mt-0.5">
              {autoSummary.gymDays} / 7
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#0B0E14]/90 border border-white/[0.06]">
            <div className="text-[11px] text-slate-400">Avg Daily Steps</div>
            <div className="text-lg font-extrabold text-white tabular-nums mt-0.5">
              {autoSummary.avgSteps.toLocaleString()}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#0B0E14]/90 border border-white/[0.06]">
            <div className="text-[11px] text-slate-400">Avg Protein</div>
            <div className="text-lg font-extrabold text-white tabular-nums mt-0.5">
              {autoSummary.avgProtein} g
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#0B0E14]/90 border border-white/[0.06] col-span-2 sm:col-span-1">
            <div className="text-[11px] text-slate-400">SC / RDD Hits</div>
            <div className="text-lg font-extrabold text-sky-300 tabular-nums mt-0.5">
              {autoSummary.scCount} SC · {autoSummary.rddCount} RDD
            </div>
          </div>
        </div>
      </div>

      {/* Main Check-In Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* 1. Physical Outputs */}
          <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HeartPulse className="w-4 h-4 text-rose-400" />
                <h3 className="text-sm font-bold text-white">1. Physical Outputs</h3>
              </div>
              <div className="flex items-center gap-1 bg-[#0E121A] p-0.5 rounded-lg border border-white/[0.08] text-[11px]">
                <button
                  type="button"
                  onClick={() => setWaistUnit('cm')}
                  className={`px-2 py-0.5 rounded cursor-pointer font-semibold ${
                    waistUnit === 'cm' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                  }`}
                >
                  cm
                </button>
                <button
                  type="button"
                  onClick={() => setWaistUnit('in')}
                  className={`px-2 py-0.5 rounded cursor-pointer font-semibold ${
                    waistUnit === 'in' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                  }`}
                >
                  in
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Body Weight (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  inputMode="decimal"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="e.g. 78.5"
                  className="w-full px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-sm text-white tabular-nums focus:outline-none focus:border-amber-400/70"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Waist ({waistUnit})
                </label>
                <input
                  type="number"
                  step="0.1"
                  inputMode="decimal"
                  value={waist}
                  onChange={(e) => setWaist(e.target.value)}
                  placeholder={waistUnit === 'cm' ? 'e.g. 84.0' : 'e.g. 33.0'}
                  className="w-full px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-sm text-white tabular-nums focus:outline-none focus:border-amber-400/70"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Body Fat % (opt.)</label>
                <input
                  type="number"
                  step="0.1"
                  inputMode="decimal"
                  value={bodyFatPct}
                  onChange={(e) => setBodyFatPct(e.target.value)}
                  placeholder="e.g. 15.5"
                  className="w-full px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-sm text-white tabular-nums focus:outline-none focus:border-amber-400/70"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Resting HR (bpm)</label>
                <input
                  type="number"
                  step="1"
                  inputMode="numeric"
                  value={rhr}
                  onChange={(e) => setRhr(e.target.value)}
                  placeholder="e.g. 58"
                  className="w-full px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-sm text-white tabular-nums focus:outline-none focus:border-amber-400/70"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-xs text-slate-400 mb-1">
                  Blood Pressure (Systolic / Diastolic mmHg)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="1"
                    inputMode="numeric"
                    value={bpSys}
                    onChange={(e) => setBpSys(e.target.value)}
                    placeholder="Sys (118)"
                    className="w-full px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-sm text-white tabular-nums focus:outline-none focus:border-amber-400/70"
                  />
                  <span className="text-slate-500 font-bold">/</span>
                  <input
                    type="number"
                    step="1"
                    inputMode="numeric"
                    value={bpDia}
                    onChange={(e) => setBpDia(e.target.value)}
                    placeholder="Dia (76)"
                    className="w-full px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-sm text-white tabular-nums focus:outline-none focus:border-amber-400/70"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 2. Subjective State Sliders (1-5 Scale) */}
          <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-4 space-y-3.5">
            <h3 className="text-sm font-bold text-white">2. Subjective State (1–5 Scale)</h3>

            <div className="space-y-3">
              {STATE_FIELDS.map(({ key, label }) => {
                const valueMap = { energy, social, purpose, sleep };
                const setterMap = {
                  energy: setEnergy,
                  social: setSocial,
                  purpose: setPurpose,
                  sleep: setSleep,
                };
                const currentVal = valueMap[key];
                const setVal = setterMap[key];

                return (
                  <div key={key}>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-300 font-medium">{label}</span>
                      <span className="font-bold text-amber-300 tabular-nums">
                        {currentVal} / 5
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setVal(n)}
                          className={`py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                            currentVal === n
                              ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.25)]'
                              : currentVal > n
                              ? 'bg-amber-500/15 border-amber-500/30 text-amber-200'
                              : 'bg-[#0B0E14] border-white/[0.08] text-slate-400 hover:border-white/20'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 3. 3-Line Tactical Review + 4. Weekly-Only Tasks */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-white">3. 3-Line Tactical Review</h3>
            <div>
              <label className="block text-xs text-emerald-300 font-semibold mb-1">
                Biggest Win
              </label>
              <input
                type="text"
                value={biggestWin}
                onChange={(e) => setBiggestWin(e.target.value)}
                placeholder="What clicked best this week?"
                className="w-full px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400/60"
              />
            </div>
            <div>
              <label className="block text-xs text-rose-300 font-semibold mb-1">
                Main Bottleneck
              </label>
              <input
                type="text"
                value={bottleneck}
                onChange={(e) => setBottleneck(e.target.value)}
                placeholder="Where did friction or drift happen?"
                className="w-full px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-rose-400/60"
              />
            </div>
            <div>
              <label className="block text-xs text-amber-300 font-semibold mb-1">
                One Tweak for Next Week
              </label>
              <input
                type="text"
                value={nextWeekTweak}
                onChange={(e) => setNextWeekTweak(e.target.value)}
                placeholder="Single concrete adjustment for next week"
                className="w-full px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400/60"
              />
            </div>
          </div>

          {/* 4. Optional Weekly-Only Habits */}
          <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-4 flex flex-col justify-between space-y-3">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">4. Weekly-Only Habits</h3>
                <span className="text-[11px] text-slate-400">Doesn&apos;t clutter daily view</span>
              </div>

              <div className="space-y-1.5">
                {weeklyTasks.map((task, idx) => (
                  <div
                    key={`${task.label}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/[0.06]"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setWeeklyTasks((prev) =>
                          prev.map((t, i) =>
                            i === idx ? { ...t, completed: !t.completed } : t
                          )
                        )
                      }
                      className="flex items-center gap-2.5 text-left flex-1 cursor-pointer"
                    >
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                          task.completed
                            ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                            : 'border-slate-600'
                        }`}
                      >
                        {task.completed && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <span
                        className={`text-xs sm:text-sm ${
                          task.completed
                            ? 'text-emerald-200 line-through decoration-emerald-400/50'
                            : 'text-slate-200'
                        }`}
                      >
                        {task.label}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setWeeklyTasks((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                      aria-label="Remove weekly task"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newTaskLabel}
                  onChange={(e) => setNewTaskLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddWeeklyTask();
                    }
                  }}
                  placeholder="Add weekly task (e.g. Sunday meal prep)..."
                  className="flex-1 px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400/60"
                />
                <button
                  type="button"
                  onClick={handleAddWeeklyTask}
                  className="p-2 rounded-xl bg-[#0E121A] border border-white/10 text-slate-200 hover:border-amber-400/60 hover:text-amber-300 cursor-pointer"
                  aria-label="Add task"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={updateTemplates}
                  onChange={(e) => setUpdateTemplates(e.target.checked)}
                  className="rounded border-slate-600 bg-[#0B0E14] text-amber-500"
                />
                Save task list as default template
              </label>

              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs sm:text-sm hover:bg-amber-400 transition-colors cursor-pointer shadow-[0_0_18px_rgba(245,158,11,0.25)]"
              >
                <Save className="w-4 h-4" />
                {isSaved ? 'Update Check-In' : 'Save Check-In (+10 MMR)'}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* 6. Input-to-Output Correlation Charts */}
      <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-white">
                Input-to-Output Correlation Analysis
              </h3>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Compare weekly habit discipline against physical biometrics and subjective state scores.
            </p>
          </div>

          <div className="flex items-center gap-1 bg-[#0E121A] p-1 rounded-xl border border-white/[0.07]">
            {(['4W', '12W', 'ALL'] as const).map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  timeframe === tf ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                {tf === 'ALL' ? 'All Time' : tf}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-amber-300 mb-1">
              Habit Input (Left Axis / Bars)
            </label>
            <select
              value={inputMetric}
              onChange={(e) => setInputMetric(e.target.value as InputMetricKey)}
              className="w-full px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-xs sm:text-sm text-white focus:outline-none focus:border-amber-400/70"
            >
              {INPUT_METRICS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-emerald-300 mb-1">
              Biometric / State Output (Right Axis / Line)
            </label>
            <select
              value={outputMetric}
              onChange={(e) => setOutputMetric(e.target.value as OutputMetricKey)}
              className="w-full px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-xs sm:text-sm text-white focus:outline-none focus:border-emerald-400/70"
            >
              {outputMetrics.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {trendInsight && (
          <div className="px-3 py-2 rounded-xl bg-[#0E121A] border border-white/[0.06] text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2">
            <span>
              Window: <strong className="text-white">{trendInsight.firstWeek}</strong> →{' '}
              <strong className="text-white">{trendInsight.lastWeek}</strong>
            </span>
            <span className="tabular-nums">
              {inputLabel}:{' '}
              <strong className="text-amber-300">
                {trendInsight.inDelta > 0 ? `+${trendInsight.inDelta}` : trendInsight.inDelta}
              </strong>{' '}
              · {outputLabel}:{' '}
              <strong className="text-emerald-300">
                {trendInsight.outDelta > 0 ? `+${trendInsight.outDelta}` : trendInsight.outDelta}
              </strong>
            </span>
          </div>
        )}

        {correlationSeries.length === 0 ? (
          <div className="h-56 flex items-center justify-center text-xs sm:text-sm text-slate-400 bg-[#0B0E14]/60 rounded-xl border border-white/[0.05] p-4 text-center">
            Save at least one Weekly Check-In above (or load 21-day sample data in MMR &amp; Sync) to plot input-to-output trends.
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={correlationSeries}
                margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="week" stroke="#64748B" fontSize={11} />
                <YAxis
                  yAxisId="left"
                  stroke="#F59E0B"
                  fontSize={11}
                  domain={['auto', 'auto']}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  stroke="#10B981"
                  fontSize={11}
                  domain={
                    outputMetric === 'energy' ||
                    outputMetric === 'social' ||
                    outputMetric === 'purpose' ||
                    outputMetric === 'sleep' ||
                    outputMetric === 'stateAvg'
                      ? [1, 5]
                      : ['auto', 'auto']
                  }
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0E121A',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  yAxisId="left"
                  dataKey="inputVal"
                  name={inputLabel}
                  fill="#F59E0B"
                  fillOpacity={0.65}
                  radius={[6, 6, 0, 0]}
                  barSize={28}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="outputVal"
                  name={outputLabel}
                  stroke="#10B981"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#10B981' }}
                  connectNulls
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
};
