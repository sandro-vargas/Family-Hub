'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CloudSun,
  CalendarDays,
  Wind,
  ArrowRight,
  RefreshCw,
  Clock,
  CheckSquare,
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  ShoppingCart,
  PackagePlus,
  Repeat,
  Plus,
  X,
} from 'lucide-react';
import { useFamily, getRecurrenceLabel } from '@/context/family-context';
import { CalendarEvent, TodoItem, WeatherData } from '@/types/family';
import { MEMBER_TOCHTER_ID } from '@/lib/seed-data';

function getWeekDays(baseDate: Date, weekOffset: number): Date[] {
  const start = new Date(baseDate);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() + weekOffset * 7);
  const days: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    days.push(d);
  }
  return days;
}

function toIsoDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function HomeDashboardPage() {
  const {
    household,
    members,
    calendarEvents,
    addCalendarEvent,
    todos,
    todoCategories,
    completeTodoAndRemove,
    restoreTodo,
    claimTodo,
    shoppingItems,
    householdNeeds,
    syncWithGoogleCalendar,
    isSyncingGoogle,
    isKioskMode,
    runWithKioskActor,
    getMemberById,
  } = useFamily();

  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [now, setNow] = useState<Date>(new Date());
  const [mounted, setMounted] = useState(false);

  // Weekly Calendar Filter & Quick-Add State
  const [selectedMemberFilter, setSelectedMemberFilter] = useState<string>('all');
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [quickEventDate, setQuickEventDate] = useState<string | null>(null);
  const [quickEventTitle, setQuickEventTitle] = useState('');
  const [quickEventTime, setQuickEventTime] = useState('18:00');

  // 10s ToDo Undo Banner State
  const [undoState, setUndoState] = useState<{
    previousTodo: TodoItem;
    nextDueDate: string | null;
  } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const assignableMembers = useMemo(
    () => members.filter((m) => m.role === 'adult'),
    [members]
  );

  const handleCompleteTodoWithUndo = (todo: TodoItem) => {
    const result = completeTodoAndRemove(todo.id);
    if (!result) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoState(result);
    undoTimerRef.current = setTimeout(() => {
      setUndoState(null);
    }, 10_000);
  };

  const handleUndoTodo = () => {
    if (!undoState) return;
    restoreTodo(undoState.previousTodo);
    setUndoState(null);
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
  };

  const handleQuickAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickEventDate || !quickEventTitle.trim()) return;
    const [h, m] = quickEventTime.split(':').map(Number);
    const endH = Math.min(23, (h || 0) + 1);
    const endTime = `${String(endH).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}`;
    const startIso = new Date(`${quickEventDate}T${quickEventTime}:00`).toISOString();
    const endIso = new Date(`${quickEventDate}T${endTime}:00`).toISOString();
    const assigned =
      selectedMemberFilter !== 'all'
        ? [selectedMemberFilter]
        : assignableMembers.map((mem) => mem.id);

    runWithKioskActor(() => {
      addCalendarEvent({
        title: quickEventTitle.trim(),
        start_at: startIso,
        end_at: endIso,
        is_all_day: false,
        assigned_member_ids: assigned,
        category: 'family',
      });
      setQuickEventTitle('');
      setQuickEventDate(null);
    });
  };

  useEffect(() => {
    setMounted(true);
    fetch('/api/weather')
      .then((r) => r.json())
      .then((data) => setWeather(data))
      .catch(() => null);

    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => {
      clearInterval(timer);
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const weekDays = useMemo(() => getWeekDays(now, weekOffset), [now, weekOffset]);
  const todayIso = toIsoDate(now);
  const in3DaysIso = useMemo(() => {
    const d = new Date(now);
    d.setDate(d.getDate() + 3);
    return toIsoDate(d);
  }, [now]);

  // Only real calendar events (no ToDos, no legacy Meals); Chiara always visible
  const filteredEvents = useMemo(() => {
    return calendarEvents.filter((ev) => {
      if (ev.category === 'meal' || ev.category === 'todo') return false;
      if (selectedMemberFilter === 'all') return true;
      const includesSelected = ev.assigned_member_ids.includes(selectedMemberFilter);
      const includesChiara = ev.assigned_member_ids.includes(MEMBER_TOCHTER_ID);
      return includesSelected || includesChiara;
    });
  }, [calendarEvents, selectedMemberFilter]);

  const todayEvents = useMemo(
    () => filteredEvents.filter((ev) => ev.start_at.slice(0, 10) === todayIso),
    [filteredEvents, todayIso]
  );

  // Person color logic: >1 person -> Gray (#64748B), 1 person -> member color_hex
  const getEventColor = (ev: CalendarEvent): string => {
    if (ev.assigned_member_ids.length > 1) return '#64748B';
    if (ev.assigned_member_ids.length === 1) {
      const member = getMemberById(ev.assigned_member_ids[0]);
      return member?.color_hex || '#5CA6CE';
    }
    return '#64748B';
  };

  const handleManualSync = async () => {
    const res = await syncWithGoogleCalendar();
    setSyncFeedback(res.message);
    setTimeout(() => setSyncFeedback(null), 4000);
  };

  // Dashboard ToDo Filter:
  // Only show IMPORTANT recurring ToDos (high priority OR due within 3 days / overdue)
  // OR ToDos that have a category assigned!
  const dashboardTodos = useMemo(() => {
    const priorityWeight = { high: 3, normal: 2, low: 1 };
    return todos
      .filter((t) => {
        if (t.is_completed) return false;
        if (t.scope === 'personal') return false;
        const isImportantRecurring =
          Boolean(t.recurrence_interval) &&
          (t.priority === 'high' || Boolean(t.due_date && t.due_date <= in3DaysIso));
        const hasCategory = Boolean(t.category_slug);
        return isImportantRecurring || hasCategory;
      })
      .sort((a, b) => {
        const diff = priorityWeight[b.priority] - priorityWeight[a.priority];
        if (diff !== 0) return diff;
        if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
        if (a.due_date) return -1;
        if (b.due_date) return 1;
        return 0;
      });
  }, [in3DaysIso, todos]);

  const openShoppingCount = shoppingItems.filter((i) => !i.is_checked).length;
  const openNeeds = householdNeeds.filter((n) => !n.is_purchased);
  const urgentNeedsCount = openNeeds.filter((n) => n.priority === 'high').length;

  const formattedDate = mounted
    ? new Intl.DateTimeFormat('de-CH', {
        weekday: isKioskMode ? 'long' : 'short',
        day: '2-digit',
        month: isKioskMode ? 'long' : 'short',
      }).format(now)
    : '';

  const formattedTime = mounted ? now.toTimeString().slice(0, 5) : '';

  return (
    <div className="space-y-4">
      {/* 10s Undo Banner */}
      {undoState && (
        <div className="bg-[#1E293B] text-white px-4 py-2.5 rounded-2xl shadow-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold min-w-0">
            <Check className="h-4 w-4 text-[#74956C] shrink-0" />
            <span className="truncate">
              {undoState.nextDueDate
                ? `Erledigt: „${undoState.previousTodo.title}“ (neu fällig: ${undoState.nextDueDate})`
                : `Erledigt & entfernt: „${undoState.previousTodo.title}“`}
            </span>
          </div>
          <button
            type="button"
            onClick={handleUndoTodo}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-[#1E293B] hover:bg-slate-100 text-xs font-extrabold shrink-0 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Rückgängig
          </button>
        </div>
      )}

      {/* BLOCK 1: "Heute auf einen Blick" Header Bar (scales up cleanly in iPad Mode) */}
      <div
        className={`bg-white/90 backdrop-blur-md rounded-2xl shadow-xs border border-white flex flex-wrap items-center justify-between gap-3 ${
          isKioskMode ? 'px-5 py-4' : 'px-4 py-2.5'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`rounded-2xl bg-gradient-to-br from-[#74956C] to-[#5CA6CE] text-white flex items-center justify-center font-black shadow-xs shrink-0 ${
              isKioskMode ? 'h-12 w-12 text-base' : 'h-9 w-9 text-xs'
            }`}
          >
            {formattedTime || 'FH'}
          </div>
          <div>
            <div className="flex flex-wrap items-baseline gap-2">
              <h1
                className={`font-extrabold text-[#1E293B] leading-tight ${
                  isKioskMode ? 'text-xl sm:text-2xl' : 'text-sm sm:text-base'
                }`}
              >
                {formattedDate} {!isKioskMode && `• ${formattedTime} Uhr`}
              </h1>
              <span className="text-xs font-bold text-[#74956C] hidden sm:inline">
                {household.weather_location_name}
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              {todayEvents.length === 0
                ? 'Heute keine Termine eingetragen'
                : `Heute: ${todayEvents
                    .slice(0, 2)
                    .map((ev) =>
                      ev.is_all_day
                        ? ev.title
                        : `${new Date(ev.start_at).toTimeString().slice(0, 5)} ${ev.title}`
                    )
                    .join(' • ')}${todayEvents.length > 2 ? ` (+${todayEvents.length - 2})` : ''}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            className={`inline-flex items-center gap-2 bg-[#F4F7F5] rounded-xl border border-slate-200/80 ${
              isKioskMode ? 'px-4 py-2 text-sm' : 'px-3 py-1.5 text-xs'
            }`}
          >
            <CloudSun className={`${isKioskMode ? 'h-5 w-5' : 'h-4 w-4'} text-[#5CA6CE]`} />
            <span className="font-extrabold text-[#1E293B]">
              {weather ? `${weather.temperature}°C` : '16°C'}
            </span>
            <span className="text-slate-500 hidden sm:inline">
              {weather?.conditionLabel || 'Grüt ZH'}
            </span>
            <span className="text-slate-400 hidden md:flex items-center gap-1">
              <Wind className="h-3.5 w-3.5 text-[#5CA6CE]" /> {weather?.windSpeed ?? 8} km/h
            </span>
          </div>
        </div>
      </div>

      {/* UNIFIED DASHBOARD GRID: Stacked on Phone, 2-Column Split-View in iPad Mode */}
      <div
        className={
          isKioskMode
            ? 'grid grid-cols-1 lg:grid-cols-12 gap-4 items-start'
            : 'space-y-4'
        }
      >
        {/* BLOCK 2: 7-Day Weekly Calendar Overview */}
        <div
          className={`bg-white/95 backdrop-blur-xl rounded-3xl p-4 sm:p-5 shadow-md border border-white space-y-3.5 ${
            isKioskMode ? 'lg:col-span-7' : ''
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#5CA6CE] to-[#3B82A6] flex items-center justify-center text-white shadow-xs shrink-0">
                <CalendarDays className="h-4 w-4" />
              </span>
              <div>
                <h2
                  className={`font-extrabold text-[#1E293B] ${
                    isKioskMode ? 'text-lg' : 'text-base'
                  }`}
                >
                  Wochenübersicht
                </h2>
                <p className="text-[11px] text-slate-500">
                  Chiara wird immer mit angezeigt
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Person Filter Pills */}
              <div className="flex items-center gap-1 bg-[#F4F7F5] p-1 rounded-xl border border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setSelectedMemberFilter('all')}
                  className={`px-2 py-1 rounded-lg text-xs font-extrabold transition-all ${
                    selectedMemberFilter === 'all'
                      ? 'bg-[#1E293B] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Alle
                </button>
                {members
                  .filter((m) => m.role !== 'kiosk')
                  .map((m) => {
                    const isSelected = selectedMemberFilter === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMemberFilter(m.id)}
                        className={`px-2 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                          isSelected
                            ? 'text-white shadow-xs'
                            : 'text-slate-600 hover:bg-white'
                        }`}
                        style={isSelected ? { backgroundColor: m.color_hex } : undefined}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: isSelected ? '#FFFFFF' : m.color_hex }}
                        />
                        <span>{m.display_name}</span>
                      </button>
                    );
                  })}
              </div>

              {/* Week Navigation */}
              <div className="flex items-center gap-0.5 bg-[#F4F7F5] p-1 rounded-xl border border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setWeekOffset((w) => w - 1)}
                  className="p-1 rounded-lg hover:bg-white text-slate-600"
                  title="Vorherige Woche"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setWeekOffset(0)}
                  className="px-2 py-0.5 rounded-lg hover:bg-white text-[11px] font-extrabold text-slate-700"
                >
                  Heute
                </button>
                <button
                  type="button"
                  onClick={() => setWeekOffset((w) => w + 1)}
                  className="p-1 rounded-lg hover:bg-white text-slate-600"
                  title="Nächste Woche"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {!isKioskMode && (
                <button
                  type="button"
                  onClick={handleManualSync}
                  disabled={isSyncingGoogle}
                  className="p-2 rounded-xl bg-[#5CA6CE]/15 hover:bg-[#5CA6CE]/25 text-[#2d7ba4] transition-colors"
                  title="Mit Google Kalender abgleichen"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isSyncingGoogle ? 'animate-spin' : ''}`} />
                </button>
              )}
            </div>
          </div>

          {syncFeedback && (
            <div className="px-3 py-2 rounded-xl bg-[#74956C]/15 text-[#3b5236] text-xs font-bold">
              {syncFeedback}
            </div>
          )}

          {/* Quick Inline Add Event for Clicked Day */}
          {quickEventDate && (
            <form
              onSubmit={handleQuickAddEvent}
              className="p-3 rounded-2xl bg-[#F4F7F5] border border-[#5CA6CE]/40 flex flex-wrap items-center gap-2"
            >
              <span className="text-xs font-extrabold text-[#2d7ba4]">
                + Termin am{' '}
                {new Intl.DateTimeFormat('de-CH', {
                  weekday: 'short',
                  day: '2-digit',
                  month: '2-digit',
                }).format(new Date(`${quickEventDate}T12:00:00`))}
                :
              </span>
              <input
                type="text"
                autoFocus
                value={quickEventTitle}
                onChange={(e) => setQuickEventTitle(e.target.value)}
                placeholder="Titel..."
                className="flex-1 min-w-[140px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-[#1E293B]"
              />
              <input
                type="time"
                value={quickEventTime}
                onChange={(e) => setQuickEventTime(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-[#1E293B]"
              />
              <button
                type="submit"
                className="px-3 py-1 rounded-lg bg-[#74956C] text-white text-xs font-bold"
              >
                Speichern
              </button>
              <button
                type="button"
                onClick={() => setQuickEventDate(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </form>
          )}

          {/* 7-Day Grid */}
          <div
            className={`grid gap-2 ${
              isKioskMode
                ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'
                : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-7'
            }`}
          >
            {weekDays.map((day) => {
              const iso = toIsoDate(day);
              const isToday = iso === todayIso;
              const dayEvents = filteredEvents.filter((ev) => ev.start_at.slice(0, 10) === iso);
              const weekdayShort = new Intl.DateTimeFormat('de-CH', { weekday: 'short' }).format(day);
              const dayNum = new Intl.DateTimeFormat('de-CH', {
                day: '2-digit',
                month: '2-digit',
              }).format(day);

              return (
                <div
                  key={iso}
                  className={`rounded-2xl p-2.5 border transition-all flex flex-col gap-1.5 ${
                    isToday
                      ? 'bg-[#74956C]/10 border-[#74956C] ring-1 ring-[#74956C]/30'
                      : 'bg-[#F4F7F5]/75 border-slate-200/80'
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-slate-200/60 pb-1">
                    <span
                      className={`font-extrabold uppercase ${
                        isKioskMode ? 'text-xs' : 'text-[11px]'
                      } ${isToday ? 'text-[#3b5236]' : 'text-slate-600'}`}
                    >
                      {weekdayShort} {dayNum}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuickEventDate(iso)}
                      className="p-0.5 rounded-md text-slate-400 hover:text-[#74956C] hover:bg-white transition-colors"
                      title={`Termin am ${dayNum} hinzufügen`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {dayEvents.length === 0 ? (
                    <p className="text-[11px] text-slate-400 italic py-1">Frei</p>
                  ) : (
                    <div className="space-y-1.5">
                      {dayEvents.map((ev) => {
                        const color = getEventColor(ev);
                        const timeStr = ev.is_all_day
                          ? 'Ganztags'
                          : new Date(ev.start_at).toTimeString().slice(0, 5);
                        return (
                          <div
                            key={ev.id}
                            className="rounded-xl bg-white p-1.5 shadow-2xs border border-slate-100"
                            style={{ borderLeftWidth: '4px', borderLeftColor: color }}
                          >
                            <div className="flex items-center gap-1 text-[10px] font-bold text-slate-500">
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: color }}
                              />
                              <Clock className="h-2.5 w-2.5 shrink-0" />
                              <span>{timeStr}</span>
                            </div>
                            <p
                              className={`font-bold text-[#1E293B] leading-snug line-clamp-2 ${
                                isKioskMode ? 'text-xs' : 'text-[11px]'
                              }`}
                            >
                              {ev.title}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
            <div className="flex flex-wrap items-center gap-2.5">
              {members
                .filter((m) => m.role !== 'kiosk')
                .map((m) => (
                  <span key={m.id} className="inline-flex items-center gap-1 font-semibold">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: m.color_hex }}
                    />
                    {m.display_name}
                  </span>
                ))}
              <span className="inline-flex items-center gap-1 font-semibold">
                <span className="h-2.5 w-2.5 rounded-full bg-[#64748B]" />
                Mehrere
              </span>
            </div>
            <Link
              href="/calendar"
              className="font-extrabold text-[#2d7ba4] hover:underline inline-flex items-center gap-1"
            >
              Monatsansicht <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* BLOCK 3: Focus Column (Shopping & Needs Status Pills + Filtered Important/Categorized ToDos) */}
        <div className={`space-y-3.5 ${isKioskMode ? 'lg:col-span-5' : ''}`}>
          {/* Slim Status Pills for Einkauf & Bedarf */}
          <div className="grid grid-cols-2 gap-3">
            <Link
              href="/shopping"
              className="bg-white/95 rounded-2xl p-3.5 shadow-sm border border-white hover:border-[#74956C]/40 transition-all flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-9 w-9 rounded-xl bg-[#74956C]/15 text-[#74956C] flex items-center justify-center shrink-0">
                  <ShoppingCart className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-slate-500">Einkauf</p>
                  <p
                    className={`font-extrabold text-[#1E293B] truncate ${
                      isKioskMode ? 'text-base' : 'text-sm'
                    }`}
                  >
                    {openShoppingCount} offen
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
            </Link>

            <Link
              href="/needs"
              className="bg-white/95 rounded-2xl p-3.5 shadow-sm border border-white hover:border-[#7E6BCE]/40 transition-all flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-9 w-9 rounded-xl bg-[#7E6BCE]/15 text-[#7E6BCE] flex items-center justify-center shrink-0">
                  <PackagePlus className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-slate-500">Bedarf</p>
                  <p
                    className={`font-extrabold text-[#1E293B] truncate ${
                      isKioskMode ? 'text-base' : 'text-sm'
                    }`}
                  >
                    {urgentNeedsCount > 0
                      ? `${urgentNeedsCount} dringend`
                      : `${openNeeds.length} offen`}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
            </Link>
          </div>

          {/* Focused ToDos Card (Only Important Recurring OR Categorized ToDos) */}
          <div className="bg-white/95 backdrop-blur-xl rounded-3xl p-4 sm:p-5 shadow-md border border-white space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#EAB308] to-[#CA8A04] flex items-center justify-center text-white shadow-xs shrink-0">
                  <CheckSquare className="h-4 w-4" />
                </span>
                <div>
                  <h2
                    className={`font-extrabold text-[#1E293B] ${
                      isKioskMode ? 'text-lg' : 'text-base'
                    }`}
                  >
                    Wichtige &amp; kategorisierte ToDos ({dashboardTodos.length})
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Fällige regelmässige &amp; kategorisierte Aufgaben
                  </p>
                </div>
              </div>

              <Link
                href="/todos"
                className="text-xs font-extrabold text-[#2d7ba4] hover:underline inline-flex items-center gap-1 shrink-0"
              >
                Alle <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {dashboardTodos.length === 0 ? (
              <p className="text-xs text-slate-500 italic py-3 text-center">
                Alles erledigt — keine dringenden oder kategorisierten ToDos offen!
              </p>
            ) : (
              <div className="space-y-2">
                {dashboardTodos.slice(0, isKioskMode ? 8 : 6).map((todo) => {
                  const cat = todo.category_slug
                    ? todoCategories.find((c) => c.slug === todo.category_slug)
                    : null;
                  const recurrenceLabel = getRecurrenceLabel(todo.recurrence_interval);
                  const isOverdue = Boolean(todo.due_date && todo.due_date < todayIso);

                  return (
                    <div
                      key={todo.id}
                      className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-[#F4F7F5] border border-slate-200/80"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => handleCompleteTodoWithUndo(todo)}
                          className="mt-0.5 h-5 w-5 rounded-lg border-2 border-[#74956C] bg-white hover:bg-[#74956C]/15 flex items-center justify-center shrink-0"
                          title="Als erledigt abhaken"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1">
                            {cat && (
                              <span
                                className="px-1.5 py-0.5 rounded-full text-[9px] font-bold text-white"
                                style={{ backgroundColor: cat.color_hex }}
                              >
                                {cat.name}
                              </span>
                            )}
                            {recurrenceLabel && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-[#74956C]/15 text-[#3b5236]">
                                <Repeat className="h-2.5 w-2.5" />
                                {recurrenceLabel}
                              </span>
                            )}
                            {todo.due_date && (
                              <span
                                className={`text-[10px] font-bold ${
                                  isOverdue ? 'text-rose-600' : 'text-slate-500'
                                }`}
                              >
                                {isOverdue ? 'Überfällig ' : 'Bis '}
                                {new Intl.DateTimeFormat('de-CH', {
                                  day: '2-digit',
                                  month: '2-digit',
                                }).format(new Date(`${todo.due_date}T12:00:00`))}
                              </span>
                            )}
                          </div>
                          <p
                            className={`font-extrabold text-[#1E293B] truncate ${
                              isKioskMode ? 'text-sm' : 'text-xs'
                            }`}
                          >
                            {todo.title}
                          </p>
                        </div>
                      </div>

                      {!isKioskMode && (
                        <select
                          value={todo.assigned_member_id || 'unassigned'}
                          onChange={(e) =>
                            claimTodo(
                              todo.id,
                              e.target.value === 'unassigned' ? null : e.target.value
                            )
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 shrink-0"
                        >
                          <option value="unassigned">Offen</option>
                          {assignableMembers.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.display_name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
