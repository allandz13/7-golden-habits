import React, { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Edit3,
  GripVertical,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { NewHabitInput, useApp } from '../context/AppContext';
import { Habit, HabitType } from '../types';

interface EditableSubHabit {
  key: string;
  originalName: string | null;
  value: string;
}

const TYPE_LABELS: Record<HabitType, string> = {
  boolean: 'Tick (Boolean)',
  numeric: 'Numeric (Target + Floor)',
  note_tick: 'Dynamic Mission (Note + Tick)',
  chain: 'Checklist Chain (Sub-Habits)',
};

export const HabitManagerView: React.FC = () => {
  const {
    activeHabits,
    archivedHabits,
    addHabit,
    updateHabit,
    reorderHabits,
    archiveHabit,
    restoreHabit,
    deleteHabit,
    openHabitDrilldown,
  } = useApp();

  const [subTab, setSubTab] = useState<'active' | 'archived'>('active');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Habit | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [type, setType] = useState<HabitType>('boolean');
  const [target, setTarget] = useState<string>('100');
  const [floor, setFloor] = useState<string>('');
  const [unit, setUnit] = useState<string>('');
  const [subHabitRows, setSubHabitRows] = useState<EditableSubHabit[]>([
    { key: 'init_1', originalName: null, value: 'Step 1' },
    { key: 'init_2', originalName: null, value: 'Step 2' },
  ]);
  const [newSubItem, setNewSubItem] = useState('');
  const [dynamicBonus, setDynamicBonus] = useState<boolean>(true);
  const [placeholder, setPlaceholder] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  const openCreateModal = () => {
    setEditingHabit(null);
    setTitle('');
    setType('boolean');
    setTarget('100');
    setFloor('');
    setUnit('');
    setSubHabitRows([
      { key: `new_1_${Date.now()}`, originalName: null, value: 'Item 1' },
      { key: `new_2_${Date.now()}`, originalName: null, value: 'Item 2' },
    ]);
    setNewSubItem('');
    setDynamicBonus(true);
    setPlaceholder('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (h: Habit) => {
    setEditingHabit(h);
    setTitle(h.title);
    setType(h.type);
    setTarget(h.target !== null ? String(h.target) : '');
    setFloor(h.floor !== null ? String(h.floor) : '');
    setUnit(h.unit || '');
    setSubHabitRows(
      h.subHabits.length > 0
        ? h.subHabits.map((name, idx) => ({
            key: `orig_${idx}_${name}`,
            originalName: name,
            value: name,
          }))
        : []
    );
    setNewSubItem('');
    setDynamicBonus(h.dynamicBonus);
    setPlaceholder(h.placeholder || '');
    setFormError(null);
    setModalOpen(true);
  };

  const handleAddSubItem = () => {
    const trimmed = newSubItem.trim();
    if (!trimmed) return;
    if (subHabitRows.some((r) => r.value.trim() === trimmed)) return;
    setSubHabitRows((prev) => [
      ...prev,
      {
        key: `new_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        originalName: null,
        value: trimmed,
      },
    ]);
    setNewSubItem('');
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError('Please enter a habit title.');
      return;
    }

    let parsedTarget: number | null = null;
    let parsedFloor: number | null = null;

    if (type === 'numeric') {
      const t = Number(target);
      if (!Number.isFinite(t) || t <= 0) {
        setFormError('Target must be a positive number.');
        return;
      }
      parsedTarget = t;
      if (floor.trim() !== '') {
        const f = Number(floor);
        if (!Number.isFinite(f) || f < 0) {
          setFormError('Floor must be 0 or greater.');
          return;
        }
        if (f > t) {
          setFormError('Minimum Viable Floor cannot exceed Target.');
          return;
        }
        parsedFloor = f > 0 ? f : null;
      }
    }

    let cleanedSubHabits: string[] = [];
    const subHabitRenames: Record<string, string> = {};

    if (type === 'chain') {
      const rowsToSave = [...subHabitRows];
      const pendingNew = newSubItem.trim();
      if (pendingNew && !rowsToSave.some((r) => r.value.trim() === pendingNew)) {
        rowsToSave.push({ key: 'pending_add', originalName: null, value: pendingNew });
      }

      const seen = new Set<string>();
      for (const row of rowsToSave) {
        const val = row.value.trim();
        if (!val) continue;
        if (row.originalName !== null && val !== row.originalName) {
          subHabitRenames[row.originalName] = val;
        }
        if (!seen.has(val)) {
          seen.add(val);
          cleanedSubHabits.push(val);
        }
      }

      if (cleanedSubHabits.length === 0) {
        setFormError('Please add at least one sub-habit for a Checklist Chain.');
        return;
      }
    }

    const trimmedPlaceholder = type === 'note_tick' ? placeholder.trim() : '';

    if (editingHabit) {
      const updatedHabit: Habit = {
        ...editingHabit,
        title: title.trim(),
        type,
        target: parsedTarget,
        floor: parsedFloor,
        unit: type === 'numeric' ? unit.trim() : '',
        subHabits: type === 'chain' ? cleanedSubHabits : [],
        dynamicBonus: type === 'note_tick' ? dynamicBonus : false,
        archivedAt: editingHabit.archivedAt ?? null,
      };
      if (trimmedPlaceholder) {
        updatedHabit.placeholder = trimmedPlaceholder;
      } else {
        delete updatedHabit.placeholder;
      }
      updateHabit(updatedHabit, { subHabitRenames });
    } else {
      const input: NewHabitInput = {
        title: title.trim(),
        type,
        target: parsedTarget,
        floor: parsedFloor,
        unit: type === 'numeric' ? unit.trim() : '',
        subHabits: type === 'chain' ? cleanedSubHabits : [],
        dynamicBonus: type === 'note_tick' ? dynamicBonus : false,
        ...(trimmedPlaceholder ? { placeholder: trimmedPlaceholder } : {}),
      };
      addHabit(input);
    }

    setModalOpen(false);
  };

  const moveHabitByIndex = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= activeHabits.length) return;
    const ids = activeHabits.map((h) => h.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(targetIdx, 0, moved);
    reorderHabits(ids);
  };

  const handleDrop = (dropTargetId: string) => {
    if (!draggedId || draggedId === dropTargetId) {
      setDraggedId(null);
      return;
    }
    const ids = activeHabits.map((h) => h.id);
    const fromIdx = ids.indexOf(draggedId);
    const toIdx = ids.indexOf(dropTargetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    reorderHabits(ids);
    setDraggedId(null);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Habit Manager</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Add, edit, reorder, archive, or delete habits. MMR scales automatically to your active list.
          </p>
        </div>

        <button
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs sm:text-sm hover:bg-amber-400 transition-colors cursor-pointer shadow-[0_0_16px_rgba(245,158,11,0.25)]"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          New Habit
        </button>
      </div>

      {/* Sub-Tabs: Active vs Archived */}
      <div className="flex items-center gap-2 bg-[#151A23] border border-white/[0.07] rounded-2xl p-1.5 w-fit">
        <button
          onClick={() => setSubTab('active')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            subTab === 'active'
              ? 'bg-amber-500 text-slate-950'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          Active Habits ({activeHabits.length})
        </button>
        <button
          onClick={() => setSubTab('archived')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            subTab === 'archived'
              ? 'bg-amber-500 text-slate-950'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          Archived Habits ({archivedHabits.length})
        </button>
      </div>

      {/* Active Habits List */}
      {subTab === 'active' && (
        <div className="space-y-2.5">
          {activeHabits.length === 0 ? (
            <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-8 text-center text-sm text-slate-400">
              No active habits. Create a new habit or restore an archived one.
            </div>
          ) : (
            activeHabits.map((habit, index) => (
              <div
                key={habit.id}
                draggable
                onDragStart={() => setDraggedId(habit.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDrop(habit.id)}
                onDragEnd={() => setDraggedId(null)}
                className={`bg-[#151A23] border rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 transition-all ${
                  draggedId === habit.id
                    ? 'border-amber-400/70 opacity-60'
                    : 'border-white/[0.07] hover:border-white/[0.14]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div
                    className="hidden sm:flex text-slate-600 hover:text-slate-300 cursor-grab active:cursor-grabbing"
                    title="Drag to reorder"
                  >
                    <GripVertical className="w-4 h-4" />
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        onClick={() => openHabitDrilldown(habit.id)}
                        className="text-sm sm:text-base font-bold text-white hover:text-amber-300 text-left cursor-pointer"
                      >
                        {habit.title}
                      </button>
                      <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-white/[0.05] text-slate-300 border border-white/10">
                        {habit.type}
                      </span>
                      {habit.type === 'note_tick' && habit.dynamicBonus && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          <Sparkles className="w-2.5 h-2.5" /> +3 MMR
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5 truncate">
                      {habit.type === 'numeric'
                        ? `Target: ${habit.target?.toLocaleString()} ${habit.unit}${
                            habit.floor
                              ? ` · MVF Floor: ${habit.floor.toLocaleString()} ${habit.unit}`
                              : ''
                          }`
                        : habit.type === 'chain'
                        ? `${habit.subHabits.length} sub-habits: ${habit.subHabits.join(', ')}`
                        : habit.type === 'note_tick'
                        ? habit.placeholder || 'Mission note + completion tick'
                        : 'Binary completion tick'}
                    </p>
                  </div>
                </div>

                {/* Controls */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => moveHabitByIndex(index, -1)}
                    disabled={index === 0}
                    className="p-2 rounded-xl bg-[#0E121A] border border-white/[0.07] text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    title="Move up"
                    aria-label="Move up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => moveHabitByIndex(index, 1)}
                    disabled={index === activeHabits.length - 1}
                    className="p-2 rounded-xl bg-[#0E121A] border border-white/[0.07] text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    title="Move down"
                    aria-label="Move down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => openHabitDrilldown(habit.id)}
                    className="p-2 rounded-xl bg-[#0E121A] border border-white/[0.07] text-slate-400 hover:text-amber-300 cursor-pointer"
                    title="Analytics"
                    aria-label="View Analytics"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => openEditModal(habit)}
                    className="p-2 rounded-xl bg-[#0E121A] border border-white/[0.07] text-slate-400 hover:text-emerald-300 cursor-pointer"
                    title="Edit"
                    aria-label="Edit habit"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => archiveHabit(habit.id)}
                    className="p-2 rounded-xl bg-[#0E121A] border border-white/[0.07] text-slate-400 hover:text-sky-300 cursor-pointer"
                    title="Archive habit (preserves history)"
                    aria-label="Archive habit"
                  >
                    <Archive className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setConfirmDelete(habit)}
                    className="p-2 rounded-xl bg-[#0E121A] border border-white/[0.07] text-slate-400 hover:text-rose-400 cursor-pointer"
                    title="Delete permanently"
                    aria-label="Delete habit"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Archived Habits List */}
      {subTab === 'archived' && (
        <div className="space-y-2.5">
          {archivedHabits.length === 0 ? (
            <div className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-8 text-center text-sm text-slate-400">
              No archived habits. Archiving a habit removes it from future daily MMR calculations while keeping all past logs and analytics intact.
            </div>
          ) : (
            archivedHabits.map((habit) => (
              <div
                key={habit.id}
                className="bg-[#151A23] border border-white/[0.07] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold text-slate-200">{habit.title}</span>
                    <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
                      {habit.type}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Archived {habit.archivedAt ? `on ${habit.archivedAt}` : ''} · Historical logs preserved
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => openHabitDrilldown(habit.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0E121A] border border-white/[0.08] text-xs font-semibold text-slate-300 hover:text-amber-300 cursor-pointer"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    Analytics
                  </button>
                  <button
                    onClick={() => restoreHabit(habit.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                  >
                    <ArchiveRestore className="w-3.5 h-3.5" />
                    Restore
                  </button>
                  <button
                    onClick={() => setConfirmDelete(habit)}
                    className="p-2 rounded-xl bg-[#0E121A] border border-white/[0.08] text-slate-400 hover:text-rose-400 cursor-pointer"
                    title="Delete permanently"
                    aria-label="Delete archived habit"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg bg-[#151A23] border border-white/15 rounded-2xl p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-white">
                {editingHabit ? `Edit "${editingHabit.title}"` : 'Create New Habit'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Habit Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Deep Work, Cold Plunge, Hydration..."
                  className="w-full px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400/70"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Habit Type
                </label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as HabitType)}
                  className="w-full px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400/70"
                >
                  {(Object.keys(TYPE_LABELS) as HabitType[]).map((t) => (
                    <option key={t} value={t}>
                      {TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>

              {type === 'numeric' && (
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Target *</label>
                    <input
                      type="number"
                      step="any"
                      min="1"
                      value={target}
                      onChange={(e) => setTarget(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-sm text-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">MVF Floor</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={floor}
                      onChange={(e) => setFloor(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-sm text-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Unit</label>
                    <input
                      type="text"
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      placeholder="mins, g, ml"
                      className="w-full px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-sm text-white"
                    />
                  </div>
                </div>
              )}

              {type === 'note_tick' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Mission Prompt Placeholder
                    </label>
                    <input
                      type="text"
                      value={placeholder}
                      onChange={(e) => setPlaceholder(e.target.value)}
                      placeholder="What is today's mission brief?"
                      className="w-full px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/10 text-sm text-white"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dynamicBonus}
                      onChange={(e) => setDynamicBonus(e.target.checked)}
                      className="rounded border-slate-600 bg-[#0B0E14] text-amber-500"
                    />
                    <span>
                      Award <strong>+3 Dynamic Mission MMR Bonus</strong> when completed with a non-empty note
                    </span>
                  </label>
                </div>
              )}

              {type === 'chain' && (
                <div className="space-y-2">
                  <label className="block text-xs text-slate-400">
                    Sub-Habits Checklist (≥50% = 0.5 pts, 100% = 1.0 pt)
                  </label>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                    {subHabitRows.map((row) => (
                      <div key={row.key} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={row.value}
                          onChange={(e) =>
                            setSubHabitRows((prev) =>
                              prev.map((r) =>
                                r.key === row.key ? { ...r, value: e.target.value } : r
                              )
                            )
                          }
                          className="flex-1 px-3 py-1.5 rounded-xl bg-[#0B0E14] border border-white/10 text-xs sm:text-sm text-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setSubHabitRows((prev) => prev.filter((r) => r.key !== row.key))
                          }
                          className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                          aria-label={`Remove ${row.value}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newSubItem}
                      onChange={(e) => setNewSubItem(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddSubItem();
                        }
                      }}
                      placeholder="Add sub-habit..."
                      className="flex-1 px-3 py-1.5 rounded-xl bg-[#0B0E14] border border-white/10 text-xs sm:text-sm text-white"
                    />
                    <button
                      type="button"
                      onClick={handleAddSubItem}
                      className="px-3 py-1.5 rounded-xl bg-[#0E121A] border border-white/10 text-xs font-semibold text-slate-200 hover:border-amber-400/60 cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.07]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-[#0E121A] border border-white/10 text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 cursor-pointer"
                >
                  {editingHabit ? 'Save Changes' : 'Create Habit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Permanent Delete Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[#151A23] border border-rose-500/35 rounded-2xl p-5 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white">Permanently Delete Habit?</h3>
            <p className="text-xs sm:text-sm text-slate-300">
              Are you sure you want to delete{' '}
              <strong className="text-white">&quot;{confirmDelete.title}&quot;</strong>? This permanently removes the habit and its logged history. Use{' '}
              <strong className="text-sky-300">Archive</strong> instead if you want to keep historical analytics.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-xl bg-[#0E121A] border border-white/10 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  deleteHabit(confirmDelete.id);
                  setConfirmDelete(null);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-500 cursor-pointer"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
