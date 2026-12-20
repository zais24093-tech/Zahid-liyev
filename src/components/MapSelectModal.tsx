import React from 'react';
import { Check, Compass, Globe, Mountain, Sun, X } from 'lucide-react';
import { MAPS, MapId } from '../game/types';

interface MapSelectModalProps {
  selectedMap: MapId;
  onSelectMap: (mapId: MapId) => void;
  onClose: () => void;
}

export const MapSelectModal: React.FC<MapSelectModalProps> = ({
  selectedMap,
  onSelectMap,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#06101c]/75 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="map-select-title"
    >
      <div className="w-full max-w-3xl rounded-xl border border-white/20 bg-[#0d1c2f] p-4 sm:p-6 text-white shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-3">
          <div>
            <h2 id="map-select-title" className="font-display text-xl sm:text-2xl font-extrabold">
              Xəritə Seç
            </h2>
            <p className="text-xs text-slate-300">
              İstədiyiniz ərazini seçin — 3D dünya dərhal dəyişəcək
            </p>
          </div>
          <button
            type="button"
            aria-label="Bağla"
            onClick={onClose}
            className="rounded-lg border border-white/15 p-2 text-white/75 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {MAPS.map((m) => {
            const active = selectedMap === m.id;
            const isDesert = m.id === 'desert';
            const isOpenWorld = m.id === 'open_world';
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onSelectMap(m.id);
                  onClose();
                }}
                className={`group flex flex-col overflow-hidden rounded-xl border text-left transition active:scale-[0.98] ${
                  active
                    ? isOpenWorld
                      ? 'border-emerald-400 bg-[#102820] ring-2 ring-emerald-400/40'
                      : isDesert
                        ? 'border-amber-400 bg-[#231914] ring-2 ring-amber-400/40'
                        : 'border-sky-400 bg-[#11243a] ring-2 ring-sky-400/40'
                    : 'border-white/15 bg-[#12263e] hover:border-white/40'
                }`}
              >
                {/* Illustrated map biome preview */}
                <div className="relative h-36 w-full overflow-hidden">
                  {isOpenWorld ? (
                    <svg viewBox="0 0 360 144" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
                      <defs>
                        <linearGradient id="cSky" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#1d56a0" />
                          <stop offset="65%" stopColor="#7db8eb" />
                          <stop offset="100%" stopColor="#f5e3c8" />
                        </linearGradient>
                      </defs>
                      <rect width="360" height="144" fill="url(#cSky)" />
                      <circle cx="295" cy="34" r="18" fill="#fff3c4" opacity="0.92" />
                      {/* Modern skyscraper skyline silhouettes */}
                      <rect x="16" y="48" width="38" height="68" fill="#1e3a5f" />
                      <rect x="60" y="24" width="44" height="92" fill="#25364a" />
                      <rect x="110" y="54" width="34" height="62" fill="#184e49" />
                      <rect x="150" y="18" width="48" height="98" fill="#1b2c44" />
                      <rect x="172" y="4" width="4" height="14" fill="#94a3b8" />
                      <rect x="206" y="42" width="40" height="74" fill="#3a4556" />
                      <rect x="252" y="58" width="42" height="58" fill="#274060" />
                      <rect x="302" y="72" width="46" height="44" fill="#b37c48" />
                      {/* Lit window dots */}
                      <g fill="#fde68a" opacity="0.82">
                        <rect x="68" y="34" width="5" height="6" />
                        <rect x="82" y="34" width="5" height="6" />
                        <rect x="68" y="50" width="5" height="6" />
                        <rect x="158" y="30" width="6" height="7" />
                        <rect x="174" y="46" width="6" height="7" />
                        <rect x="158" y="62" width="6" height="7" />
                        <rect x="214" y="54" width="5" height="6" />
                      </g>
                      {/* Asphalt boulevard + yellow center stripes */}
                      <rect x="0" y="108" width="360" height="36" fill="#2d323b" />
                      <rect x="0" y="124" width="360" height="3" fill="#facc15" />
                      <rect x="20" y="106" width="320" height="4" fill="#10b981" />
                    </svg>
                  ) : isDesert ? (
                    <svg viewBox="0 0 360 144" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
                      <defs>
                        <linearGradient id="dSky" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#2868b0" />
                          <stop offset="60%" stopColor="#e2a86f" />
                          <stop offset="100%" stopColor="#fbe0b5" />
                        </linearGradient>
                      </defs>
                      <rect width="360" height="144" fill="url(#dSky)" />
                      <circle cx="282" cy="40" r="20" fill="#fff2c2" opacity="0.9" />
                      {/* Red mesa silhouettes */}
                      <path d="M0 92 L40 62 L96 62 L112 86 L156 86 L176 54 L232 54 L250 88 L310 72 L360 88 L360 144 L0 144 Z" fill="#8f3f26" />
                      {/* Sweeping golden dunes */}
                      <path d="M0 108 Q80 76 175 106 T360 96 L360 144 L0 144 Z" fill="#d99a52" />
                      <path d="M0 124 Q115 96 225 122 T360 112 L360 144 L0 144 Z" fill="#eab873" />
                      {/* Oasis pool */}
                      <ellipse cx="145" cy="126" rx="46" ry="10" fill="#1e9fb5" />
                      <rect x="92" y="96" width="5" height="28" fill="#5c3d28" />
                      <path d="M94 98 Q80 86 72 98 M94 98 Q110 86 118 98 M94 98 Q94 82 104 82" stroke="#3b6e3c" strokeWidth="4" fill="none" strokeLinecap="round" />
                      {/* Sandstone arch */}
                      <path d="M250 114 Q276 68 302 114" stroke="#a44e32" strokeWidth="10" fill="none" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 360 144" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
                      <defs>
                        <linearGradient id="sSky" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#2e67ab" />
                          <stop offset="65%" stopColor="#9ec6ec" />
                          <stop offset="100%" stopColor="#eef2f6" />
                        </linearGradient>
                      </defs>
                      <rect width="360" height="144" fill="url(#sSky)" />
                      <circle cx="88" cy="40" r="18" fill="#fff8e0" opacity="0.88" />
                      {/* Alpine peaks */}
                      <path d="M0 98 L54 44 L108 92 L166 36 L224 88 L278 48 L360 98 L360 144 L0 144 Z" fill="#dceaf5" />
                      <path d="M54 44 L76 68 L54 64 L36 68 Z M166 36 L192 64 L166 58 L144 66 Z" fill="#ffffff" />
                      {/* Frosted pine line */}
                      <g fill="#1c4338">
                        <polygon points="24,104 34,74 44,104" />
                        <polygon points="48,108 60,72 72,108" />
                        <polygon points="292,106 306,70 320,106" />
                        <polygon points="318,108 330,78 342,108" />
                      </g>
                      {/* Snow shoreline + icy blue lake */}
                      <path d="M0 104 Q110 92 220 104 T360 102 L360 144 L0 144 Z" fill="#eaf3fa" />
                      <ellipse cx="182" cy="126" rx="112" ry="15" fill="#7ab8de" />
                      <line x1="120" y1="126" x2="210" y2="122" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="1.5" />
                      <rect x="242" y="102" width="18" height="8" rx="1" fill="#dc2626" />
                    </svg>
                  )}

                  <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5 rounded-md bg-[#0b1829]/80 px-2.5 py-1 text-[11px] font-bold text-white">
                    {isOpenWorld ? (
                      <Globe className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    ) : isDesert ? (
                      <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                    ) : (
                      <Mountain className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                    )}
                    <span>{m.badge}</span>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-lg font-extrabold text-white">{m.name}</h3>
                      {active && (
                        <span className="flex items-center gap-1 rounded-md bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Seçilib
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">{m.subtitle}</p>
                  </div>

                  <div
                    className={`mt-3 flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-extrabold transition ${
                      active
                        ? 'bg-white/15 text-white'
                        : isDesert
                          ? 'bg-amber-500 text-[#1c1108] group-hover:bg-amber-400'
                          : 'bg-sky-400 text-[#071929] group-hover:bg-sky-300'
                    }`}
                  >
                    <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{active ? 'Aktiv Xəritə' : 'Bu Xəritəni Seç'}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
