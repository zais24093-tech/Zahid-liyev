import React from 'react';
import { Car, Home, Play, RotateCcw, Trophy } from 'lucide-react';
import { RaceResult } from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onGarage: () => void;
  onTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onRestart,
  onGarage,
  onTitle,
}) => (
  <div
    className="fixed inset-0 z-30 flex items-center justify-center bg-[#06101c]/70 p-4"
    role="dialog"
    aria-modal="true"
    aria-labelledby="pause-title"
  >
    <div className="w-full max-w-sm rounded-xl border border-white/20 bg-[#0d1c2f] p-6 text-white shadow-2xl">
      <h2 id="pause-title" className="font-display text-2xl font-extrabold text-center">
        Pauza
      </h2>
      <div className="mt-5 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={onResume}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-extrabold text-[#0c1a2b] transition hover:bg-amber-400"
        >
          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
          <span>Davam et</span>
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white/20"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Yenidən başla</span>
        </button>
        <button
          type="button"
          onClick={onGarage}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white/20"
        >
          <Car className="h-4 w-4 text-sky-300" aria-hidden="true" />
          <span>Qaraj</span>
        </button>
        <button
          type="button"
          onClick={onTitle}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-transparent px-4 py-2 text-sm font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          <Home className="h-4 w-4" aria-hidden="true" />
          <span>Əsas menyu</span>
        </button>
      </div>
    </div>
  </div>
);

interface ResultModalProps {
  result: RaceResult;
  onReplay: () => void;
  onGarage: () => void;
  onTitle: () => void;
}

export const ResultModal: React.FC<ResultModalProps> = ({
  result,
  onReplay,
  onGarage,
  onTitle,
}) => (
  <div
    className="fixed inset-0 z-30 flex items-center justify-center bg-[#06101c]/75 p-4"
    role="dialog"
    aria-modal="true"
    aria-labelledby="result-title"
  >
    <div className="w-full max-w-md rounded-xl border border-white/20 bg-[#0d1c2f] p-6 text-white shadow-2xl">
      <div className="flex flex-col items-center text-center">
        <Trophy
          className={`h-10 w-10 ${result.timedOut ? 'text-slate-400' : 'text-amber-400'}`}
          aria-hidden="true"
        />
        <h2 id="result-title" className="mt-2 font-display text-2xl font-extrabold">
          {result.timedOut
            ? 'Vaxt Bitdi'
            : result.won
              ? '1-ci Yer! Qalib!'
              : `${result.placement}-ci Yer · Finiş!`}
        </h2>
        <p className="text-xs text-slate-300">
          {result.title}
          {result.isNewBest && ' · Yeni rekord!'}
        </p>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-2.5 text-center">
        <div className="rounded-lg border border-white/15 bg-[#13263d] p-2.5">
          <div className="text-[11px] text-slate-300">Vaxt</div>
          <div className="mt-0.5 font-mono-num text-lg font-bold text-white">
            {result.timeElapsed.toFixed(1)}s
          </div>
        </div>
        <div className="rounded-lg border border-white/15 bg-[#13263d] p-2.5">
          <div className="text-[11px] text-slate-300">Nöqtələr</div>
          <div className="mt-0.5 font-mono-num text-lg font-bold text-white">
            {result.checkpointsHit}/{result.totalCheckpoints}
          </div>
        </div>
        <div className="rounded-lg border border-amber-400/40 bg-[#1c2f44] p-2.5">
          <div className="text-[11px] text-amber-200">Mükafat</div>
          <div className="mt-0.5 font-mono-num text-lg font-extrabold text-amber-300">
            +${result.prizeMoney}
          </div>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-2">
        <button
          type="button"
          data-start="true"
          onClick={onReplay}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-extrabold text-[#0c1a2b] transition hover:bg-amber-400"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Yenidən yarış</span>
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onGarage}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/20"
          >
            <Car className="h-4 w-4 text-sky-300" aria-hidden="true" />
            <span>Qaraj</span>
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/20"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Əsas menyu</span>
          </button>
        </div>
      </div>
    </div>
  </div>
);
