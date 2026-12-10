import React, { useEffect, useMemo, useRef } from 'react';
import { Calendar, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { addDays, formatShortWeekday, parseLocalDate } from '../utils/date';

export const DateStrip: React.FC = () => {
  const { selectedDate, setSelectedDate, todayStr, logs, breakdowns } = useApp();
  const dateInputRef = useRef<HTMLInputElement | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const selectedBtnRef = useRef<HTMLButtonElement | null>(null);

  // Build 15-day window centered cleanly around selectedDate (-10 to +4)
  const visibleDates = useMemo(() => {
    const arr: string[] = [];
    for (let offset = -10; offset <= 4; offset++) {
      arr.push(addDays(selectedDate, offset));
    }
    return arr;
  }, [selectedDate]);

  // Keep selected date centered in the horizontal strip without scrolling the whole page
  useEffect(() => {
    const container = stripRef.current;
    const btn = selectedBtnRef.current;
    if (!container || !btn) return;
    const targetLeft = btn.offsetLeft - container.clientWidth / 2 + btn.clientWidth / 2;
    container.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: 'smooth',
    });
  }, [selectedDate]);

  const getDotClass = (dateStr: string): string => {
    const log = logs[dateStr];
    const bd = breakdowns[dateStr];

    if (dateStr > todayStr) {
      // Check if future date has pre-planned notes
      const hasPlannedNote =
        log && Object.values(log.entries).some((e) => e.note.trim().length > 0);
      return hasPlannedNote ? 'bg-amber-400/80' : 'bg-slate-700/60';
    }

    if (log?.isRestDay) return 'bg-sky-400';
    if (!bd || bd.isPendingToday) return 'bg-slate-600';
    if (bd.completionPct >= 75) return 'bg-emerald-400';
    if (bd.completionPct >= 40) return 'bg-amber-400';
    return 'bg-rose-400';
  };

  const monthHeading = parseLocalDate(selectedDate).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-3 sm:p-4 min-w-0">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-slate-200">{monthHeading}</h2>
          {selectedDate !== todayStr && (
            <button
              onClick={() => setSelectedDate(todayStr)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-medium hover:bg-amber-500/25 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Jump to Today
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setSelectedDate(addDays(selectedDate, -1))}
            className="p-1.5 rounded-lg bg-[#0E121A] border border-white/[0.07] text-slate-400 hover:text-white hover:border-white/20 transition-colors cursor-pointer"
            aria-label="Previous day"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="relative">
            <button
              onClick={() => {
                if (dateInputRef.current?.showPicker) {
                  dateInputRef.current.showPicker();
                } else {
                  dateInputRef.current?.click();
                }
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0E121A] border border-white/[0.07] text-xs font-medium text-slate-300 hover:text-white hover:border-white/20 transition-colors cursor-pointer"
              title="Pick any date"
            >
              <Calendar className="w-3.5 h-3.5 text-amber-400" />
              <span className="tabular-nums">{selectedDate}</span>
            </button>
            <input
              ref={dateInputRef}
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              className="sr-only"
              aria-label="Select date from calendar"
            />
          </div>

          <button
            onClick={() => setSelectedDate(addDays(selectedDate, 1))}
            className="p-1.5 rounded-lg bg-[#0E121A] border border-white/[0.07] text-slate-400 hover:text-white hover:border-white/20 transition-colors cursor-pointer"
            aria-label="Next day"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Horizontal scrollable pills */}
      <div ref={stripRef} className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {visibleDates.map((dateStr) => {
          const isSelected = dateStr === selectedDate;
          const isToday = dateStr === todayStr;
          const isFuture = dateStr > todayStr;
          const dayNum = Number(dateStr.slice(-2));
          const weekday = formatShortWeekday(dateStr);

          return (
            <button
              key={dateStr}
              ref={isSelected ? selectedBtnRef : undefined}
              onClick={() => setSelectedDate(dateStr)}
              className={`shrink-0 w-12 sm:w-14 py-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                isSelected
                  ? 'bg-amber-500/15 border-amber-400/60 text-white shadow-[0_0_14px_rgba(245,158,11,0.16)]'
                  : isToday
                  ? 'bg-[#1C222E] border-emerald-500/35 text-slate-200 hover:border-emerald-400/60'
                  : isFuture
                  ? 'bg-[#0E121A]/70 border-white/[0.05] text-slate-400 hover:border-white/15'
                  : 'bg-[#0E121A] border-white/[0.06] text-slate-300 hover:border-white/20'
              }`}
            >
              <span
                className={`text-[10px] font-semibold uppercase tracking-wider ${
                  isSelected
                    ? 'text-amber-300'
                    : isToday
                    ? 'text-emerald-400'
                    : 'text-slate-500'
                }`}
              >
                {isToday ? 'Today' : weekday}
              </span>
              <span className="text-sm font-bold tabular-nums">{dayNum}</span>
              <span className={`w-1.5 h-1.5 rounded-full ${getDotClass(dateStr)}`} />
            </button>
          );
        })}
      </div>
    </div>
  );
};
