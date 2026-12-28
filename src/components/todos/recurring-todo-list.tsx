'use client';

import React from 'react';
import { Calendar, Pencil, Repeat, Trash2 } from 'lucide-react';
import { HouseholdMember, TodoCategory, TodoItem, TodoRecurrence } from '@/types/family';

interface RecurringGroup {
  interval: TodoRecurrence;
  label: string;
  items: TodoItem[];
}

interface RecurringTodoListProps {
  groups: RecurringGroup[];
  todayIso: string;
  todoCategories: TodoCategory[];
  assignableMembers: HouseholdMember[];
  editingTodoId: string | null;
  renderEditCard: (todo: TodoItem) => React.ReactNode;
  onComplete: (todo: TodoItem) => void;
  onStartEdit: (todo: TodoItem) => void;
  onDelete: (id: string) => void;
}

export function RecurringTodoList({
  groups,
  todayIso,
  todoCategories,
  assignableMembers,
  editingTodoId,
  renderEditCard,
  onComplete,
  onStartEdit,
  onDelete,
}: RecurringTodoListProps) {
  return (
    <div className="space-y-4">
      {groups.map(({ interval, label, items }) => {
        if (items.length === 0) return null;
        return (
          <div key={interval} className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <Repeat className="h-3.5 w-3.5" />
                {label} ({items.length})
              </h2>
            </div>

            <div className="space-y-2">
              {items.map((todo) => {
                if (editingTodoId === todo.id) return renderEditCard(todo);

                const cat = todo.category_slug
                  ? todoCategories.find((c) => c.slug === todo.category_slug)
                  : null;
                const assignedMember = todo.assigned_member_id
                  ? assignableMembers.find((m) => m.id === todo.assigned_member_id)
                  : null;
                const isOverdue = Boolean(todo.due_date && todo.due_date < todayIso);
                const isDueToday = Boolean(todo.due_date && todo.due_date === todayIso);

                return (
                  <div
                    key={todo.id}
                    className="bg-white rounded-2xl p-3.5 shadow-2xs border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => onComplete(todo)}
                        className="mt-0.5 h-5 w-5 rounded-lg border-2 border-[#5C5A52] bg-white hover:bg-slate-200 flex items-center justify-center shrink-0 transition-colors"
                        title={`Als erledigt abhaken (nächste Fälligkeit: ${label})`}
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
                          {todo.due_date && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                isOverdue
                                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                                  : isDueToday
                                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                                    : 'bg-transparent border-slate-200 text-slate-600'
                              }`}
                            >
                              <Calendar className="h-3 w-3" />
                              {isOverdue
                                ? 'Überfällig: '
                                : isDueToday
                                  ? 'Heute fällig: '
                                  : 'Nächste Fälligkeit: '}
                              {new Intl.DateTimeFormat('de-CH', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric',
                              }).format(new Date(`${todo.due_date}T12:00:00`))}
                            </span>
                          )}
                          {assignedMember && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: assignedMember.color_hex }}
                              />
                              {assignedMember.display_name}
                            </span>
                          )}
                        </div>

                        <h3 className="font-extrabold text-sm text-[#1E293B] leading-snug">
                          {todo.title}
                        </h3>
                        {todo.notes && <p className="text-xs text-slate-600">{todo.notes}</p>}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onStartEdit(todo)}
                        className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
                        title="Bearbeiten"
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
          </div>
        );
      })}
    </div>
  );
}
