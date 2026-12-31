'use client';

import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  CheckSquare,
  Eye,
  EyeOff,
  GripVertical,
  Home,
  Pencil,
  Repeat,
  Trash2,
} from 'lucide-react';
import { HouseholdMember, TodoCategory, TodoItem } from '@/types/family';
import { getRecurrenceLabel } from '@/lib/todo-utils';

interface PersonalTodoListProps {
  member: HouseholdMember;
  personalTodos: TodoItem[];
  assignedFamilyTodos: TodoItem[];
  includeFamilyInPersonal: boolean;
  onToggleIncludeFamily: () => void;
  todayIso: string;
  todoCategories: TodoCategory[];
  editingTodoId: string | null;
  renderEditCard: (todo: TodoItem) => React.ReactNode;
  onComplete: (todo: TodoItem) => void;
  onStartEdit: (todo: TodoItem) => void;
  onDelete: (id: string) => void;
  onReorderPersonal: (orderedIds: string[]) => void;
}

export function PersonalTodoList({
  member,
  personalTodos,
  assignedFamilyTodos,
  includeFamilyInPersonal,
  onToggleIncludeFamily,
  todayIso,
  todoCategories,
  editingTodoId,
  renderEditCard,
  onComplete,
  onStartEdit,
  onDelete,
  onReorderPersonal,
}: PersonalTodoListProps) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const handleDrop = (targetId: string) => {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const ids = personalTodos.map((t) => t.id);
    const fromIdx = ids.indexOf(draggedId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const nextIds = [...ids];
    const [moved] = nextIds.splice(fromIdx, 1);
    nextIds.splice(toIdx, 0, moved);
    onReorderPersonal(nextIds);
    setDraggedId(null);
    setDragOverId(null);
  };

  const handleMove = (todoId: string, direction: -1 | 1) => {
    const ids = personalTodos.map((t) => t.id);
    const idx = ids.indexOf(todoId);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= ids.length) return;
    const nextIds = [...ids];
    const temp = nextIds[idx];
    nextIds[idx] = nextIds[targetIdx];
    nextIds[targetIdx] = temp;
    onReorderPersonal(nextIds);
  };

  return (
    <div className="space-y-3.5">
      <div className="bg-white px-4 py-2.5 rounded-2xl shadow-2xs border border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="h-6 w-6 rounded-full text-[10px] font-extrabold text-white flex items-center justify-center"
            style={{ backgroundColor: member.color_hex }}
          >
            {member.short_code}
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-[#1E293B]">
              {member.display_name}s persönliche Liste ({personalTodos.length})
            </h2>
            <p className="text-[11px] text-slate-500">
              Per Drag &amp; Drop sortieren — Reihenfolge = Priorität (erscheint nicht auf Home/Familie)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleIncludeFamily}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors ${
            includeFamilyInPersonal
              ? 'bg-[#5C5A52] border-[#5C5A52] text-white shadow-2xs'
              : 'bg-[#F4F7F5] border-slate-200 text-slate-700 hover:bg-slate-200'
          }`}
        >
          {includeFamilyInPersonal ? (
            <Eye className="h-3.5 w-3.5" />
          ) : (
            <EyeOff className="h-3.5 w-3.5" />
          )}
          <span>+ Familien- &amp; regelmässige ToDos</span>
        </button>
      </div>

      {personalTodos.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-dashed border-slate-300">
          <CheckSquare className="h-9 w-9 text-slate-400 mx-auto mb-2" />
          <p className="font-bold text-sm text-[#1E293B]">
            Noch keine persönlichen ToDos für {member.display_name}.
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Erfasse oben deine Tages- oder Wochenplanung und ordne sie per Drag &amp; Drop.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {personalTodos.map((todo, idx) => {
            if (editingTodoId === todo.id) return renderEditCard(todo);
            const isOverdue = Boolean(todo.due_date && todo.due_date < todayIso);
            const isDragTarget = dragOverId === todo.id && draggedId && draggedId !== todo.id;

            return (
              <div
                key={todo.id}
                draggable
                onDragStart={() => setDraggedId(todo.id)}
                onDragOver={(e) => {
                  if (draggedId) {
                    e.preventDefault();
                    setDragOverId(todo.id);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDrop(todo.id);
                }}
                onDragEnd={() => {
                  setDraggedId(null);
                  setDragOverId(null);
                }}
                className={`bg-white rounded-2xl p-3.5 shadow-2xs border transition-all flex items-center justify-between gap-3 ${
                  isDragTarget
                    ? 'border-[#5C5A52] ring-2 ring-[#5C5A52]/25 scale-[1.01]'
                    : draggedId === todo.id
                      ? 'opacity-50 border-slate-300'
                      : 'border-slate-200 hover:shadow-xs'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div
                    className="mt-0.5 text-slate-300 hover:text-slate-500 cursor-grab active:cursor-grabbing shrink-0"
                    title="Ziehen zum Umsortieren"
                  >
                    <GripVertical className="h-4 w-4" />
                  </div>

                  <span className="mt-0.5 text-[11px] font-extrabold text-slate-400 w-4 text-right shrink-0">
                    {idx + 1}.
                  </span>

                  <button
                    type="button"
                    onClick={() => onComplete(todo)}
                    className="mt-0.5 h-5 w-5 rounded-lg border-2 border-[#5C5A52] bg-white hover:bg-slate-200 flex items-center justify-center shrink-0 transition-colors"
                    title="Als erledigt abhaken & entfernen"
                  />

                  <div className="space-y-0.5 min-w-0">
                    {todo.due_date && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          isOverdue
                            ? 'bg-rose-50 border-rose-200 text-rose-700'
                            : 'bg-transparent border-slate-200 text-slate-600'
                        }`}
                      >
                        <Calendar className="h-3 w-3" />
                        {new Intl.DateTimeFormat('de-CH', {
                          day: '2-digit',
                          month: '2-digit',
                        }).format(new Date(`${todo.due_date}T12:00:00`))}
                      </span>
                    )}
                    <h3 className="font-extrabold text-sm text-[#1E293B] leading-snug">
                      {todo.title}
                    </h3>
                    {todo.notes && <p className="text-xs text-slate-600">{todo.notes}</p>}
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  {personalTodos.length > 1 && (
                    <>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMove(todo.id, -1)}
                        className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-25 rounded-lg"
                        title="Nach oben"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === personalTodos.length - 1}
                        onClick={() => handleMove(todo.id, 1)}
                        className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-25 rounded-lg"
                        title="Nach unten"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onStartEdit(todo)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
                    title="Bearbeiten / zu Familie verschieben"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(todo.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg"
                    title="Löschen"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {includeFamilyInPersonal && (
        <div className="space-y-2 pt-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-1 flex items-center gap-1.5">
            <Home className="h-3.5 w-3.5" />
            Zugewiesene Familien- &amp; regelmässige ToDos ({assignedFamilyTodos.length})
          </h3>
          {assignedFamilyTodos.length === 0 ? (
            <p className="text-xs text-slate-500 italic bg-white p-4 rounded-2xl border border-slate-200">
              Aktuell keine Familien- oder regelmässigen ToDos direkt {member.display_name} zugewiesen.
            </p>
          ) : (
            <div className="space-y-2">
              {assignedFamilyTodos.map((todo) => {
                if (editingTodoId === todo.id) return renderEditCard(todo);
                const cat = todo.category_slug
                  ? todoCategories.find((c) => c.slug === todo.category_slug)
                  : null;
                const recurrenceLabel = getRecurrenceLabel(todo.recurrence_interval);
                return (
                  <div
                    key={todo.id}
                    className="bg-white rounded-2xl p-3 shadow-2xs border border-slate-200 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => onComplete(todo)}
                        className="mt-0.5 h-5 w-5 rounded-lg border-2 border-[#5C5A52] bg-white hover:bg-slate-200 flex items-center justify-center shrink-0"
                      />
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border border-slate-200 text-slate-600">
                            🏠 Familie
                          </span>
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
                          {todo.due_date && (
                            <span className="text-[10px] font-bold text-slate-500">
                              Fällig:{' '}
                              {new Intl.DateTimeFormat('de-CH', {
                                day: '2-digit',
                                month: '2-digit',
                              }).format(new Date(`${todo.due_date}T12:00:00`))}
                            </span>
                          )}
                        </div>
                        <p className="font-extrabold text-sm text-[#1E293B] truncate">
                          {todo.title}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onStartEdit(todo)}
                      className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg shrink-0"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
