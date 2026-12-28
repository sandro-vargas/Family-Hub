'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Compass,
  Sparkles,
  ExternalLink,
  CalendarPlus,
  CheckCircle2,
  RefreshCw,
  Heart,
  Users,
  Dices,
  Plus,
  Trash2,
  Globe,
  CalendarDays,
  CloudSun,
  Lightbulb,
} from 'lucide-react';
import { useFamily } from '@/context/family-context';
import { VoiceInputButton } from '@/components/voice-input-button';
import { ZURICH_OBERLAND_EVENT_PORTALS } from '@/lib/seed-data';
import { LeisureAudience, LeisureIdea } from '@/types/family';
import type { CrawledRegionalEvent } from '@/app/api/leisure/events/route';

interface DailyWeatherForecastItem {
  date: string;
  tempMax: number;
  tempMin: number;
  weatherCode: number;
  conditionLabel: string;
  precipProbability: number;
  recommendedWeatherMode: 'sun' | 'rain';
}

function getUpcomingWeekendDates(): { iso: string; label: string; group: 'this' | 'next' }[] {
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  const day = now.getDay(); // 0=Sun .. 6=Sat
  const daysToSat = (6 - day + 7) % 7;

  const makeDay = (offsetDays: number, group: 'this' | 'next') => {
    const d = new Date(now);
    d.setDate(now.getDate() + offsetDays);
    const iso = d.toISOString().split('T')[0];
    const label = new Intl.DateTimeFormat('de-CH', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
    }).format(d);
    return { iso, label, group };
  };

  return [
    makeDay(daysToSat, 'this'),
    makeDay(daysToSat + 1, 'this'),
    makeDay(daysToSat + 7, 'next'),
    makeDay(daysToSat + 8, 'next'),
  ];
}

const IDEA_TAG_PRESETS = ['Outdoor', 'Indoor', 'Abend', 'Halbtag', 'Ganztag', 'Essen & Trinken'];

export default function LeisurePage() {
  const {
    calendarEvents,
    addCalendarEvent,
    members,
    leisureIdeas,
    addLeisureIdea,
    deleteLeisureIdea,
    runWithKioskActor,
  } = useFamily();

  const weekendDays = useMemo(() => getUpcomingWeekendDates(), []);

  // Top-level Audience Mode: Family vs Couple vs All
  const [audienceMode, setAudienceMode] = useState<'all' | 'family' | 'couple'>('all');
  // Clean 3-Tab Structure
  const [activeTab, setActiveTab] = useState<'events' | 'ideas' | 'ai'>('events');

  // Selected target day for scheduling
  const [plannedDate, setPlannedDate] = useState<string>(weekendDays[0]?.iso || new Date().toISOString().split('T')[0]);
  const [addedBanner, setAddedBanner] = useState<string | null>(null);

  // Weather & Season
  const [seasonLabel, setSeasonLabel] = useState<string>('Winter');
  const [dailyForecast, setDailyForecast] = useState<DailyWeatherForecastItem[]>([]);
  const [weatherMode, setWeatherMode] = useState<'any' | 'sun' | 'rain'>('any');

  // Crawled Regional Events
  const [crawledEvents, setCrawledEvents] = useState<CrawledRegionalEvent[]>([]);
  const [isLoadingEvents, setIsLoadingEvents] = useState<boolean>(true);

  // Bucket-List Idea Form
  const [ideaTitle, setIdeaTitle] = useState('');
  const [ideaAudience, setIdeaAudience] = useState<LeisureAudience>('family');
  const [ideaUrl, setIdeaUrl] = useState('');
  const [ideaNotes, setIdeaNotes] = useState('');
  const [ideaTags, setIdeaTags] = useState<string[]>([]);
  const [randomPick, setRandomPick] = useState<LeisureIdea | null>(null);

  // AI Finder
  const [aiQuery, setAiQuery] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<any[]>([]);

  const adultMemberIds = members.filter((m) => m.role === 'adult').map((m) => m.id);
  const familyMemberIds = members.filter((m) => m.role !== 'kiosk').map((m) => m.id);

  useEffect(() => {
    fetch('/api/weather')
      .then((r) => r.json())
      .then((data) => {
        if (data.seasonLabel) setSeasonLabel(data.seasonLabel);
        if (Array.isArray(data.dailyForecast)) {
          setDailyForecast(data.dailyForecast);
        }
      })
      .catch(() => null);

    fetch('/api/leisure/events')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.events)) setCrawledEvents(data.events);
      })
      .catch(() => null)
      .finally(() => setIsLoadingEvents(false));
  }, []);

  const refreshCrawledEvents = () => {
    setIsLoadingEvents(true);
    fetch('/api/leisure/events')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.events)) setCrawledEvents(data.events);
      })
      .finally(() => setIsLoadingEvents(false));
  };

  const scheduleToCalendar = (item: {
    title: string;
    location?: string;
    description?: string;
    url?: string | null;
    forCouple?: boolean;
  }) => {
    const isCouple = item.forCouple ?? audienceMode === 'couple';
    const startHour = isCouple ? '19:00' : '10:00';
    const endHour = isCouple ? '22:00' : '15:00';

    runWithKioskActor(() => {
      addCalendarEvent({
        title: item.title,
        location: item.location || 'Region Zürich / Zürcher Oberland',
        description: item.description || null,
        external_url: item.url || null,
        start_at: new Date(`${plannedDate}T${startHour}:00`).toISOString(),
        end_at: new Date(`${plannedDate}T${endHour}:00`).toISOString(),
        is_all_day: false,
        assigned_member_ids: isCouple ? adultMemberIds : familyMemberIds,
        category: 'family',
      });
      setAddedBanner(`„${item.title}“ für den ${plannedDate} im Kalender eingetragen!`);
      setTimeout(() => setAddedBanner(null), 5000);
    });
  };

  const filteredIdeas = useMemo(() => {
    return leisureIdeas.filter((idea) => {
      if (audienceMode === 'all') return true;
      return idea.audience === audienceMode || idea.audience === 'both';
    });
  }, [audienceMode, leisureIdeas]);

  const handleToggleTag = (tag: string) => {
    setIdeaTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleCreateIdea = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ideaTitle.trim()) return;
    runWithKioskActor(() => {
      addLeisureIdea({
        title: ideaTitle.trim(),
        audience: ideaAudience,
        tags: ideaTags,
        url: ideaUrl.trim() || null,
        notes: ideaNotes.trim() || null,
      });
      setIdeaTitle('');
      setIdeaUrl('');
      setIdeaNotes('');
      setIdeaTags([]);
    });
  };

  const handleRollRandomIdea = () => {
    if (filteredIdeas.length === 0) return;
    const picked = filteredIdeas[Math.floor(Math.random() * filteredIdeas.length)];
    setRandomPick(picked);
  };

  const handleAskGeminiLeisure = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsGenerating(true);
    try {
      const modePrefix =
        audienceMode === 'couple'
          ? 'Paarzeit / Date-Night für Sandro & Jenni (ohne Kind) in Region Zürich / Zürcher Oberland / Rapperswil'
          : 'Familienausflug mit Kleinkind Chiara im Zürcher Oberland (max. 30 Min. ab 8624 Grüt ZH)';

      const response = await fetch('/api/ai/leisure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: aiQuery.trim() ? `${modePrefix}: ${aiQuery.trim()}` : `${modePrefix} (${seasonLabel})`,
          weatherFilter: weatherMode,
          seasonLabel,
        }),
      });
      const data = await response.json();
      setAiSuggestions(data.suggestions || []);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-4">
      {addedBanner && (
        <div className="bg-[#74956C] text-white px-4 py-2.5 rounded-2xl shadow-sm flex items-center justify-between gap-2 text-xs font-bold">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{addedBanner}</span>
          </div>
          <Link
            href="/calendar"
            className="px-2.5 py-1 rounded-lg bg-white text-[#74956C] font-extrabold shrink-0"
          >
            Kalender öffnen
          </Link>
        </div>
      )}

      {/* Header + Audience Mode Switcher (Familie vs Paarzeit) */}
      <div className="bg-white px-4 py-3 rounded-2xl shadow-xs border border-slate-200/90 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Compass className="h-5 w-5 text-[#3B9B78]" />
          <div>
            <h1 className="text-base sm:text-lg font-extrabold text-[#1E293B] leading-tight">
              Freizeit &amp; Wochenend-Inspiration
            </h1>
            <p className="text-[11px] text-slate-500">
              {seasonLabel} • Region 8624 Grüt ZH &amp; Zürich
            </p>
          </div>
        </div>

        {/* Audience Toggle */}
        <div className="flex items-center gap-1 bg-[#F4F7F5] p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setAudienceMode('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors ${
              audienceMode === 'all' ? 'bg-[#1E293B] text-white' : 'text-slate-600'
            }`}
          >
            Alle
          </button>
          <button
            type="button"
            onClick={() => {
              setAudienceMode('family');
              setIdeaAudience('family');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors ${
              audienceMode === 'family' ? 'bg-[#74956C] text-white' : 'text-slate-600'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Familie
          </button>
          <button
            type="button"
            onClick={() => {
              setAudienceMode('couple');
              setIdeaAudience('couple');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors ${
              audienceMode === 'couple' ? 'bg-rose-500 text-white' : 'text-slate-600'
            }`}
          >
            <Heart className="h-3.5 w-3.5" />
            Paarzeit
          </button>
        </div>
      </div>

      {/* Compact Weekend Planner ("Dieses & nächstes Wochenende" + Calendar Free Check) */}
      <div className="bg-white p-3.5 rounded-2xl shadow-xs border border-slate-200/90 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold text-[#1E293B] flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4 text-[#5CA6CE]" />
            Wochenend-Check (Ziel-Datum für Kalender-Übernahme wählen)
          </span>
          <input
            type="date"
            value={plannedDate}
            onChange={(e) => setPlannedDate(e.target.value)}
            className="rounded-lg border border-slate-200 bg-[#F4F7F5] px-2 py-1 text-xs font-bold text-[#1E293B]"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {weekendDays.map((wd) => {
            const isSelected = plannedDate === wd.iso;
            const dayEventsCount = calendarEvents.filter(
              (ev) => ev.category !== 'meal' && ev.category !== 'todo' && ev.start_at.slice(0, 10) === wd.iso
            ).length;
            const forecast = dailyForecast.find((f) => f.date === wd.iso);

            return (
              <button
                key={wd.iso}
                type="button"
                onClick={() => {
                  setPlannedDate(wd.iso);
                  if (forecast?.recommendedWeatherMode) {
                    setWeatherMode(forecast.recommendedWeatherMode);
                  }
                }}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  isSelected
                    ? 'bg-[#5CA6CE]/12 border-[#5CA6CE] ring-1 ring-[#5CA6CE]/30'
                    : 'bg-[#F4F7F5] border-slate-200 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#1E293B]">{wd.label}</span>
                  <span className="text-[10px] font-bold text-slate-400">
                    {wd.group === 'this' ? 'Dieses WE' : 'Nächstes WE'}
                  </span>
                </div>
                <div className="flex items-center justify-between mt-1.5">
                  <span
                    className={`text-[11px] font-extrabold ${
                      dayEventsCount === 0 ? 'text-[#74956C]' : 'text-amber-700'
                    }`}
                  >
                    {dayEventsCount === 0 ? '✓ Noch frei' : `${dayEventsCount} Termin(e)`}
                  </span>
                  {forecast && (
                    <span className="text-[11px] font-bold text-slate-600 inline-flex items-center gap-0.5">
                      <CloudSun className="h-3 w-3 text-[#5CA6CE]" />
                      {forecast.tempMax}°
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3-Tab Navigation */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('events')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 ${
            activeTab === 'events'
              ? 'bg-[#1E293B] text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Globe className="h-3.5 w-3.5" />
          Aktuelle Events ({crawledEvents.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('ideas')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 ${
            activeTab === 'ideas'
              ? 'bg-[#74956C] text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Lightbulb className="h-3.5 w-3.5" />
          Unsere Ideen ({filteredIdeas.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('ai')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 ${
            activeTab === 'ai'
              ? 'bg-[#5CA6CE] text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          KI-Ideenfinder
        </button>
      </div>

      {/* TAB 1: Current Crawled Regional Events */}
      {activeTab === 'events' && (
        <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200/90 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-extrabold text-sm text-[#1E293B]">
                Aktuelle Veranstaltungen in der Region
              </h2>
              <p className="text-[11px] text-slate-500">
                Direkt aus regionalen Eventkalendern — inkl. Fundstellen-Link &amp; 1-Klick Kalender-Übernahme
              </p>
            </div>
            <button
              type="button"
              onClick={refreshCrawledEvents}
              disabled={isLoadingEvents}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F4F7F5] hover:bg-slate-200/70 text-xs font-bold text-slate-700"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoadingEvents ? 'animate-spin' : ''}`} />
              Aktualisieren
            </button>
          </div>

          {isLoadingEvents ? (
            <p className="text-xs text-slate-500 py-6 text-center">Lade aktuelle Veranstaltungen...</p>
          ) : crawledEvents.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              Momentan keine Events geladen. Nutze die Direktlinks unten oder „Aktualisieren“.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {crawledEvents.map((ev, idx) => (
                <div
                  key={`${ev.title}-${idx}`}
                  className="p-3.5 rounded-2xl bg-[#F4F7F5] border border-slate-200/80 flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                      <span className="px-2 py-0.5 rounded-full bg-[#5CA6CE]/15 text-[#2d7ba4]">
                        {ev.portalName}
                      </span>
                      {ev.dateLabel && (
                        <span className="px-2 py-0.5 rounded-full bg-white text-slate-600 border border-slate-200">
                          {ev.dateLabel}
                        </span>
                      )}
                      {ev.location && (
                        <span className="text-slate-500">{ev.location}</span>
                      )}
                    </div>
                    <h3 className="font-extrabold text-sm text-[#1E293B]">{ev.title}</h3>
                    {ev.description && (
                      <p className="text-xs text-slate-600 line-clamp-2">{ev.description}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <a
                      href={ev.foundAtUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#2d7ba4] hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Details / Quelle
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        scheduleToCalendar({
                          title: ev.title,
                          location: ev.location || ev.portalName,
                          description: ev.description || undefined,
                          url: ev.foundAtUrl,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#74956C] hover:bg-[#618059] text-white text-xs font-bold"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      In Kalender
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Direct Portal Links */}
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-slate-500">Eventkalender direkt:</span>
            {ZURICH_OBERLAND_EVENT_PORTALS.map((p) => (
              <a
                key={p.url}
                href={p.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F4F7F5] hover:bg-slate-200/70 text-[11px] font-bold text-slate-700"
              >
                {p.title}
                <ExternalLink className="h-3 w-3 text-[#5CA6CE]" />
              </a>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: Our Bucket List (Ideas for Couple & Family) */}
      {activeTab === 'ideas' && (
        <div className="space-y-3.5">
          {/* Random Inspiration Picker */}
          <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200/90 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-extrabold text-sm text-[#1E293B]">
                Unsere Inspirations- &amp; Bucket-List
              </h2>
              <p className="text-xs text-slate-500">
                Sammelt hier Ausflüge, Restaurants, Thermen &amp; Konzerte für Paarzeit oder Familie.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRollRandomIdea}
              disabled={filteredIdeas.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#5CA6CE] hover:bg-[#488eb5] disabled:opacity-50 text-white text-xs font-extrabold shadow-xs"
            >
              <Dices className="h-4 w-4" />
              Zufalls-Idee würfeln
            </button>
          </div>

          {randomPick && (
            <div className="bg-gradient-to-r from-[#74956C]/15 to-[#5CA6CE]/15 border-2 border-[#74956C] p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#3b5236]">
                  🎲 Vorschlag für den {plannedDate}
                </span>
                <h3 className="font-extrabold text-base text-[#1E293B]">{randomPick.title}</h3>
                {randomPick.notes && (
                  <p className="text-xs text-slate-600 mt-0.5">{randomPick.notes}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  scheduleToCalendar({
                    title: randomPick.title,
                    description: randomPick.notes || undefined,
                    url: randomPick.url,
                    forCouple: randomPick.audience === 'couple',
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#74956C] text-white text-xs font-extrabold"
              >
                <CalendarPlus className="h-4 w-4" />
                Einplanen
              </button>
            </div>
          )}

          {/* Add New Idea Form */}
          <form
            onSubmit={handleCreateIdea}
            className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200/90 space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={ideaTitle}
                onChange={(e) => setIdeaTitle(e.target.value)}
                placeholder="Neue Idee (z.B. Restaurant am See, Therme, Zoo, Wanderung)..."
                className="sm:col-span-6 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-[#1E293B]"
              />
              <select
                value={ideaAudience}
                onChange={(e) => setIdeaAudience(e.target.value as LeisureAudience)}
                className="sm:col-span-3 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-[#1E293B]"
              >
                <option value="family">👨‍👩‍👧 Familie</option>
                <option value="couple">💑 Paarzeit</option>
                <option value="both">✨ Beides</option>
              </select>
              <button
                type="submit"
                className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#74956C] hover:bg-[#618059] text-white font-bold text-xs py-2 px-3"
              >
                <Plus className="h-4 w-4" />
                Idee speichern
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="url"
                value={ideaUrl}
                onChange={(e) => setIdeaUrl(e.target.value)}
                placeholder="Optionaler Link (https://...)"
                className="rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-1.5 text-xs text-[#1E293B]"
              />
              <input
                type="text"
                value={ideaNotes}
                onChange={(e) => setIdeaNotes(e.target.value)}
                placeholder="Kurze Notiz (z.B. Vorab reservieren)..."
                className="rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-1.5 text-xs text-[#1E293B]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {IDEA_TAG_PRESETS.map((tag) => {
                const active = ideaTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleToggleTag(tag)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                      active
                        ? 'bg-[#5CA6CE] border-[#5CA6CE] text-white'
                        : 'bg-[#F4F7F5] border-slate-200 text-slate-600'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </form>

          {/* Idea Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredIdeas.map((idea) => (
              <div
                key={idea.id}
                className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200/90 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        idea.audience === 'couple'
                          ? 'bg-rose-100 text-rose-800'
                          : idea.audience === 'family'
                            ? 'bg-[#74956C]/15 text-[#3b5236]'
                            : 'bg-[#5CA6CE]/15 text-[#2d7ba4]'
                      }`}
                    >
                      {idea.audience === 'couple'
                        ? '💑 Paarzeit'
                        : idea.audience === 'family'
                          ? '👨‍👩‍👧 Familie'
                          : '✨ Beides'}
                    </span>
                    {idea.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <h3 className="font-extrabold text-sm text-[#1E293B]">{idea.title}</h3>
                  {idea.notes && <p className="text-xs text-slate-600">{idea.notes}</p>}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    {idea.url && (
                      <a
                        href={idea.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#2d7ba4] hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Link
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteLeisureIdea(idea.id)}
                      className="p-1 text-slate-400 hover:text-red-600 rounded-lg"
                      title="Idee entfernen"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      scheduleToCalendar({
                        title: idea.title,
                        description: idea.notes || undefined,
                        url: idea.url,
                        forCouple: idea.audience === 'couple',
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#74956C] hover:bg-[#618059] text-white text-xs font-bold"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    In Kalender
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Focused AI Idea Finder */}
      {activeTab === 'ai' && (
        <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200/90 space-y-3.5">
          <form onSubmit={handleAskGeminiLeisure} className="space-y-2.5">
            <p className="text-xs text-slate-600 font-semibold">
              Aktiver Modus:{' '}
              <strong className="text-[#1E293B]">
                {audienceMode === 'couple'
                  ? '💑 Paarzeit (Sandro & Jenni)'
                  : '👨‍👩‍👧 Familie (mit Chiara)'}
              </strong>{' '}
              • Ziel-Datum: <strong>{plannedDate}</strong>
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={aiQuery}
                onChange={(e) => setAiQuery(e.target.value)}
                placeholder={
                  audienceMode === 'couple'
                    ? 'z.B. Gemütliches Abendessen + Bar in Rapperswil oder Zürich...'
                    : 'z.B. Schlechtwetter-Idee für Samstagvormittag mit Kleinkind...'
                }
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#1E293B]"
              />
              <VoiceInputButton onTranscript={(t) => setAiQuery(t)} />
              <button
                type="submit"
                disabled={isGenerating}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5CA6CE] hover:bg-[#488eb5] text-white text-xs font-extrabold shrink-0"
              >
                <Sparkles className="h-4 w-4" />
                {isGenerating ? 'Suche...' : 'Ideen finden'}
              </button>
            </div>
          </form>

          {aiSuggestions.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
              {aiSuggestions.map((s, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-2xl bg-[#F4F7F5] border border-slate-200/80 flex flex-col justify-between gap-2"
                >
                  <div className="space-y-1">
                    <h3 className="font-extrabold text-sm text-[#1E293B]">{s.title}</h3>
                    {s.municipality && (
                      <p className="text-[11px] font-bold text-[#5CA6CE]">{s.municipality}</p>
                    )}
                    <p className="text-xs text-slate-600">{s.description}</p>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        scheduleToCalendar({
                          title: s.title,
                          location: s.municipality,
                          description: s.description,
                          url: s.event_url,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#74956C] text-white text-xs font-bold"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      In Kalender
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
