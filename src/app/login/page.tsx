'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ShieldCheck, Delete, RotateCcw, Home, KeyRound } from 'lucide-react';
import { useFamily } from '@/context/family-context';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get('redirect') || '/';

  const { members, setActiveMemberId, activeMember } = useFamily();

  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState<string>(activeMember?.id || '');
  const [isDark, setIsDark] = useState<boolean>(false);

  useEffect(() => {
    if (!selectedMemberId && activeMember?.id) {
      setSelectedMemberId(activeMember.id);
    }
  }, [activeMember, selectedMemberId]);

  // Respect the same Stil C time-based Dark Mode (19:00-07:00) or saved user preference
  useEffect(() => {
    const saved = localStorage.getItem('family_hub_theme_mode');
    const hour = new Date().getHours();
    const isNight = hour >= 19 || hour < 7;
    setIsDark(saved === 'dark' || ((saved === 'auto' || !saved) && isNight));
  }, []);

  const handleKeyPress = (digit: string) => {
    if (pin.length < 8) {
      const nextPin = pin + digit;
      setPin(nextPin);
      setError(null);

      // Auto-submit on 4-digit code
      if (nextPin.length === 4) {
        attemptLogin(nextPin);
      }
    }
  };

  const handleBackspace = () => {
    setPin((prev) => prev.slice(0, -1));
    setError(null);
  };

  const handleClear = () => {
    setPin('');
    setError(null);
  };

  const attemptLogin = async (passcodeToTry: string) => {
    if (!passcodeToTry || isLoading) return;
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeToTry }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        if (selectedMemberId) {
          setActiveMemberId(selectedMemberId);
        }
        router.push(redirectUrl);
        router.refresh();
      } else {
        setError(data.error || 'Ungültiger Familien-Code');
        setPin('');
      }
    } catch {
      setError('Verbindungsfehler beim Anmelden');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    attemptLogin(pin);
  };

  return (
    <div
      className={`min-h-screen flex flex-col justify-center items-center p-4 relative overflow-hidden select-none transition-colors duration-300 ${
        isDark ? 'bg-[#151412] text-[#F4F2ED]' : 'bg-[#F3F2EF] text-[#242320]'
      }`}
    >
      <div
        className={`relative z-10 w-full max-w-sm sm:max-w-md rounded-[32px] p-6 sm:p-8 shadow-xl border flex flex-col items-center text-center transition-colors ${
          isDark
            ? 'bg-[#1F1E1B] border-[#33302B]'
            : 'bg-white border-[#E5E2DC]'
        }`}
      >
        {/* Brand Icon (Stil C Taupe / Sand) */}
        <div
          className={`h-16 w-16 sm:h-20 sm:w-20 rounded-[24px] flex items-center justify-center shadow-sm mb-4 ${
            isDark
              ? 'bg-[#C4B9A5] text-[#151412]'
              : 'bg-[#5C5A52] text-white'
          }`}
        >
          <Home className="h-8 w-8 sm:h-10 sm:w-10" />
        </div>

        <div
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold mb-2 border ${
            isDark
              ? 'bg-[#181714] border-[#33302B] text-[#C4B9A5]'
              : 'bg-[#F7F6F3] border-[#E5E2DC] text-[#5C5A52]'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>Geschützter Familienbereich</span>
        </div>

        <h1
          className={`text-2xl sm:text-3xl font-extrabold tracking-tight ${
            isDark ? 'text-[#F4F2ED]' : 'text-[#242320]'
          }`}
        >
          Family Hub
        </h1>
        <p
          className={`text-xs sm:text-sm font-semibold mt-1 ${
            isDark ? 'text-[#A09B91]' : 'text-[#6F6C65]'
          }`}
        >
          8624 Grüt (ZH) • Bitte Familien-Code eingeben
        </p>

        {/* Member Selector */}
        {members.length > 0 && (
          <div className="mt-5 w-full">
            <span
              className={`text-[11px] font-bold uppercase tracking-wider block mb-2 ${
                isDark ? 'text-[#8B867D]' : 'text-[#8B867D]'
              }`}
            >
              Wer bist du?
            </span>
            <div className="flex items-center justify-center gap-2">
              {members
                .filter((m) => m.is_selectable_actor)
                .map((m) => {
                  const isSelected = selectedMemberId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMemberId(m.id)}
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-2xl text-xs font-bold transition-all border ${
                        isSelected
                          ? isDark
                            ? 'bg-[#C4B9A5] border-[#C4B9A5] text-[#151412] shadow-xs scale-105'
                            : 'bg-[#5C5A52] border-[#5C5A52] text-white shadow-xs scale-105'
                          : isDark
                            ? 'bg-[#181714] border-[#33302B] text-[#CCC7BD] hover:bg-[#2A2824]'
                            : 'bg-[#F7F6F3] border-[#E5E2DC] text-[#5C5A52] hover:bg-white'
                      }`}
                    >
                      <span
                        className="h-5 w-5 rounded-full flex items-center justify-center text-[10px] font-extrabold text-white"
                        style={{ backgroundColor: m.color_hex }}
                      >
                        {m.short_code}
                      </span>
                      <span>{m.display_name}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        {/* PIN Indicators Display */}
        <div className="mt-6 flex items-center justify-center gap-3">
          {[0, 1, 2, 3].map((idx) => {
            const hasDigit = pin.length > idx;
            return (
              <div
                key={idx}
                className={`h-4 w-4 rounded-full transition-all duration-200 ${
                  hasDigit
                    ? isDark
                      ? 'bg-[#C4B9A5] scale-125 shadow-xs'
                      : 'bg-[#5C5A52] scale-125 shadow-xs'
                    : isDark
                      ? 'bg-[#2A2824] border border-[#3E3A33]'
                      : 'bg-[#E7E4DD] border border-[#D7D3CB]'
                }`}
              />
            );
          })}
        </div>

        {/* Error message */}
        {error && (
          <div
            className={`mt-3 text-xs font-bold px-3 py-1.5 rounded-xl border ${
              isDark
                ? 'text-[#E7A09A] bg-[#B95C55]/15 border-[#B95C55]/35'
                : 'text-rose-700 bg-rose-50 border-rose-200'
            }`}
          >
            {error}
          </div>
        )}

        {/* Keyboard input option */}
        <form onSubmit={handleSubmit} className="mt-3 w-full">
          <input
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            value={pin}
            onChange={(e) => {
              setPin(e.target.value.slice(0, 8));
              setError(null);
            }}
            placeholder="PIN oder Code"
            className={`w-full text-center tracking-widest text-lg font-bold py-2 rounded-2xl border focus:outline-none focus:ring-2 ${
              isDark
                ? 'bg-[#181714] border-[#33302B] text-[#F4F2ED] placeholder:text-[#78736A] focus:ring-[#C4B9A5]/40'
                : 'bg-[#F7F6F3] border-[#E5E2DC] text-[#242320] placeholder:text-[#9C968C] focus:ring-[#5C5A52]/30'
            }`}
          />
        </form>

        {/* Tactile Keypad */}
        <div className="mt-5 grid grid-cols-3 gap-2.5 sm:gap-3 w-full max-w-[280px]">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleKeyPress(digit)}
              className={`h-14 sm:h-16 rounded-[20px] text-xl sm:text-2xl font-extrabold shadow-2xs active:scale-95 transition-all flex items-center justify-center border ${
                isDark
                  ? 'bg-[#262420] hover:bg-[#312E29] text-[#F4F2ED] border-[#33302B]'
                  : 'bg-[#F7F6F3] hover:bg-[#EFECE6] text-[#242320] border-[#E5E2DC]'
              }`}
            >
              {digit}
            </button>
          ))}

          <button
            type="button"
            onClick={handleClear}
            className={`h-14 sm:h-16 rounded-[20px] text-xs font-bold shadow-2xs active:scale-95 transition-all flex items-center justify-center border ${
              isDark
                ? 'bg-[#181714] hover:bg-[#262420] text-[#A09B91] border-[#33302B]'
                : 'bg-[#EFECE6] hover:bg-[#E5E2DC] text-[#6F6C65] border-[#E5E2DC]'
            }`}
            title="Löschen"
          >
            <RotateCcw className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => handleKeyPress('0')}
            className={`h-14 sm:h-16 rounded-[20px] text-xl sm:text-2xl font-extrabold shadow-2xs active:scale-95 transition-all flex items-center justify-center border ${
              isDark
                ? 'bg-[#262420] hover:bg-[#312E29] text-[#F4F2ED] border-[#33302B]'
                : 'bg-[#F7F6F3] hover:bg-[#EFECE6] text-[#242320] border-[#E5E2DC]'
            }`}
          >
            0
          </button>

          <button
            type="button"
            onClick={handleBackspace}
            className={`h-14 sm:h-16 rounded-[20px] shadow-2xs active:scale-95 transition-all flex items-center justify-center border ${
              isDark
                ? 'bg-[#181714] hover:bg-[#262420] text-[#A09B91] border-[#33302B]'
                : 'bg-[#EFECE6] hover:bg-[#E5E2DC] text-[#6F6C65] border-[#E5E2DC]'
            }`}
            title="Rücktaste"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>

        {/* Submit button */}
        <button
          type="button"
          onClick={() => attemptLogin(pin)}
          disabled={isLoading || pin.length === 0}
          className={`mt-5 w-full py-3 px-4 rounded-2xl font-extrabold text-sm shadow-sm active:scale-98 transition-all flex items-center justify-center gap-2 disabled:opacity-45 ${
            isDark
              ? 'bg-[#C4B9A5] hover:bg-[#d2c8b6] text-[#151412]'
              : 'bg-[#5C5A52] hover:bg-[#494740] text-white'
          }`}
        >
          {isLoading ? (
            <span>Wird überprüft...</span>
          ) : (
            <>
              <KeyRound className="h-4 w-4" />
              <span>Entsperren</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F3F2EF]">
          <div className="h-10 w-10 border-4 border-[#5C5A52] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
