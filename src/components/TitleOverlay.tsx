import React from 'react';
import { Car, Flag, Globe, Map, Play, Volume2, VolumeX } from 'lucide-react';
import { MAP_SPEC_MAP, MapId, SaveState, VEHICLES } from '../game/types';

interface TitleOverlayProps {
  save: SaveState;
  activeMap: MapId;
  muted: boolean;
  onPlay: () => void;
  onOpenWorld: () => void;
  onOpenMaps: () => void;
  onOpenEvents: () => void;
  onOpenGarage: () => void;
  onToggleMute: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  save,
  activeMap,
  muted,
  onPlay,
  onOpenWorld,
  onOpenMaps,
  onOpenEvents,
  onOpenGarage,
  onToggleMute,
}) => {
  const mapSpec = MAP_SPEC_MAP[activeMap];
  const isDesert = activeMap === 'desert';
  const isOpenWorld = activeMap === 'open_world';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-7">
      {/* Subtle top and bottom scrims for crisp contrast over bright winter sky/desert */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-44"
        style={{
          background:
            'linear-gradient(180deg, rgba(11,24,42,0.74) 0%, rgba(11,24,42,0.32) 55%, rgba(11,24,42,0) 100%)',
        }}
      />
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 h-40"
        style={{
          background:
            'linear-gradient(0deg, rgba(8,18,32,0.72) 0%, rgba(8,18,32,0.28) 55%, rgba(8,18,32,0) 100%)',
        }}
      />

      {/* Top Row: Title Lockup + Balance / Audio */}
      <div className="relative z-10 flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          {/* Bespoke inline SVG rally crest */}
          <svg
            viewBox="0 0 56 56"
            className="h-12 w-12 sm:h-14 sm:w-14 shrink-0 drop-shadow-md"
            aria-hidden="true"
          >
            <polygon
              points="28,3 52,17 52,39 28,53 4,39 4,17"
              fill={isOpenWorld ? '#0c2920' : isDesert ? '#2b1910' : '#0f2238'}
              stroke={isOpenWorld ? '#10b981' : '#f59e0b'}
              strokeWidth="2.5"
            />
            <polygon
              points="10,36 22,18 30,29 36,21 46,36"
              fill={isOpenWorld ? '#6ee7b7' : isDesert ? '#f2c179' : '#dcebf7'}
            />
            <polygon
              points="22,18 27,25 22,26 18,24"
              fill={isDesert ? '#fff3d6' : '#ffffff'}
            />
            <path
              d="M12 40 L44 40 L40 45 L16 45 Z"
              fill={isOpenWorld ? '#059669' : isDesert ? '#d97706' : '#ef4444'}
            />
          </svg>
          <div>
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold leading-none tracking-tight text-white hud-text-shadow">
              {isOpenWorld ? 'AÇIQ ŞƏHƏR' : isDesert ? 'QIZIL ÇÖL' : 'QAR ZİRVƏSİ'}
            </h1>
            <p className="mt-1 text-xs sm:text-sm font-medium text-sky-100/90 hud-text-shadow">
              {mapSpec.name} · {mapSpec.badge} · {VEHICLES.length} nəqliyyat · Modifikasiya
            </p>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <div className="font-mono-num text-lg sm:text-2xl font-extrabold text-amber-300 hud-text-shadow mr-1">
            ${save.money.toLocaleString()}
          </div>
          <button
            type="button"
            aria-label={muted ? 'Səsi aç' : 'Səsi bağla'}
            onClick={onToggleMute}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/25 bg-[#0f2238]/85 text-white transition hover:bg-[#183554]"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Bottom Row: Primary CTA cluster + dedicated Açıq Dünya entry */}
      <div className="relative z-10 flex flex-col items-center gap-3">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onPlay}
            className="flex items-center gap-2 rounded-lg bg-amber-500 px-6 py-3 text-base sm:text-lg font-extrabold text-[#0c1a2b] shadow-lg transition hover:bg-amber-400 active:scale-95 whitespace-nowrap"
          >
            <Play className="h-5 w-5 fill-current" aria-hidden="true" />
            <span>Oyna</span>
          </button>

          <button
            type="button"
            data-open-world="true"
            onClick={onOpenWorld}
            className="flex items-center gap-2 rounded-lg border border-emerald-300/60 bg-emerald-600 px-5 py-3 text-sm sm:text-base font-extrabold text-white shadow-lg transition hover:bg-emerald-500 active:scale-95 whitespace-nowrap"
          >
            <Globe className="h-4 w-4 text-emerald-100" aria-hidden="true" />
            <span>Açıq Şəhər (6×6)</span>
          </button>

          <button
            type="button"
            onClick={onOpenMaps}
            className="flex items-center gap-2 rounded-lg border border-amber-400/50 bg-[#0d1f35]/90 px-4 py-3 text-sm sm:text-base font-bold text-amber-200 shadow-lg transition hover:bg-[#183456] active:scale-95 whitespace-nowrap"
          >
            <Map className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span>Xəritə seç: {mapSpec.name}</span>
          </button>

          <button
            type="button"
            onClick={onOpenEvents}
            className="flex items-center gap-2 rounded-lg border border-white/30 bg-[#0d1f35]/90 px-4 py-3 text-sm sm:text-base font-bold text-white shadow-lg transition hover:bg-[#183456] active:scale-95 whitespace-nowrap"
          >
            <Flag className="h-4 w-4 text-red-400" aria-hidden="true" />
            <span>Yarışlar</span>
          </button>

          <button
            type="button"
            onClick={onOpenGarage}
            className="flex items-center gap-2 rounded-lg border border-white/30 bg-[#0d1f35]/90 px-4 py-3 text-sm sm:text-base font-bold text-white shadow-lg transition hover:bg-[#183456] active:scale-95 whitespace-nowrap"
          >
            <Car className="h-4 w-4 text-sky-300" aria-hidden="true" />
            <span>Qaraj ({save.ownedVehicles.length}/{VEHICLES.length})</span>
          </button>
        </div>

        <div className="text-[11px] sm:text-xs font-medium text-white/90 hud-text-shadow text-center">
          WASD / Oxlar Sür · Space Əl əyləci · Shift Nitro · E AWD · C İçəri/Kamera · L Hava · R Sıfırla
        </div>
      </div>
    </div>
  );
};
