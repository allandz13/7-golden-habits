import React, { useEffect, useState } from 'react';
import { CalendarPlus, Sparkles, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { addDays, formatFullDateLabel } from '../utils/date';

interface PlanTomorrowDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const PlanTomorrowDrawer: React.FC<PlanTomorrowDrawerProps> = ({ open, onClose }) => {
  const { activeHabits, logs, todayStr, saveTomorrowMissions } = useApp();
  const tomorrowStr = addDays(todayStr, 1);

  const missionHabits = activeHabits.filter((h) => h.type === 'note_tick');
  const [notes, setNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    const tomorrowLog = logs[tomorrowStr];
    const initial: Record<string, string> = {};
    for (const h of missionHabits) {
      initial[h.id] = tomorrowLog?.entries?.[h.id]?.note ?? '';
    }
    setNotes(initial);
  }, [open, tomorrowStr, logs]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveTomorrowMissions(tomorrowStr, notes);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-lg bg-[#151A23] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-2xl p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center">
              <CalendarPlus className="w-4 h-4 text-amber-400" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Plan Tomorrow&apos;s Missions</h3>
              <p className="text-xs text-slate-400">{formatFullDateLabel(tomorrowStr)}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
            aria-label="Close drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          {missionHabits.length === 0 ? (
            <p className="text-sm text-slate-400 py-4 text-center">
              No active Dynamic Mission (`note_tick`) habits configured.
            </p>
          ) : (
            missionHabits.map((h) => (
              <div key={h.id} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-200">{h.title}</label>
                  {h.dynamicBonus && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-amber-300">
                      <Sparkles className="w-3 h-3" /> +3 MMR when ticked
                    </span>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={notes[h.id] ?? ''}
                  onChange={(e) => setNotes((prev) => ({ ...prev, [h.id]: e.target.value }))}
                  placeholder={h.placeholder || `Set tomorrow's brief for ${h.title}...`}
                  className="w-full px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400/70 resize-none"
                />
              </div>
            ))
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[#0E121A] border border-white/10 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 transition-colors cursor-pointer"
            >
              Save Tomorrow&apos;s Briefs
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
