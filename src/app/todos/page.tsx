'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  CheckSquare,
  Plus,
  Calendar,
  Hand,
  Trash2,
  Check,
  AlertCircle,
  UserCheck,
  FolderPlus,
  Pencil,
  X,
  RotateCcw,
  ChevronDown,
  StickyNote,
  Repeat,
  GripVertical,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { useFamily, RECURRENCE_OPTIONS, getRecurrenceLabel } from '@/context/family-context';
import { CreatorBadge } from '@/components/creator-badge';
import { VoiceInputButton } from '@/components/voice-input-button';
import { TodoItem, TodoPriority, TodoRecurrence } from '@/types/family';

const PRIORITY_ORDER: TodoPriority[] = ['high', 'normal', 'low'];

const PRIORITY_META: Record<
  TodoPriority,
  { label: string; badgeBg: string; badgeText: string; headerAccent: string; rank: number }
> = {
  high: {
    label: 'Hoch / Dringend',
    badgeBg: 'bg-rose-100 border-rose-200',
    badgeText: 'text-rose-800',
    headerAccent: 'text-rose-700',
    rank: 3,
  },
  normal: {
    label: 'Normal',
    badgeBg: 'bg-[#5CA6CE]/15 border-[#5CA6CE]/30',
    badgeText: 'text-[#2d7ba4]',
    headerAccent: 'text-[#2d7ba4]',
    rank: 2,
  },
  low: {
    label: 'Niedrig',
    badgeBg: 'bg-slate-100 border-slate-200',
    badgeText: 'text-slate-600',
    headerAccent: 'text-slate-600',
    rank: 1,
  },
};

function getTodayIso(): string {
  return new Date().toISOString().split('T')[0];
}

export default function TodosPage() {
  const {
    members,
    todoCategories,
    addTodoCategory,
    deleteTodoCategory,
    todos,
    addTodo,
    updateTodo,
    completeTodoAndRemove,
    restoreTodo,
    reorderTodosWithinPriority,
    claimTodo,
    deleteTodo,
    runWithKioskActor,
  } = useFamily();

  const assignableMembers = members.filter((m) => m.role === 'adult');

  // View Tab: All ToDos vs. Recurring ToDos
  const [activeView, setActiveView] = useState<'all' | 'recurring'>('all');

  // Compact Quick-Add Form State (Default: NO category for regular ToDos, 'household' for recurring)
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [showNotesInput, setShowNotesInput] = useState(false);
  const [categorySlug, setCategorySlug] = useState<string>('');
  const [priority, setPriority] = useState<TodoPriority>('normal');
  const [assignedMemberId, setAssignedMemberId] = useState<string>('unassigned');
  const [dueDate, setDueDate] = useState<string>('');
  const [recurrence, setRecurrence] = useState<TodoRecurrence | ''>('');

  // Custom Category Form State
  const [showNewCatForm, setShowNewCatForm] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#74956C');

  // Filters
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterAssignee, setFilterAssignee] = useState<string>('all');

  // 10-Second Undo Banner State
  const [undoState, setUndoState] = useState<{
    previousTodo: TodoItem;
    nextDueDate: string | null;
  } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Inline Assignee Popover State
  const [openAssigneePopoverId, setOpenAssigneePopoverId] = useState<string | null>(null);

  // Drag & Drop State (within same priority)
  const [draggedTodo, setDraggedTodo] = useState<{ id: string; priority: TodoPriority } | null>(null);
  const [dragOverTodoId, setDragOverTodoId] = useState<string | null>(null);

  // Edit ToDo State
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editPriority, setEditPriority] = useState<TodoPriority>('normal');
  const [editAssignedId, setEditAssignedId] = useState<string>('unassigned');
  const [editDueDate, setEditDueDate] = useState<string>('');
  const [editCategorySlug, setEditCategorySlug] = useState<string>('');
  const [editRecurrence, setEditRecurrence] = useState<TodoRecurrence | ''>('');

  // Switch default form settings when changing between "Alle" and "Regelmässige"
  const handleSwitchView = (view: 'all' | 'recurring') => {
    setActiveView(view);
    if (view === 'recurring') {
      if (!recurrence) setRecurrence('monthly');
      if (!categorySlug) setCategorySlug('household');
      if (!dueDate) setDueDate(getTodayIso());
    } else {
      setRecurrence('');
      setCategorySlug('');
    }
  };

  useEffect(() => {
    const handleOutsideClick = () => setOpenAssigneePopoverId(null);
    if (openAssigneePopoverId) {
      window.addEventListener('click', handleOutsideClick);
      return () => window.removeEventListener('click', handleOutsideClick);
    }
  }, [openAssigneePopoverId]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const handleCompleteTodo = (todo: TodoItem) => {
    const result = completeTodoAndRemove(todo.id);
    if (!result) return;

    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoState(result);
    undoTimerRef.current = setTimeout(() => {
      setUndoState(null);
    }, 10_000);
  };

  const handleUndoBanner = () => {
    if (!undoState) return;
    restoreTodo(undoState.previousTodo);
    setUndoState(null);
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
  };

  const handleRecurrenceChange = (val: TodoRecurrence | '') => {
    setRecurrence(val);
    if (val) {
      if (!categorySlug) setCategorySlug('household');
      if (!dueDate) setDueDate(getTodayIso());
    }
  };

  const handleCreateTodo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const effectiveRecurrence: TodoRecurrence | null =
      activeView === 'recurring' ? (recurrence || 'monthly') : recurrence || null;
    const effectiveCategory: string | null =
      categorySlug ? categorySlug : effectiveRecurrence ? 'household' : null;
    const effectiveDueDate: string | null =
      dueDate || (effectiveRecurrence ? getTodayIso() : null);

    runWithKioskActor(() => {
      addTodo({
        title: title.trim(),
        notes: notes.trim() || null,
        category_slug: effectiveCategory,
        priority,
        assigned_member_id: assignedMemberId === 'unassigned' ? null : assignedMemberId,
        due_date: effectiveDueDate,
        recurrence_interval: effectiveRecurrence,
      });

      setTitle('');
      setNotes('');
      setShowNotesInput(false);
      if (activeView === 'recurring') {
        setDueDate(getTodayIso());
      } else {
        setDueDate('');
        setRecurrence('');
        setCategorySlug('');
      }
    });
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const created = addTodoCategory(newCatName.trim(), newCatColor);
    setCategorySlug(created.slug);
    setNewCatName('');
    setShowNewCatForm(false);
  };

  const startEditingTodo = (todo: TodoItem) => {
    setEditingTodoId(todo.id);
    setEditTitle(todo.title);
    setEditNotes(todo.notes || '');
    setEditPriority(todo.priority);
    setEditAssignedId(todo.assigned_member_id || 'unassigned');
    setEditDueDate(todo.due_date || '');
    setEditCategorySlug(todo.category_slug || '');
    setEditRecurrence(todo.recurrence_interval || '');
  };

  const saveEditTodo = (id: string) => {
    if (!editTitle.trim()) return;
    const nextRecurrence: TodoRecurrence | null = editRecurrence || null;
    const nextDueDate: string | null = editDueDate || (nextRecurrence ? getTodayIso() : null);
    updateTodo(id, {
      title: editTitle.trim(),
      notes: editNotes.trim() || null,
      priority: editPriority,
      assigned_member_id: editAssignedId === 'unassigned' ? null : editAssignedId,
      due_date: nextDueDate,
      category_slug: editCategorySlug || null,
      recurrence_interval: nextRecurrence,
    });
    setEditingTodoId(null);
  };

  const openTodos = useMemo(() => todos.filter((t) => !t.is_completed), [todos]);
  const recurringTodosCount = useMemo(
    () => openTodos.filter((t) => Boolean(t.recurrence_interval)).length,
    [openTodos]
  );

  const filteredTodos = useMemo(() => {
    return openTodos.filter((t) => {
      if (activeView === 'recurring' && !t.recurrence_interval) return false;
      if (filterCategory === 'none' && t.category_slug !== null) return false;
      if (filterCategory !== 'all' && filterCategory !== 'none' && t.category_slug !== filterCategory) {
        return false;
      }
      if (filterAssignee === 'unassigned' && t.assigned_member_id !== null) return false;
      if (
        filterAssignee !== 'all' &&
        filterAssignee !== 'unassigned' &&
        t.assigned_member_id !== filterAssignee
      ) {
        return false;
      }
      return true;
    });
  }, [activeView, filterAssignee, filterCategory, openTodos]);

  const sortWithinPriority = (list: TodoItem[]) => {
    return [...list].sort((a, b) => {
      const aOrder = typeof a.sort_order === 'number' ? a.sort_order : 0;
      const bOrder = typeof b.sort_order === 'number' ? b.sort_order : 0;
      if (aOrder !== bOrder) return aOrder - bOrder;
      if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
      if (a.due_date) return -1;
      if (b.due_date) return 1;
      return b.created_at.localeCompare(a.created_at);
    });
  };

  const groupedByPriority = useMemo(() => {
    return PRIORITY_ORDER.map((prio) => ({
      priority: prio,
      items: sortWithinPriority(filteredTodos.filter((t) => t.priority === prio)),
    }));
  }, [filteredTodos]);

  const handleDropOnTodo = (targetTodo: TodoItem) => {
    if (!draggedTodo || draggedTodo.id === targetTodo.id) {
      setDraggedTodo(null);
      setDragOverTodoId(null);
      return;
    }
    if (draggedTodo.priority !== targetTodo.priority) {
      setDraggedTodo(null);
      setDragOverTodoId(null);
      return;
    }

    const group = groupedByPriority.find((g) => g.priority === targetTodo.priority);
    if (!group) return;

    const currentIds = group.items.map((i) => i.id);
    const fromIdx = currentIds.indexOf(draggedTodo.id);
    const toIdx = currentIds.indexOf(targetTodo.id);
    if (fromIdx === -1 || toIdx === -1) return;

    const nextIds = [...currentIds];
    const [moved] = nextIds.splice(fromIdx, 1);
    nextIds.splice(toIdx, 0, moved);
    reorderTodosWithinPriority(targetTodo.priority, nextIds);

    setDraggedTodo(null);
    setDragOverTodoId(null);
  };

  const handleMoveWithinPriority = (todo: TodoItem, direction: -1 | 1) => {
    const group = groupedByPriority.find((g) => g.priority === todo.priority);
    if (!group) return;
    const ids = group.items.map((i) => i.id);
    const idx = ids.indexOf(todo.id);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= ids.length) return;
    const nextIds = [...ids];
    const temp = nextIds[idx];
    nextIds[idx] = nextIds[targetIdx];
    nextIds[targetIdx] = temp;
    reorderTodosWithinPriority(todo.priority, nextIds);
  };

  const todayIso = getTodayIso();

  return (
    <div className="space-y-3.5">
      {/* 10s Undo Banner */}
      {undoState && (
        <div className="bg-[#1E293B] text-white px-4 py-2.5 rounded-2xl shadow-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold min-w-0">
            <Check className="h-4 w-4 text-[#74956C] shrink-0" />
            <span className="truncate">
              {undoState.nextDueDate ? (
                <>
                  Erledigt: <strong>„{undoState.previousTodo.title}“</strong> — nächste Fälligkeit:{' '}
                  <strong>
                    {new Intl.DateTimeFormat('de-CH', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                    }).format(new Date(`${undoState.nextDueDate}T12:00:00`))}
                  </strong>
                </>
              ) : (
                <>
                  Erledigt & entfernt: <strong>„{undoState.previousTodo.title}“</strong>
                </>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={handleUndoBanner}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-[#1E293B] hover:bg-slate-100 text-xs font-extrabold shrink-0 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Rückgängig
          </button>
        </div>
      )}

      {/* Compact Page Header with Sub-Tabs (Alle vs Regelmässige) */}
      <div className="bg-white px-4 py-2.5 rounded-2xl shadow-xs border border-slate-200/90 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <CheckSquare className="h-5 w-5 text-[#74956C]" />
          <h1 className="text-base sm:text-lg font-extrabold text-[#1E293B]">
            Familien-ToDos
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View Switcher */}
          <div className="flex items-center bg-[#F4F7F5] p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => handleSwitchView('all')}
              className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-colors ${
                activeView === 'all'
                  ? 'bg-[#1E293B] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Alle ({openTodos.length})
            </button>
            <button
              type="button"
              onClick={() => handleSwitchView('recurring')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-extrabold transition-colors ${
                activeView === 'recurring'
                  ? 'bg-[#74956C] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" />
              Regelmässige ({recurringTodosCount})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowNewCatForm(!showNewCatForm)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F4F7F5] hover:bg-slate-200/70 text-slate-700 font-bold text-xs border border-slate-200 transition-colors"
          >
            <FolderPlus className="h-3.5 w-3.5 text-[#5CA6CE]" />
            Kategorie
          </button>
        </div>
      </div>

      {/* Add Custom Category Panel */}
      {showNewCatForm && (
        <form
          onSubmit={handleCreateCategory}
          className="bg-white p-3.5 rounded-2xl shadow-sm border-2 border-[#5CA6CE] flex flex-wrap items-end gap-2.5"
        >
          <div className="flex-1 min-w-[180px]">
            <label className="text-[11px] font-bold text-slate-600 block mb-1">
              Neue Kategorie (z.B. Garten, Auto, Ferien)
            </label>
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Name der Kategorie..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-[#1E293B]"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-600 block mb-1">Farbe</label>
            <input
              type="color"
              value={newCatColor}
              onChange={(e) => setNewCatColor(e.target.value)}
              className="h-9 w-12 rounded-xl border border-slate-300 cursor-pointer"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#5CA6CE] hover:bg-[#488eb5] text-white font-bold text-xs shadow-xs"
          >
            Anlegen
          </button>
        </form>
      )}

      {/* Compact Quick-Add Form */}
      <form
        onSubmit={handleCreateTodo}
        className="bg-white p-3 rounded-2xl shadow-xs border border-slate-200/90 space-y-2"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              activeView === 'recurring'
                ? 'Neues regelmässiges ToDo (z.B. Kaffeemaschine entkalken, Bettwäsche wechseln)...'
                : 'Neues ToDo eingeben (z.B. Regenhose beschriften, Reifen wechseln)...'
            }
            className="flex-1 min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-[#1E293B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#74956C]"
          />
          <VoiceInputButton onTranscript={(t) => setTitle(t)} />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#74956C] hover:bg-[#618059] text-white font-bold text-xs sm:text-sm shadow-xs transition-colors shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">
              {activeView === 'recurring' ? 'Regelmässig anlegen' : 'Hinzufügen'}
            </span>
          </button>
        </div>

        {/* Metadata Controls Row */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Recurrence Selector */}
          <select
            value={activeView === 'recurring' ? recurrence || 'monthly' : recurrence}
            onChange={(e) => handleRecurrenceChange(e.target.value as TodoRecurrence | '')}
            className={`rounded-lg border px-2 py-1 text-xs font-bold ${
              recurrence || activeView === 'recurring'
                ? 'border-[#74956C] bg-[#74956C]/10 text-[#3b5236]'
                : 'border-slate-200 bg-[#F4F7F5] text-slate-700'
            }`}
            title="Periodizität"
          >
            {activeView === 'all' && <option value="">Einmalig</option>}
            {RECURRENCE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                🔁 {opt.label}
              </option>
            ))}
          </select>

          {/* Category (Default: None for regular ToDos, Haushalt for recurring) */}
          <select
            value={categorySlug}
            onChange={(e) => setCategorySlug(e.target.value)}
            className="rounded-lg border border-slate-200 px-2 py-1 text-xs bg-[#F4F7F5] text-[#1E293B] font-semibold"
            title="Kategorie"
          >
            <option value="">Keine Kategorie</option>
            {todoCategories.map((cat) => (
              <option key={cat.id} value={cat.slug}>
                {cat.name}
              </option>
            ))}
          </select>

          {/* Priority */}
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as TodoPriority)}
            className="rounded-lg border border-slate-200 px-2 py-1 text-xs bg-[#F4F7F5] text-[#1E293B] font-semibold"
            title="Priorität"
          >
            <option value="high">🔥 Hoch</option>
            <option value="normal">⚡ Normal</option>
            <option value="low">🌱 Niedrig</option>
          </select>

          {/* Assignee */}
          <select
            value={assignedMemberId}
            onChange={(e) => setAssignedMemberId(e.target.value)}
            className="rounded-lg border border-slate-200 px-2 py-1 text-xs bg-[#F4F7F5] text-[#1E293B] font-semibold"
            title="Zuständigkeit"
          >
            <option value="unassigned">🤝 Offen für alle</option>
            {assignableMembers.map((m) => (
              <option key={m.id} value={m.id}>
                👤 {m.display_name}
              </option>
            ))}
          </select>

          {/* Due Date */}
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="rounded-lg border border-slate-200 px-2 py-1 text-xs bg-[#F4F7F5] text-[#1E293B] font-semibold"
            title="Fälligkeitsdatum"
          />

          <button
            type="button"
            onClick={() => setShowNotesInput((prev) => !prev)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold border transition-colors ${
              showNotesInput || notes
                ? 'bg-[#5CA6CE]/15 border-[#5CA6CE]/40 text-[#2d7ba4]'
                : 'bg-[#F4F7F5] border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
          >
            <StickyNote className="h-3.5 w-3.5" />
            Notiz
          </button>
        </div>

        {showNotesInput && (
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optionale Details oder Notiz..."
            className="w-full rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-1.5 text-xs text-[#1E293B] placeholder:text-slate-400"
          />
        )}
      </form>

      {/* Filter Bar: Prominent Assignee Filter Pills + Category Filter Pills */}
      <div className="bg-white px-3.5 py-2.5 rounded-2xl shadow-xs border border-slate-200/90 space-y-2">
        {/* Row 1: Filter by Assigned Person (1-Tap Pills) */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mr-1">
            Zuweisung:
          </span>
          <button
            type="button"
            onClick={() => setFilterAssignee('all')}
            className={`px-2.5 py-1 rounded-xl text-xs font-extrabold transition-colors ${
              filterAssignee === 'all'
                ? 'bg-[#1E293B] text-white shadow-2xs'
                : 'bg-[#F4F7F5] text-slate-600 hover:text-slate-900'
            }`}
          >
            Alle ({openTodos.filter((t) => (activeView === 'recurring' ? Boolean(t.recurrence_interval) : true)).length})
          </button>
          {assignableMembers.map((m) => {
            const isSelected = filterAssignee === m.id;
            const count = openTodos.filter(
              (t) =>
                (activeView === 'recurring' ? Boolean(t.recurrence_interval) : true) &&
                t.assigned_member_id === m.id
            ).length;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setFilterAssignee(m.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-extrabold transition-colors ${
                  isSelected
                    ? 'text-white shadow-2xs'
                    : 'bg-[#F4F7F5] text-slate-700 hover:bg-slate-200/70'
                }`}
                style={isSelected ? { backgroundColor: m.color_hex } : undefined}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: isSelected ? '#FFFFFF' : m.color_hex }}
                />
                <span>
                  {m.display_name} ({count})
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setFilterAssignee('unassigned')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-extrabold transition-colors ${
              filterAssignee === 'unassigned'
                ? 'bg-amber-600 text-white shadow-2xs'
                : 'bg-[#F4F7F5] text-slate-600 hover:text-slate-900'
            }`}
          >
            <Hand className="h-3 w-3" />
            <span>
              Offen (
              {
                openTodos.filter(
                  (t) =>
                    (activeView === 'recurring' ? Boolean(t.recurrence_interval) : true) &&
                    t.assigned_member_id === null
                ).length
              }
              )
            </span>
          </button>
        </div>

        {/* Row 2: Filter by Category */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-100">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mr-1">
            Kategorie:
          </span>
          <button
            type="button"
            onClick={() => setFilterCategory('all')}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
              filterCategory === 'all' ? 'bg-[#1E293B] text-white' : 'bg-[#F4F7F5] text-slate-600'
            }`}
          >
            Alle
          </button>
          <button
            type="button"
            onClick={() => setFilterCategory('none')}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
              filterCategory === 'none' ? 'bg-slate-700 text-white' : 'bg-[#F4F7F5] text-slate-600'
            }`}
          >
            Ohne Kategorie
          </button>
          {todoCategories.map((cat) => (
            <div key={cat.id} className="inline-flex items-center">
              <button
                type="button"
                onClick={() => setFilterCategory(cat.slug)}
                className={`px-2.5 py-1 text-xs font-bold transition-colors flex items-center gap-1.5 ${
                  cat.is_default ? 'rounded-lg' : 'rounded-l-lg'
                } ${
                  filterCategory === cat.slug
                    ? 'text-white shadow-2xs'
                    : 'bg-[#F4F7F5] text-slate-700'
                }`}
                style={filterCategory === cat.slug ? { backgroundColor: cat.color_hex } : undefined}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: filterCategory === cat.slug ? '#FFFFFF' : cat.color_hex,
                  }}
                />
                {cat.name}
              </button>
              {!cat.is_default && (
                <button
                  type="button"
                  onClick={() => {
                    if (filterCategory === cat.slug) setFilterCategory('all');
                    deleteTodoCategory(cat.id);
                  }}
                  className="px-1.5 py-1 rounded-r-lg bg-[#F4F7F5] hover:bg-rose-100 text-slate-400 hover:text-rose-600 border-l border-slate-200 transition-colors"
                  title={`Eigene Kategorie „${cat.name}“ entfernen`}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Open ToDos grouped by Priority with Drag & Drop within same priority */}
      {filteredTodos.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-dashed border-slate-300">
          <CheckSquare className="h-9 w-9 text-[#74956C] mx-auto mb-2" />
          <p className="font-bold text-sm text-[#1E293B]">
            {activeView === 'recurring'
              ? 'Noch keine regelmässigen ToDos angelegt.'
              : 'Keine offenen Aufgaben in dieser Auswahl!'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByPriority.map(({ priority: groupPrio, items }) => {
            if (items.length === 0) return null;
            const groupMeta = PRIORITY_META[groupPrio];

            return (
              <div key={groupPrio} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h2 className={`text-xs font-extrabold uppercase tracking-wider ${groupMeta.headerAccent}`}>
                    {groupMeta.label} ({items.length})
                  </h2>
                  {items.length > 1 && (
                    <span className="text-[11px] font-semibold text-slate-400">
                      Per Drag &amp; Drop sortierbar
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  {items.map((todo, idx) => {
                    const cat = todo.category_slug
                      ? todoCategories.find((c) => c.slug === todo.category_slug)
                      : null;
                    const prioMeta = PRIORITY_META[todo.priority];
                    const assignedMember = todo.assigned_member_id
                      ? assignableMembers.find((m) => m.id === todo.assigned_member_id)
                      : null;
                    const isOverdue = Boolean(todo.due_date && todo.due_date < todayIso);
                    const isEditing = editingTodoId === todo.id;
                    const isPopoverOpen = openAssigneePopoverId === todo.id;
                    const recurrenceLabel = getRecurrenceLabel(todo.recurrence_interval);
                    const isDragTarget =
                      dragOverTodoId === todo.id &&
                      draggedTodo &&
                      draggedTodo.priority === todo.priority &&
                      draggedTodo.id !== todo.id;

                    if (isEditing) {
                      return (
                        <div
                          key={todo.id}
                          className="bg-white rounded-2xl p-4 shadow-sm border-2 border-[#5CA6CE] space-y-3"
                        >
                          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                            <input
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="md:col-span-6 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-[#1E293B]"
                              placeholder="Titel"
                            />
                            <select
                              value={editRecurrence}
                              onChange={(e) =>
                                setEditRecurrence(e.target.value as TodoRecurrence | '')
                              }
                              className="md:col-span-3 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E293B]"
                            >
                              <option value="">Einmalig</option>
                              {RECURRENCE_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  🔁 {opt.label}
                                </option>
                              ))}
                            </select>
                            <select
                              value={editCategorySlug}
                              onChange={(e) => setEditCategorySlug(e.target.value)}
                              className="md:col-span-3 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E293B]"
                            >
                              <option value="">Keine Kategorie</option>
                              {todoCategories.map((c) => (
                                <option key={c.id} value={c.slug}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                            <select
                              value={editPriority}
                              onChange={(e) => setEditPriority(e.target.value as TodoPriority)}
                              className="md:col-span-3 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E293B]"
                            >
                              <option value="high">🔥 Hoch / Dringend</option>
                              <option value="normal">⚡ Normal</option>
                              <option value="low">🌱 Niedrig</option>
                            </select>
                            <select
                              value={editAssignedId}
                              onChange={(e) => setEditAssignedId(e.target.value)}
                              className="md:col-span-3 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E293B]"
                            >
                              <option value="unassigned">🤝 Offen für alle</option>
                              {assignableMembers.map((m) => (
                                <option key={m.id} value={m.id}>
                                  👤 {m.display_name}
                                </option>
                              ))}
                            </select>
                            <input
                              type="date"
                              value={editDueDate}
                              onChange={(e) => setEditDueDate(e.target.value)}
                              className="md:col-span-3 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E293B]"
                            />
                            <input
                              type="text"
                              value={editNotes}
                              onChange={(e) => setEditNotes(e.target.value)}
                              placeholder="Notiz..."
                              className="md:col-span-3 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-[#1E293B]"
                            />
                          </div>

                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingTodoId(null)}
                              className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1"
                            >
                              <X className="h-3.5 w-3.5" /> Abbrechen
                            </button>
                            <button
                              type="button"
                              onClick={() => saveEditTodo(todo.id)}
                              className="px-3 py-1.5 rounded-lg bg-[#74956C] text-white text-xs font-bold flex items-center gap-1"
                            >
                              <Check className="h-3.5 w-3.5" /> Speichern
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={todo.id}
                        draggable
                        onDragStart={() =>
                          setDraggedTodo({ id: todo.id, priority: todo.priority })
                        }
                        onDragOver={(e) => {
                          if (draggedTodo && draggedTodo.priority === todo.priority) {
                            e.preventDefault();
                            setDragOverTodoId(todo.id);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleDropOnTodo(todo);
                        }}
                        onDragEnd={() => {
                          setDraggedTodo(null);
                          setDragOverTodoId(null);
                        }}
                        className={`bg-white rounded-2xl p-3.5 shadow-xs border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isDragTarget
                            ? 'border-[#5CA6CE] ring-2 ring-[#5CA6CE]/30 scale-[1.01]'
                            : draggedTodo?.id === todo.id
                              ? 'opacity-50 border-slate-300'
                              : 'border-slate-200/90 hover:shadow-sm'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          {/* Drag Handle */}
                          <div
                            className="mt-0.5 text-slate-300 hover:text-slate-500 cursor-grab active:cursor-grabbing shrink-0"
                            title="Ziehen zum Umsortieren innerhalb dieser Priorität"
                          >
                            <GripVertical className="h-4 w-4" />
                          </div>

                          {/* Complete Checkbox */}
                          <button
                            type="button"
                            onClick={() => handleCompleteTodo(todo)}
                            className="mt-0.5 h-5 w-5 rounded-lg border-2 border-[#74956C] bg-white hover:bg-[#74956C]/15 flex items-center justify-center shrink-0 transition-colors"
                            title={
                              recurrenceLabel
                                ? `Als erledigt abhaken (nächste Fälligkeit: ${recurrenceLabel})`
                                : 'Als erledigt abhaken & entfernen'
                            }
                          />

                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {cat && (
                                <span
                                  className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                                  style={{ backgroundColor: cat.color_hex }}
                                >
                                  {cat.name}
                                </span>
                              )}

                              {recurrenceLabel && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#74956C]/15 text-[#3b5236] border border-[#74956C]/30">
                                  <Repeat className="h-2.5 w-2.5" />
                                  {recurrenceLabel}
                                </span>
                              )}

                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${prioMeta.badgeBg} ${prioMeta.badgeText}`}
                              >
                                {prioMeta.label}
                              </span>

                              {todo.due_date && (
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    isOverdue
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {isOverdue ? (
                                    <AlertCircle className="h-3 w-3" />
                                  ) : (
                                    <Calendar className="h-3 w-3" />
                                  )}
                                  {isOverdue ? 'Überfällig: ' : 'Fällig: '}
                                  {new Intl.DateTimeFormat('de-CH', {
                                    day: '2-digit',
                                    month: '2-digit',
                                  }).format(new Date(`${todo.due_date}T12:00:00`))}
                                </span>
                              )}
                            </div>

                            <h3 className="font-extrabold text-sm text-[#1E293B] leading-snug">
                              {todo.title}
                            </h3>

                            {todo.notes && (
                              <p className="text-xs text-slate-600">{todo.notes}</p>
                            )}
                          </div>
                        </div>

                        {/* Right Controls: Assignee Popover + Reorder arrows (mobile) + Edit + Delete */}
                        <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0 pl-7 sm:pl-0">
                          <div className="relative" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() =>
                                setOpenAssigneePopoverId(isPopoverOpen ? null : todo.id)
                              }
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border transition-colors ${
                                assignedMember
                                  ? 'bg-[#F4F7F5] border-slate-200 hover:border-[#5CA6CE] text-[#1E293B]'
                                  : 'bg-amber-50 border-amber-300 hover:bg-amber-100 text-amber-900'
                              }`}
                              title="Klicken, um Zuständigkeit zu wechseln"
                            >
                              {assignedMember ? (
                                <>
                                  <span
                                    className="h-4 w-4 rounded-full text-[9px] font-extrabold text-white flex items-center justify-center shrink-0"
                                    style={{ backgroundColor: assignedMember.color_hex }}
                                  >
                                    {assignedMember.short_code}
                                  </span>
                                  <span>{assignedMember.display_name}</span>
                                </>
                              ) : (
                                <>
                                  <Hand className="h-3.5 w-3.5 text-amber-600" />
                                  <span>Offen</span>
                                </>
                              )}
                              <ChevronDown className="h-3 w-3 opacity-60" />
                            </button>

                            {isPopoverOpen && (
                              <div className="absolute right-0 mt-1.5 w-44 bg-white rounded-xl shadow-lg border border-slate-200 py-1 z-30">
                                <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                  Zuweisen an
                                </p>
                                {assignableMembers.map((m) => {
                                  const isSelected = todo.assigned_member_id === m.id;
                                  return (
                                    <button
                                      key={m.id}
                                      type="button"
                                      onClick={() => {
                                        claimTodo(todo.id, m.id);
                                        setOpenAssigneePopoverId(null);
                                      }}
                                      className={`w-full px-2.5 py-1.5 text-left text-xs font-bold flex items-center justify-between hover:bg-slate-50 ${
                                        isSelected ? 'bg-[#74956C]/10 text-[#1E293B]' : 'text-slate-700'
                                      }`}
                                    >
                                      <span className="flex items-center gap-2">
                                        <span
                                          className="h-4 w-4 rounded-full text-[9px] font-extrabold text-white flex items-center justify-center"
                                          style={{ backgroundColor: m.color_hex }}
                                        >
                                          {m.short_code}
                                        </span>
                                        {m.display_name}
                                      </span>
                                      {isSelected && <Check className="h-3.5 w-3.5 text-[#74956C]" />}
                                    </button>
                                  );
                                })}
                                <div className="border-t border-slate-100 my-1" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    claimTodo(todo.id, null);
                                    setOpenAssigneePopoverId(null);
                                  }}
                                  className={`w-full px-2.5 py-1.5 text-left text-xs font-bold flex items-center justify-between hover:bg-slate-50 ${
                                    todo.assigned_member_id === null
                                      ? 'bg-amber-50 text-amber-900'
                                      : 'text-slate-600'
                                  }`}
                                >
                                  <span className="flex items-center gap-2">
                                    <UserCheck className="h-3.5 w-3.5 text-amber-600" />
                                    Offen für alle
                                  </span>
                                  {todo.assigned_member_id === null && (
                                    <Check className="h-3.5 w-3.5 text-amber-600" />
                                  )}
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-0.5">
                            {items.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveWithinPriority(todo, -1)}
                                  className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 rounded-lg sm:hidden"
                                  title="Nach oben"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === items.length - 1}
                                  onClick={() => handleMoveWithinPriority(todo, 1)}
                                  className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 rounded-lg sm:hidden"
                                  title="Nach unten"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                            <CreatorBadge memberId={todo.created_by_member_id} showName={false} />
                            <button
                              type="button"
                              onClick={() => startEditingTodo(todo)}
                              className="p-1.5 text-slate-400 hover:text-[#5CA6CE] hover:bg-sky-50 rounded-lg"
                              title="Bearbeiten"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteTodo(todo.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg"
                              title="Löschen"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
