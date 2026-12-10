import React, { useMemo, useRef, useState } from 'react';
import {
  Cloud,
  Database,
  Download,
  FileSpreadsheet,
  FileUp,
  HelpCircle,
  LogIn,
  LogOut,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trophy,
  Upload,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { addDays } from '../utils/date';
import { getRankForMmr, RANK_TIERS } from '../utils/mmr';
import {
  AppBackupPayload,
  exportAppBackupJson,
  exportDailyLogsCsv,
  exportWeeklyCheckInsCsv,
  validateAndParseBackupJson,
} from '../utils/portability';
import { FirebaseWebConfig } from '../lib/firebase';
import { RankBadge } from './RankBadge';

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const MmrSettingsView: React.FC = () => {
  const {
    profile,
    habits,
    logs,
    weeklyCheckIns,
    todayStr,
    authUser,
    firebaseConfigured,
    firebaseConfigSource,
    syncStatus,
    signInGoogle,
    signOut,
    saveRuntimeFirebase,
    importJsonBackup,
    importCsvLogs,
    loadDemoHistory,
    resetAllData,
    showToast,
  } = useApp();

  const [mmrRange, setMmrRange] = useState<'30D' | '90D' | 'ALL'>('30D');
  const [pendingJsonBackup, setPendingJsonBackup] = useState<AppBackupPayload | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showConfigForm, setShowConfigForm] = useState(false);

  const [fbApiKey, setFbApiKey] = useState('');
  const [fbAuthDomain, setFbAuthDomain] = useState('');
  const [fbProjectId, setFbProjectId] = useState('');
  const [fbStorageBucket, setFbStorageBucket] = useState('');
  const [fbMessagingId, setFbMessagingId] = useState('');
  const [fbAppId, setFbAppId] = useState('');

  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const rankInfo = getRankForMmr(profile.currentMmr);

  const mmrSeries = useMemo(() => {
    const sortedDates = Object.keys(logs)
      .filter((d) => d <= todayStr)
      .sort();

    if (sortedDates.length === 0) {
      return [{ date: todayStr.slice(5), fullDate: todayStr, mmr: profile.currentMmr, delta: 0 }];
    }

    const cutoff =
      mmrRange === '30D'
        ? addDays(todayStr, -29)
        : mmrRange === '90D'
        ? addDays(todayStr, -89)
        : '0000-00-00';

    const filtered = sortedDates.filter((d) => d >= cutoff);
    return filtered.map((d) => ({
      date: d.slice(5),
      fullDate: d,
      mmr: logs[d].mmrAfter,
      delta: logs[d].mmrDelta,
    }));
  }, [logs, todayStr, mmrRange, profile.currentMmr]);

  const { minY, maxY, visibleThresholds } = useMemo(() => {
    const vals = mmrSeries.map((p) => p.mmr);
    const lo = Math.min(...vals, profile.currentMmr);
    const hi = Math.max(...vals, profile.currentMmr);
    const padLo = Math.max(0, Math.floor((lo - 100) / 100) * 100);
    const padHi = Math.ceil((hi + 150) / 100) * 100;
    const thresholds = RANK_TIERS.filter(
      (t) => t.minMmr > 0 && t.minMmr >= padLo - 100 && t.minMmr <= padHi + 100
    );
    return { minY: padLo, maxY: padHi, visibleThresholds: thresholds };
  }, [mmrSeries, profile.currentMmr]);

  const handleExportJson = () => {
    const json = exportAppBackupJson({ profile, habits, logs, weeklyCheckIns });
    downloadTextFile(`7-golden-habits-backup-${todayStr}.json`, json, 'application/json');
    showToast('Exported lossless JSON backup.', 'success');
  };

  const handleExportDailyCsv = () => {
    const csv = exportDailyLogsCsv({ habits, logs });
    downloadTextFile(`7-golden-habits-daily-${todayStr}.csv`, csv, 'text/csv;charset=utf-8');
    showToast('Exported Daily Logs CSV.', 'success');
  };

  const handleExportWeeklyCsv = () => {
    const csv = exportWeeklyCheckInsCsv(weeklyCheckIns);
    downloadTextFile(`7-golden-habits-weekly-${todayStr}.csv`, csv, 'text/csv;charset=utf-8');
    showToast('Exported Weekly Check-Ins CSV.', 'success');
  };

  const handleJsonFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const res = validateAndParseBackupJson(text);
    if (!res.ok) {
      showToast(res.error, 'error');
      return;
    }
    setPendingJsonBackup(res.data);
  };

  const handleCsvFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    importCsvLogs(text);
  };

  const handleSaveFirebaseConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbApiKey.trim() || !fbAuthDomain.trim() || !fbProjectId.trim() || !fbAppId.trim()) {
      showToast('Please enter API Key, Auth Domain, Project ID, and App ID.', 'warning');
      return;
    }
    const cfg: FirebaseWebConfig = {
      apiKey: fbApiKey.trim(),
      authDomain: fbAuthDomain.trim(),
      projectId: fbProjectId.trim(),
      storageBucket: fbStorageBucket.trim(),
      messagingSenderId: fbMessagingId.trim(),
      appId: fbAppId.trim(),
    };
    saveRuntimeFirebase(cfg);
  };

  return (
    <div className="space-y-5">
      {/* Rank Overview & Formula Summary */}
      <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <RankBadge rankId={rankInfo.current.id} size={64} />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-2xl font-black text-white tabular-nums">
                  {profile.currentMmr.toLocaleString()} MMR
                </h2>
                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${rankInfo.current.badgeClass}`}
                >
                  {rankInfo.current.name}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">{rankInfo.current.description}</p>
              <div className="flex items-center gap-4 mt-2 text-xs text-slate-300 tabular-nums">
                <span>
                  Peak: <strong className="text-amber-300">{profile.highestMmr}</strong>
                </span>
                <span>
                  Win Streak: <strong className="text-emerald-300">{profile.currentStreak}d</strong>
                </span>
                <span>
                  Best Streak: <strong className="text-white">{profile.bestStreak}d</strong>
                </span>
              </div>
            </div>
          </div>

          <div className="text-xs bg-[#0E121A] border border-white/[0.07] rounded-xl p-3 space-y-1 max-w-xs">
            <div className="font-bold text-amber-300 flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5" /> MMR Scoring Rules
            </div>
            <p className="text-slate-400 leading-relaxed">
              100%: <span className="text-emerald-300">+25</span> · 75–99%:{' '}
              <span className="text-emerald-300">+15</span> · 55–74%:{' '}
              <span className="text-emerald-300">+5</span> · 40–54%: 0 · 20–39%:{' '}
              <span className="text-rose-300">-15</span> · &lt;20%:{' '}
              <span className="text-rose-300">-25</span>
            </p>
            <p className="text-slate-400 leading-relaxed">
              +3/mission note (max +6) · 5d+ ≥80% = <strong className="text-amber-300">1.25x</strong> · Check-In{' '}
              <span className="text-emerald-300">+10</span>
            </p>
          </div>
        </div>

        {/* All 8 Rank Tiers */}
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 mt-5 pt-4 border-t border-white/[0.06]">
          {RANK_TIERS.map((tier) => {
            const isCurrent = tier.id === rankInfo.current.id;
            return (
              <div
                key={tier.id}
                className={`p-2 rounded-xl border text-center flex flex-col items-center gap-1 transition-all ${
                  isCurrent
                    ? 'bg-amber-500/12 border-amber-400/50 shadow-[0_0_16px_rgba(245,158,11,0.16)]'
                    : 'bg-[#0E121A] border-white/[0.05] opacity-75'
                }`}
              >
                <RankBadge rankId={tier.id} size={28} />
                <div className="text-[11px] font-bold text-white leading-tight">{tier.name}</div>
                <div className="text-[10px] text-slate-400 tabular-nums">
                  {tier.maxMmr ? `${tier.minMmr}–${tier.maxMmr}` : `${tier.minMmr}+`}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* MMR History Graph */}
      <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold text-white">MMR Progression Timeline</h3>
          </div>
          <div className="flex items-center gap-1 bg-[#0E121A] p-1 rounded-xl border border-white/[0.07]">
            {(['30D', '90D', 'ALL'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setMmrRange(r)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  mmrRange === r ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                {r === 'ALL' ? 'All Time' : r}
              </button>
            ))}
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={mmrSeries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="date" stroke="#64748B" fontSize={11} />
              <YAxis domain={[minY, maxY]} stroke="#64748B" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0E121A',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '12px',
                  fontSize: '12px',
                }}
              />
              {visibleThresholds.map((tier) => (
                <ReferenceLine
                  key={tier.id}
                  y={tier.minMmr}
                  stroke={tier.accentColor}
                  strokeOpacity={0.5}
                  strokeDasharray="4 4"
                  label={{
                    value: `${tier.name} (${tier.minMmr})`,
                    fill: tier.accentColor,
                    fontSize: 10,
                    position: 'insideTopRight',
                  }}
                />
              ))}
              <Line
                type="monotone"
                dataKey="mmr"
                name="MMR"
                stroke="#F59E0B"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#FBBF24' }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Universal Cross-Device Cloud Sync */}
      <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/35 flex items-center justify-center">
              <Cloud className="w-5 h-5 text-sky-400" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white">
                Universal Cross-Device Cloud Sync (Firebase)
              </h3>
              <p className="text-xs text-slate-400">
                {authUser
                  ? `Signed in as ${authUser.displayName || authUser.email} · Status: ${syncStatus}`
                  : firebaseConfigured
                  ? `Firebase ready (${firebaseConfigSource === 'env' ? '.env' : 'saved config'}) — sign in with Google to sync across devices.`
                  : 'Currently running in LocalStorage Offline Mode. Works out-of-the-box — connect Firebase anytime for multi-device sync.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {authUser ? (
              <button
                onClick={signOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0E121A] border border-white/10 text-xs font-semibold text-slate-200 hover:border-rose-500/40 hover:text-rose-300 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            ) : firebaseConfigured ? (
              <button
                onClick={signInGoogle}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In with Google
              </button>
            ) : (
              <button
                onClick={() => setShowConfigForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500/15 border border-sky-500/40 text-sky-300 text-xs font-semibold hover:bg-sky-500/25 cursor-pointer"
              >
                <Cloud className="w-3.5 h-3.5" />
                Connect Firebase
              </button>
            )}
          </div>
        </div>

        {(showConfigForm || (!firebaseConfigured && firebaseConfigSource === 'none' && showConfigForm)) && (
          <form
            onSubmit={handleSaveFirebaseConfig}
            className="p-4 rounded-xl bg-[#0E121A] border border-white/[0.08] space-y-3"
          >
            <p className="text-xs text-slate-400">
              Set <code className="text-amber-300">VITE_FIREBASE_*</code> environment variables in{' '}
              <code className="text-slate-200">.env.local</code>, or paste your Firebase Web App credentials below to connect immediately:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={fbApiKey}
                onChange={(e) => setFbApiKey(e.target.value)}
                placeholder="apiKey (VITE_FIREBASE_API_KEY)"
                className="px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-xs text-white"
              />
              <input
                type="text"
                value={fbAuthDomain}
                onChange={(e) => setFbAuthDomain(e.target.value)}
                placeholder="authDomain (project.firebaseapp.com)"
                className="px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-xs text-white"
              />
              <input
                type="text"
                value={fbProjectId}
                onChange={(e) => setFbProjectId(e.target.value)}
                placeholder="projectId"
                className="px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-xs text-white"
              />
              <input
                type="text"
                value={fbAppId}
                onChange={(e) => setFbAppId(e.target.value)}
                placeholder="appId"
                className="px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-xs text-white"
              />
              <input
                type="text"
                value={fbStorageBucket}
                onChange={(e) => setFbStorageBucket(e.target.value)}
                placeholder="storageBucket (optional)"
                className="px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-xs text-white"
              />
              <input
                type="text"
                value={fbMessagingId}
                onChange={(e) => setFbMessagingId(e.target.value)}
                placeholder="messagingSenderId (optional)"
                className="px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-xs text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConfigForm(false)}
                className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-sky-500 text-slate-950 font-bold text-xs hover:bg-sky-400 cursor-pointer"
              >
                Save &amp; Connect
              </button>
            </div>
          </form>
        )}

        {firebaseConfigSource === 'runtime' && !authUser && (
          <div className="flex justify-end">
            <button
              onClick={() => saveRuntimeFirebase(null)}
              className="text-xs text-slate-500 hover:text-rose-300 cursor-pointer"
            >
              Clear saved Firebase config
            </button>
          </div>
        )}
      </div>

      {/* Data Portability (JSON & CSV) */}
      <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm sm:text-base font-bold text-white">
            Data Portability (JSON &amp; CSV)
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <button
            onClick={handleExportJson}
            className="flex items-center gap-3 p-3.5 rounded-xl bg-[#0E121A] border border-white/[0.08] hover:border-emerald-500/40 text-left transition-colors cursor-pointer"
          >
            <Download className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <div className="text-xs sm:text-sm font-bold text-white">Export Full JSON</div>
              <div className="text-[11px] text-slate-400">
                Lossless backup of habits, logs, check-ins &amp; MMR
              </div>
            </div>
          </button>

          <button
            onClick={() => jsonInputRef.current?.click()}
            className="flex items-center gap-3 p-3.5 rounded-xl bg-[#0E121A] border border-white/[0.08] hover:border-amber-500/40 text-left transition-colors cursor-pointer"
          >
            <Upload className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <div className="text-xs sm:text-sm font-bold text-white">Import JSON Backup</div>
              <div className="text-[11px] text-slate-400">
                Schema-validated Merge or Overwrite restore
              </div>
            </div>
          </button>

          <button
            onClick={handleExportDailyCsv}
            className="flex items-center gap-3 p-3.5 rounded-xl bg-[#0E121A] border border-white/[0.08] hover:border-sky-500/40 text-left transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-5 h-5 text-sky-400 shrink-0" />
            <div>
              <div className="text-xs sm:text-sm font-bold text-white">Export Daily CSV</div>
              <div className="text-[11px] text-slate-400">
                Flattened daily values, ticks &amp; notes
              </div>
            </div>
          </button>

          <button
            onClick={handleExportWeeklyCsv}
            className="flex items-center gap-3 p-3.5 rounded-xl bg-[#0E121A] border border-white/[0.08] hover:border-sky-500/40 text-left transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-5 h-5 text-violet-400 shrink-0" />
            <div>
              <div className="text-xs sm:text-sm font-bold text-white">Export Weekly CSV</div>
              <div className="text-[11px] text-slate-400">
                Biometrics, 1–5 scores &amp; weekly auto-summaries
              </div>
            </div>
          </button>

          <button
            onClick={() => csvInputRef.current?.click()}
            className="flex items-center gap-3 p-3.5 rounded-xl bg-[#0E121A] border border-white/[0.08] hover:border-amber-500/40 text-left transition-colors cursor-pointer"
          >
            <FileUp className="w-5 h-5 text-amber-300 shrink-0" />
            <div>
              <div className="text-xs sm:text-sm font-bold text-white">Import Daily CSV</div>
              <div className="text-[11px] text-slate-400">
                Maps columns to habits or creates missing ones
              </div>
            </div>
          </button>
        </div>

        <input
          ref={jsonInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleJsonFilePick}
          className="hidden"
        />
        <input
          ref={csvInputRef}
          type="file"
          accept=".csv,text/csv"
          onChange={handleCsvFilePick}
          className="hidden"
        />
      </div>

      {/* Sandbox / Demo / Reset Utilities */}
      <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-white">Workspace Tools</h3>
          <p className="text-xs text-slate-400">
            Load a realistic 21-day sample history to preview charts, or reset cleanly back to Day 1.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={loadDemoHistory}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Load 21-Day Demo History
          </button>

          <button
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0E121A] border border-rose-500/30 text-xs font-semibold text-rose-300 hover:bg-rose-950/40 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset All Data
          </button>
        </div>
      </div>

      {/* JSON Merge / Overwrite Choice Modal */}
      {pendingJsonBackup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[#151A23] border border-white/15 rounded-2xl p-5 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white">Import JSON Backup</h3>
            <div className="p-3 rounded-xl bg-[#0E121A] border border-white/[0.07] text-xs text-slate-300 space-y-1">
              <div>
                Habits in backup: <strong className="text-white">{pendingJsonBackup.habits.length}</strong>
              </div>
              <div>
                Daily logs: <strong className="text-white">{Object.keys(pendingJsonBackup.logs).length}</strong>
              </div>
              <div>
                Weekly Check-Ins:{' '}
                <strong className="text-white">
                  {Object.keys(pendingJsonBackup.weeklyCheckIns).length}
                </strong>
              </div>
            </div>
            <p className="text-xs text-slate-400">
              Choose whether to <strong className="text-slate-200">Merge</strong> this backup with your existing workspace or{' '}
              <strong className="text-rose-300">Overwrite</strong> all current local/cloud data.
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                onClick={() => setPendingJsonBackup(null)}
                className="px-3.5 py-2 rounded-xl bg-[#0E121A] border border-white/10 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  importJsonBackup('merge', pendingJsonBackup);
                  setPendingJsonBackup(null);
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 cursor-pointer"
              >
                Merge
              </button>
              <button
                onClick={() => {
                  importJsonBackup('overwrite', pendingJsonBackup);
                  setPendingJsonBackup(null);
                }}
                className="px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 cursor-pointer"
              >
                Overwrite
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Reset Modal */}
      {confirmReset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[#151A23] border border-rose-500/35 rounded-2xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-rose-400">
              <ShieldAlert className="w-5 h-5" />
              <h3 className="text-base font-bold text-white">Reset Workspace?</h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-300">
              This clears all daily logs, custom habits, and weekly check-ins, restoring the default 7 Golden Habits at 1000 MMR. Export a JSON backup first if you want to save your history.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmReset(false)}
                className="px-4 py-2 rounded-xl bg-[#0E121A] border border-white/10 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  resetAllData();
                  setConfirmReset(false);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-500 cursor-pointer"
              >
                Yes, Reset Everything
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
