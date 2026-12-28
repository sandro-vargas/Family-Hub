'use client';

import React, { useState } from 'react';
import { Check, X } from 'lucide-react';
import {
  HouseholdMember,
  TodoCategory,
  TodoItem,
  TodoPriority,
  TodoRecurrence,
  TodoScope,
} from '@/types/family';
import { RECURRENCE_OPTIONS, getTodayIso } from '@/lib/todo-utils';

interface TodoEditCardProps {
  todo: TodoItem;
  assignableMembers: HouseholdMember[];
  todoCategories: TodoCategory[];
  defaultPersonalMemberId?: string | null;
  onSave: (
    id: string,
    updates: {
      title: string;
      notes: string | null;
      priority: TodoPriority;
      scope: TodoScope;
      assigned_member_id: string | null;
      due_date: string | null;
      category_slug: string | null;
      recurrence_interval: TodoRecurrence | null;
    }
  ) => void;
  onCancel: () => void;
}

export function TodoEditCard({
  todo,
  assignableMembers,
  todoCategories,
  defaultPersonalMemberId,
  onSave,
  onCancel,
}: TodoEditCardProps) {
  const [editTitle, setEditTitle] = useState(todo.title);
  const [editNotes, setEditNotes] = useState(todo.notes || '');
  const [editPriority, setEditPriority] = useState<TodoPriority>(todo.priority);
  const [editScope, setEditScope] = useState<TodoScope>(
    todo.scope === 'personal' ? 'personal' : 'family'
  );
  const [editAssignedId, setEditAssignedId] = useState<string>(
    todo.assigned_member_id || 'unassigned'
  );
  const [editDueDate, setEditDueDate] = useState<string>(todo.due_date || '');
  const [editCategorySlug, setEditCategorySlug] = useState<string>(todo.category_slug || '');
  const [editRecurrence, setEditRecurrence] = useState<TodoRecurrence | ''>(
    todo.recurrence_interval || ''
  );

  const isEditingRecurring = Boolean(editScope === 'family' && editRecurrence);
  const showCategoryPicker = editScope === 'family' && !isEditingRecurring;

  const handleSave = () => {
    if (!editTitle.trim()) return;
    const nextRecurrence: TodoRecurrence | null =
      editScope === 'personal' ? null : editRecurrence || null;
    const nextDueDate: string | null = editDueDate || (nextRecurrence ? getTodayIso() : null);
    const nextCategory: string | null =
      editScope === 'personal'
        ? null
        : nextRecurrence
          ? 'household'
          : editCategorySlug || null;
    const nextAssigned =
      editScope === 'personal' && editAssignedId === 'unassigned'
        ? defaultPersonalMemberId || assignableMembers[0]?.id || null
        : editAssignedId === 'unassigned'
          ? null
          : editAssignedId;

    onSave(todo.id, {
      title: editTitle.trim(),
      notes: editNotes.trim() || null,
      priority: editPriority,
      scope: editScope,
      assigned_member_id: nextAssigned,
      due_date: nextDueDate,
      category_slug: nextCategory,
      recurrence_interval: nextRecurrence,
    });
  };

  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm border-2 border-[#5C5A52] space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
        <input
          type="text"
          value={editTitle}
          onChange={(e) => setEditTitle(e.target.value)}
          className={`${showCategoryPicker ? 'md:col-span-5' : 'md:col-span-8'} rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-[#1E293B]`}
          placeholder="Titel"
        />
        <select
          value={editScope}
          onChange={(e) => {
            const nextScope = e.target.value as TodoScope;
            setEditScope(nextScope);
            if (nextScope === 'personal') {
              setEditCategorySlug('');
              setEditRecurrence('');
            }
          }}
          className="md:col-span-4 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E293B]"
        >
          <option value="family">🏠 Familie</option>
          <option value="personal">👤 Persönlich</option>
        </select>
        {showCategoryPicker && (
          <select
            value={editCategorySlug}
            onChange={(e) => setEditCategorySlug(e.target.value)}
            className="md:col-span-3 rounded-xl border border-[#5C5A52] bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E293B]"
            title="Kategorie wählen"
          >
            <option value="">Kategorie wählen (keine)</option>
            {todoCategories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
        {editScope === 'family' && isEditingRecurring && (
          <select
            value={editRecurrence}
            onChange={(e) => setEditRecurrence(e.target.value as TodoRecurrence)}
            className="md:col-span-3 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E293B]"
          >
            {RECURRENCE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                🔁 {opt.label}
              </option>
            ))}
          </select>
        )}
        {editScope === 'family' && (
          <select
            value={editPriority}
            onChange={(e) => setEditPriority(e.target.value as TodoPriority)}
            className="md:col-span-2 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E293B]"
          >
            <option value="high">🔥 Hoch</option>
            <option value="normal">⚡ Normal</option>
            <option value="low">🌱 Niedrig</option>
          </select>
        )}
        <select
          value={editAssignedId}
          onChange={(e) => setEditAssignedId(e.target.value)}
          className={`${
            editScope === 'family' ? 'md:col-span-2' : 'md:col-span-4'
          } rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E293B]`}
        >
          {editScope === 'family' && <option value="unassigned">🤝 Offen</option>}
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
          className={`${
            editScope === 'family' ? 'md:col-span-2' : 'md:col-span-4'
          } rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E293B]`}
        />
        <input
          type="text"
          value={editNotes}
          onChange={(e) => setEditNotes(e.target.value)}
          placeholder="Notiz..."
          className={`${
            editScope === 'family'
              ? isEditingRecurring
                ? 'md:col-span-3'
                : 'md:col-span-6'
              : 'md:col-span-4'
          } rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-[#1E293B]`}
        />
      </div>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1"
        >
          <X className="h-3.5 w-3.5" /> Abbrechen
        </button>
        <button
          type="button"
          onClick={handleSave}
          className="px-3 py-1.5 rounded-lg bg-[#5C5A52] text-white text-xs font-bold flex items-center gap-1"
        >
          <Check className="h-3.5 w-3.5" /> Speichern
        </button>
      </div>
    </div>
  );
}
