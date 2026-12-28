import { TodoPriority, TodoRecurrence } from '@/types/family';

export const PRIORITY_ORDER: TodoPriority[] = ['high', 'normal', 'low'];

export const PRIORITY_META: Record<
  TodoPriority,
  { label: string; badgeBg: string; badgeText: string; headerAccent: string; rank: number }
> = {
  high: {
    label: 'Hoch / Dringend',
    badgeBg: 'bg-transparent border-rose-300/80',
    badgeText: 'text-rose-700',
    headerAccent: 'text-rose-700',
    rank: 3,
  },
  normal: {
    label: 'Normal',
    badgeBg: 'bg-transparent border-slate-300',
    badgeText: 'text-slate-600',
    headerAccent: 'text-slate-600',
    rank: 2,
  },
  low: {
    label: 'Niedrig',
    badgeBg: 'bg-transparent border-slate-200',
    badgeText: 'text-slate-500',
    headerAccent: 'text-slate-500',
    rank: 1,
  },
};

export const RECURRENCE_OPTIONS: { value: TodoRecurrence; label: string }[] = [
  { value: 'weekly', label: 'Wöchentlich' },
  { value: 'biweekly', label: 'Alle 2 Wochen' },
  { value: 'monthly', label: 'Monatlich' },
  { value: 'quarterly', label: 'Quartalsweise' },
  { value: 'semiannual', label: 'Halbjährlich' },
  { value: 'yearly', label: 'Jährlich' },
];

export function getRecurrenceLabel(interval?: TodoRecurrence | null): string | null {
  if (!interval) return null;
  return RECURRENCE_OPTIONS.find((o) => o.value === interval)?.label || null;
}

export function getTodayIso(): string {
  return new Date().toISOString().split('T')[0];
}

export function addRecurrenceInterval(baseDateIso: string, interval: TodoRecurrence): string {
  const [y, m, d] = baseDateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  switch (interval) {
    case 'weekly':
      dt.setUTCDate(dt.getUTCDate() + 7);
      break;
    case 'biweekly':
      dt.setUTCDate(dt.getUTCDate() + 14);
      break;
    case 'monthly':
      dt.setUTCMonth(dt.getUTCMonth() + 1);
      break;
    case 'quarterly':
      dt.setUTCMonth(dt.getUTCMonth() + 3);
      break;
    case 'semiannual':
      dt.setUTCMonth(dt.getUTCMonth() + 6);
      break;
    case 'yearly':
      dt.setUTCFullYear(dt.getUTCFullYear() + 1);
      break;
  }
  return dt.toISOString().split('T')[0];
}
