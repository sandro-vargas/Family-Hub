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
  ChevronDown,
  StickyNote,
  Repeat,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Home,
} from 'lucide-react';
import { useFamily } from '@/context/family-context';
import { CreatorBadge } from '@/components/creator-badge';
import { VoiceInputButton } from '@/components/voice-input-button';
import { UndoBanner } from '@/components/undo-banner';
import { TodoEditCard } from '@/components/todos/todo-edit-card';
import { PersonalTodoList } from '@/components/todos/personal-todo-list';
import { RecurringTodoList } from '@/components/todos/recurring-todo-list';
import {
  PRIORITY_ORDER,
  PRIORITY_META,
  RECURRENCE_OPTIONS,
  getRecurrenceLabel,
  getTodayIso,
} from '@/lib/todo-utils';
import { TodoItem, TodoPriority, TodoRecurrence } from '@/types/family';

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
    reorderPersonalTodos,
    claimTodo,
    deleteTodo,
    runWithKioskActor,
  } = useFamily();

  const assignableMembers = members.filter((m) => m.role === 'adult');

  // 4-Tab View: 'family' | 'recurring' | 'personal:<memberId>'
  const [activeView, setActiveView] = useState<string>('family');
  const isPersonalView = activeView.startsWith('personal:');
  const activePersonalMemberId = isPersonalView ? activeView.replace('personal:', '') : null;
  const activePersonalMember = activePersonalMemberId
    ? assignableMembers.find((m) => m.id === activePersonalMemberId) || null
    : null;

  const [includeFamilyInPersonal, setIncludeFamilyInPersonal] = useState<boolean>(false);

  // Quick-Add Form State
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [showNotesInput, setShowNotesInput] = useState(false);
  const [categorySlug, setCategorySlug] = useState<string>('');
  const [priority, setPriority] = useState<TodoPriority>('normal');
  const [assignedMemberId, setAssignedMemberId] = useState<string>('unassigned');
  const [dueDate, setDueDate] = useState<string>('');
  const [recurrence, setRecurrence] = useState<TodoRecurrence>('monthly');

  // Custom Category Form
  const [showNewCatForm, setShowNewCatForm] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#7B678E');

  // Filters
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterAssignee, setFilterAssignee] = useState<string>('all');

  // 10-Second Undo Banner
  const [undoState, setUndoState] = useState<{
    previousTodo: TodoItem;
    nextDueDate: string | null;
  } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Inline Popover & Drag/Edit State
  const [openAssigneePopoverId, setOpenAssigneePopoverId] = useState<string | null>(null);
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null);
  const [draggedTodo, setDraggedTodo] = useState<{ id: string; priority: TodoPriority } | null>(
    null
  );
  const [dragOverTodoId, setDragOverTodoId] = useState<string | null>(null);

  const handleSwitchView = (view: string) => {
    setActiveView(view);
    setEditingTodoId(null);
    if (view === 'recurring') {
      if (!dueDate) setDueDate(getTodayIso());
    } else {
      setCategorySlug('');
      setDueDate('');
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
    undoTimerRef.current = setTimeout(() => setUndoState(null), 10_000);
  };

  const handleUndoBanner = () => {
    if (!undoState) return;
    restoreTodo(undoState.previousTodo);
    setUndoState(null);
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
  };

  const handleCreateTodo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    if (isPersonalView && activePersonalMemberId) {
      runWithKioskActor(() => {
        addTodo({
          title: title.trim(),
          notes: notes.trim() || null,
          category_slug: null,
          priority: 'normal',
          scope: 'personal',
          assigned_member_id: activePersonalMemberId,
          due_date: dueDate || null,
          recurrence_interval: null,
        });
        setTitle('');
        setNotes('');
        setDueDate('');
        setShowNotesInput(false);
      });
      return;
    }

    const isRecurringTab = activeView === 'recurring';
    const effectiveRecurrence: TodoRecurrence | null = isRecurringTab ? recurrence : null;
    const effectiveCategory: string | null = isRecurringTab ? 'household' : categorySlug || null;
    const effectiveDueDate: string | null = dueDate || (isRecurringTab ? getTodayIso() : null);

    runWithKioskActor(() => {
      addTodo({
        title: title.trim(),
        notes: notes.trim() || null,
        category_slug: effectiveCategory,
        priority,
        scope: 'family',
        assigned_member_id: assignedMemberId === 'unassigned' ? null : assignedMemberId,
        due_date: effectiveDueDate,
        recurrence_interval: effectiveRecurrence,
      });

      setTitle('');
      setNotes('');
      setShowNotesInput(false);
      if (isRecurringTab) {
        setDueDate(getTodayIso());
      } else {
        setDueDate('');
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

  const todayIso = getTodayIso();
  const openTodos = useMemo(() => todos.filter((t) => !t.is_completed), [todos]);
  const allFamilyScopeTodos = useMemo(
    () => openTodos.filter((t) => t.scope !== 'personal'),
    [openTodos]
  );

  // Recurring ToDos appear in Family list only once due (due_date <= today)
  const familyTodos = useMemo(
    () =>
      allFamilyScopeTodos.filter(
        (t) => !t.recurrence_interval || !t.due_date || t.due_date <= todayIso
      ),
    [allFamilyScopeTodos, todayIso]
  );
  const recurringTodos = useMemo(
    () => allFamilyScopeTodos.filter((t) => Boolean(t.recurrence_interval)),
    [allFamilyScopeTodos]
  );

  const personalListTodos = useMemo(() => {
    if (!activePersonalMemberId) return [];
    return openTodos
      .filter((t) => t.scope === 'personal' && t.assigned_member_id === activePersonalMemberId)
      .sort((a, b) => {
        const aOrder = typeof a.sort_order === 'number' ? a.sort_order : 0;
        const bOrder = typeof b.sort_order === 'number' ? b.sort_order : 0;
        if (aOrder !== bOrder) return aOrder - bOrder;
        return b.created_at.localeCompare(a.created_at);
      });
  }, [activePersonalMemberId, openTodos]);

  const assignedFamilyAndRecurringTodos = useMemo(() => {
    if (!activePersonalMemberId || !includeFamilyInPersonal) return [];
    const priorityWeight = { high: 3, normal: 2, low: 1 };
    return allFamilyScopeTodos
      .filter((t) => t.assigned_member_id === activePersonalMemberId)
      .sort((a, b) => {
        const diff = priorityWeight[b.priority] - priorityWeight[a.priority];
        if (diff !== 0) return diff;
        if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
        if (a.due_date) return -1;
        if (b.due_date) return 1;
        return 0;
      });
  }, [activePersonalMemberId, allFamilyScopeTodos, includeFamilyInPersonal]);

  const filteredFamilyTodos = useMemo(() => {
    const base = activeView === 'recurring' ? recurringTodos : familyTodos;
    return base.filter((t) => {
      if (filterCategory === 'none' && t.category_slug !== null) return false;
      if (
        filterCategory !== 'all' &&
        filterCategory !== 'none' &&
        t.category_slug !== filterCategory
      ) {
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
  }, [activeView, familyTodos, filterAssignee, filterCategory, recurringTodos]);

  const groupedByPriority = useMemo(() => {
    const sortWithin = (list: TodoItem[]) =>
      [...list].sort((a, b) => {
        const aOrder = typeof a.sort_order === 'number' ? a.sort_order : 0;
        const bOrder = typeof b.sort_order === 'number' ? b.sort_order : 0;
        if (aOrder !== bOrder) return aOrder - bOrder;
        if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
        if (a.due_date) return -1;
        if (b.due_date) return 1;
        return b.created_at.localeCompare(a.created_at);
      });

    return PRIORITY_ORDER.map((prio) => ({
      priority: prio,
      items: sortWithin(filteredFamilyTodos.filter((t) => t.priority === prio)),
    }));
  }, [filteredFamilyTodos]);

  const groupedByRecurrence = useMemo(() => {
    return RECURRENCE_OPTIONS.map((opt) => ({
      interval: opt.value,
      label: opt.label,
      items: [...filteredFamilyTodos]
        .filter((t) => t.recurrence_interval === opt.value)
        .sort((a, b) => {
          if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
          if (a.due_date) return -1;
          if (b.due_date) return 1;
          return a.title.localeCompare(b.title);
        }),
    }));
  }, [filteredFamilyTodos]);

  const handleDropOnFamilyTodo = (targetTodo: TodoItem) => {
    if (!draggedTodo || draggedTodo.id === targetTodo.id || draggedTodo.priority !== targetTodo.priority) {
      setDraggedTodo(null);
      setDragOverTodoId(null);
      return;
    }
    const group = groupedByPriority.find((g) => g.priority === targetTodo.priority);
    if (!group) return;
    const ids = group.items.map((i) => i.id);
    const fromIdx = ids.indexOf(draggedTodo.id);
    const toIdx = ids.indexOf(targetTodo.id);
    if (fromIdx === -1 || toIdx === -1) return;
    const nextIds = [...ids];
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

  const renderEditCard = (todo: TodoItem) => (
    <TodoEditCard
      key={todo.id}
      todo={todo}
      assignableMembers={assignableMembers}
      todoCategories={todoCategories}
      defaultPersonalMemberId={activePersonalMemberId}
      onSave={(id, updates) => {
        updateTodo(id, updates);
        setEditingTodoId(null);
      }}
      onCancel={() => setEditingTodoId(null)}
    />
  );

  return (
    <div className="space-y-3.5">
      {/* Shared 10s Undo Banner */}
      {undoState && (
        <UndoBanner
          message={
            undoState.nextDueDate ? (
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
                Erledigt &amp; entfernt: <strong>„{undoState.previousTodo.title}“</strong>
              </>
            )
          }
          onUndo={handleUndoBanner}
        />
      )}

      {/* Header + 4 Tabs: Familie | Regelmässige | Sandro | Jenni */}
      <div className="bg-white px-4 py-2.5 rounded-2xl shadow-2xs border border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <CheckSquare className="h-5 w-5 text-slate-600" />
          <h1 className="text-base sm:text-lg font-extrabold text-[#1E293B]">ToDos</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center bg-[#F4F7F5] p-1 rounded-xl border border-slate-200 gap-1">
            <button
              type="button"
              onClick={() => handleSwitchView('family')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold transition-colors ${
                activeView === 'family'
                  ? 'bg-[#5C5A52] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Home className="h-3.5 w-3.5" />
              Familie ({familyTodos.length})
            </button>

            <button
              type="button"
              onClick={() => handleSwitchView('recurring')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold transition-colors ${
                activeView === 'recurring'
                  ? 'bg-[#5C5A52] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" />
              Regelmässige ({recurringTodos.length})
            </button>

            {assignableMembers.map((m) => {
              const viewKey = `personal:${m.id}`;
              const isSelected = activeView === viewKey;
              const personalCount = openTodos.filter(
                (t) => t.scope === 'personal' && t.assigned_member_id === m.id
              ).length;

              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSwitchView(viewKey)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold transition-colors ${
                    isSelected ? 'text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                  style={isSelected ? { backgroundColor: m.color_hex } : undefined}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: isSelected ? '#FFFFFF' : m.color_hex }}
                  />
                  <span>
                    {m.display_name} ({personalCount})
                  </span>
                </button>
              );
            })}
          </div>

          {activeView === 'family' && (
            <button
              type="button"
              onClick={() => setShowNewCatForm(!showNewCatForm)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F4F7F5] hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-colors"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              Kategorie
            </button>
          )}
        </div>
      </div>

      {/* Add Custom Category Panel */}
      {showNewCatForm && activeView === 'family' && (
        <form
          onSubmit={handleCreateCategory}
          className="bg-white p-3.5 rounded-2xl shadow-sm border-2 border-[#5C5A52] flex flex-wrap items-end gap-2.5"
        >
          <div className="flex-1 min-w-[180px]">
            <label className="text-[11px] font-bold text-slate-600 block mb-1">
              Neue Kategorie anlegen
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
            className="px-4 py-2 rounded-xl bg-[#5C5A52] text-white font-bold text-xs shadow-2xs"
          >
            Anlegen
          </button>
        </form>
      )}

      {/* Context-Aware Quick-Add Form */}
      <form
        onSubmit={handleCreateTodo}
        className="bg-white p-3 rounded-2xl shadow-2xs border border-slate-200 space-y-2"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              isPersonalView && activePersonalMember
                ? `Persönliches ToDo für ${activePersonalMember.display_name} (Reihenfolge = Priorität)...`
                : activeView === 'recurring'
                  ? 'Neues regelmässiges Haushalts-ToDo (z.B. Kaffeemaschine entkalken)...'
                  : 'Neues Familien-ToDo eingeben...'
            }
            className="flex-1 min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-[#1E293B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#5C5A52]/30"
          />
          <VoiceInputButton onTranscript={(t) => setTitle(t)} />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#5C5A52] hover:bg-[#494740] text-white font-bold text-xs sm:text-sm shadow-2xs transition-colors shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">
              {activeView === 'recurring' ? 'Regelmässig anlegen' : 'Hinzufügen'}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {activeView === 'recurring' && (
            <select
              value={recurrence}
              onChange={(e) => setRecurrence(e.target.value as TodoRecurrence)}
              className="rounded-lg border border-slate-300 bg-[#F4F7F5] px-2 py-1 text-xs font-bold text-[#1E293B]"
              title="Periodizität"
            >
              {RECURRENCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  🔁 {opt.label}
                </option>
              ))}
            </select>
          )}

          {!isPersonalView && (
            <>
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
            </>
          )}

          {activeView === 'family' && (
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
          )}

          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="rounded-lg border border-slate-200 px-2 py-1 text-xs bg-[#F4F7F5] text-[#1E293B] font-semibold"
            title="Optionales Fälligkeitsdatum"
          />

          <button
            type="button"
            onClick={() => setShowNotesInput((prev) => !prev)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold border transition-colors ${
              showNotesInput || notes
                ? 'bg-[#5C5A52]/10 border-[#5C5A52]/40 text-[#242320]'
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

      {/* PERSONAL VIEW */}
      {isPersonalView && activePersonalMember ? (
        <PersonalTodoList
          member={activePersonalMember}
          personalTodos={personalListTodos}
          assignedFamilyTodos={assignedFamilyAndRecurringTodos}
          includeFamilyInPersonal={includeFamilyInPersonal}
          onToggleIncludeFamily={() => setIncludeFamilyInPersonal((prev) => !prev)}
          todayIso={todayIso}
          todoCategories={todoCategories}
          editingTodoId={editingTodoId}
          renderEditCard={renderEditCard}
          onComplete={handleCompleteTodo}
          onStartEdit={(t) => setEditingTodoId(t.id)}
          onDelete={deleteTodo}
          onReorderPersonal={reorderPersonalTodos}
        />
      ) : (
        <>
          {/* Filter Bar */}
          <div className="bg-white px-3.5 py-2.5 rounded-2xl shadow-2xs border border-slate-200 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mr-1">
                Zuweisung:
              </span>
              <button
                type="button"
                onClick={() => setFilterAssignee('all')}
                className={`px-2.5 py-1 rounded-xl text-xs font-extrabold transition-colors ${
                  filterAssignee === 'all'
                    ? 'bg-[#5C5A52] text-white shadow-2xs'
                    : 'bg-[#F4F7F5] text-slate-600 hover:text-slate-900'
                }`}
              >
                Alle ({(activeView === 'recurring' ? recurringTodos : familyTodos).length})
              </button>
              {assignableMembers.map((m) => {
                const isSelected = filterAssignee === m.id;
                const count = (activeView === 'recurring' ? recurringTodos : familyTodos).filter(
                  (t) => t.assigned_member_id === m.id
                ).length;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setFilterAssignee(m.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-extrabold transition-colors ${
                      isSelected
                        ? 'text-white shadow-2xs'
                        : 'bg-[#F4F7F5] text-slate-700 hover:bg-slate-200'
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
                    ? 'bg-[#C6923A] text-white shadow-2xs'
                    : 'bg-[#F4F7F5] text-slate-600 hover:text-slate-900'
                }`}
              >
                <Hand className="h-3 w-3" />
                <span>
                  Offen (
                  {
                    (activeView === 'recurring' ? recurringTodos : familyTodos).filter(
                      (t) => t.assigned_member_id === null
                    ).length
                  }
                  )
                </span>
              </button>
            </div>

            {activeView === 'family' && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-100">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mr-1">
                  Kategorie:
                </span>
                <button
                  type="button"
                  onClick={() => setFilterCategory('all')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                    filterCategory === 'all'
                      ? 'bg-[#5C5A52] text-white'
                      : 'bg-[#F4F7F5] text-slate-600'
                  }`}
                >
                  Alle
                </button>
                <button
                  type="button"
                  onClick={() => setFilterCategory('none')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                    filterCategory === 'none'
                      ? 'bg-[#5C5A52] text-white'
                      : 'bg-[#F4F7F5] text-slate-600'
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
                      style={
                        filterCategory === cat.slug ? { backgroundColor: cat.color_hex } : undefined
                      }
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
            )}
          </div>

          {/* Empty State / Recurring List / Family Priority List */}
          {filteredFamilyTodos.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center border border-dashed border-slate-300">
              <CheckSquare className="h-9 w-9 text-slate-400 mx-auto mb-2" />
              <p className="font-bold text-sm text-[#1E293B]">
                {activeView === 'recurring'
                  ? 'Noch keine regelmässigen ToDos angelegt.'
                  : 'Keine offenen Aufgaben in dieser Auswahl!'}
              </p>
            </div>
          ) : activeView === 'recurring' ? (
            <RecurringTodoList
              groups={groupedByRecurrence}
              todayIso={todayIso}
              todoCategories={todoCategories}
              assignableMembers={assignableMembers}
              editingTodoId={editingTodoId}
              renderEditCard={renderEditCard}
              onComplete={handleCompleteTodo}
              onStartEdit={(t) => setEditingTodoId(t.id)}
              onDelete={deleteTodo}
            />
          ) : (
            <div className="space-y-4">
              {groupedByPriority.map(({ priority: groupPrio, items }) => {
                if (items.length === 0) return null;
                const groupMeta = PRIORITY_META[groupPrio];

                return (
                  <div key={groupPrio} className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <h2
                        className={`text-xs font-extrabold uppercase tracking-wider ${groupMeta.headerAccent}`}
                      >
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
                        if (editingTodoId === todo.id) return renderEditCard(todo);

                        const cat = todo.category_slug
                          ? todoCategories.find((c) => c.slug === todo.category_slug)
                          : null;
                        const prioMeta = PRIORITY_META[todo.priority];
                        const assignedMember = todo.assigned_member_id
                          ? assignableMembers.find((m) => m.id === todo.assigned_member_id)
                          : null;
                        const isOverdue = Boolean(todo.due_date && todo.due_date < todayIso);
                        const isPopoverOpen = openAssigneePopoverId === todo.id;
                        const recurrenceLabel = getRecurrenceLabel(todo.recurrence_interval);
                        const isDragTarget =
                          dragOverTodoId === todo.id &&
                          draggedTodo &&
                          draggedTodo.priority === todo.priority &&
                          draggedTodo.id !== todo.id;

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
                              handleDropOnFamilyTodo(todo);
                            }}
                            onDragEnd={() => {
                              setDraggedTodo(null);
                              setDragOverTodoId(null);
                            }}
                            className={`bg-white rounded-2xl p-3.5 shadow-2xs border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                              isDragTarget
                                ? 'border-[#5C5A52] ring-2 ring-[#5C5A52]/25 scale-[1.01]'
                                : draggedTodo?.id === todo.id
                                  ? 'opacity-50 border-slate-300'
                                  : 'border-slate-200 hover:shadow-xs'
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <div
                                className="mt-0.5 text-slate-300 hover:text-slate-500 cursor-grab active:cursor-grabbing shrink-0"
                                title="Ziehen zum Umsortieren innerhalb dieser Priorität"
                              >
                                <GripVertical className="h-4 w-4" />
                              </div>

                              <button
                                type="button"
                                onClick={() => handleCompleteTodo(todo)}
                                className="mt-0.5 h-5 w-5 rounded-lg border-2 border-[#5C5A52] bg-white hover:bg-slate-200 flex items-center justify-center shrink-0 transition-colors"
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
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border border-slate-300 text-slate-600">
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
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                        isOverdue
                                          ? 'bg-rose-50 border-rose-200 text-rose-700'
                                          : 'bg-transparent border-slate-200 text-slate-600'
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

                            <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0 pl-7 sm:pl-0">
                              <div className="relative" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenAssigneePopoverId(isPopoverOpen ? null : todo.id)
                                  }
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border transition-colors ${
                                    assignedMember
                                      ? 'bg-[#F4F7F5] border-slate-200 hover:border-slate-400 text-[#1E293B]'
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
                                            isSelected
                                              ? 'bg-[#F4F7F5] text-[#1E293B]'
                                              : 'text-slate-700'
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
                                          {isSelected && <Check className="h-3.5 w-3.5" />}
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
                                      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-25 rounded-lg"
                                      title="Nach oben"
                                    >
                                      <ArrowUp className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === items.length - 1}
                                      onClick={() => handleMoveWithinPriority(todo, 1)}
                                      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-25 rounded-lg"
                                      title="Nach unten"
                                    >
                                      <ArrowDown className="h-3.5 w-3.5" />
                                    </button>
                                  </>
                                )}
                                <CreatorBadge memberId={todo.created_by_member_id} showName={false} />
                                <button
                                  type="button"
                                  onClick={() => setEditingTodoId(todo.id)}
                                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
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
        </>
      )}
    </div>
  );
}
