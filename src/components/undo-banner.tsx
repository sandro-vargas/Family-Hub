'use client';

import React from 'react';
import { CheckCircle2, RotateCcw } from 'lucide-react';

interface UndoBannerProps {
  message: React.ReactNode;
  onUndo: () => void;
}

export function UndoBanner({ message, onUndo }: UndoBannerProps) {
  return (
    <div className="bg-[#242320] text-[#F4F2ED] px-4 py-2.5 rounded-2xl shadow-md border border-[#33302B] flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-xs font-semibold min-w-0">
        <CheckCircle2 className="h-4 w-4 text-[#C4B9A5] shrink-0" />
        <span className="truncate">{message}</span>
      </div>
      <button
        type="button"
        onClick={onUndo}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F4F2ED] text-[#242320] hover:bg-white text-xs font-extrabold shrink-0 transition-colors"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        Rückgängig
      </button>
    </div>
  );
}
