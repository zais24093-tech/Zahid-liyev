import React, { useState } from 'react';
import { Compass, Flag, Globe, Mountain, Sun, Trees, Trophy, X } from 'lucide-react';
import { EVENTS, GameModeId, MapId, MAPS, SaveState } from '../game/types';

interface EventsModalProps {
  save: SaveState;
  activeMap: MapId;
  onStartMode: (mode: GameModeId) => void;
  onClose: () => void;
}

const MODE_ICONS: Record<GameModeId, React.ReactNode> = {
  ice_race: <Flag className="h-5 w-5 text-red-400" aria-hidden="true" />,
  forest_trail: <Trees className="h-5 w-5 text-emerald-400" aria-hidden="true" />,
  mountain_offroad: <Mountain className="h-5 w-5 text-sky-300" aria-hidden="true" />,
  free_roam: <Compass className="h-5 w-5 text-amber-400" aria-hidden="true" />,
  desert_race: <Sun className="h-5 w-5 text-amber-400" aria-hidden="true" />,
  canyon_sprint: <Mountain className="h-5 w-5 text-orange-400" aria-hidden="true" />,
  oasis_roam: <Compass className="h-5 w-5 text-cyan-300" aria-hidden="true" />,
  open_world_roam: <Globe className="h-5 w-5 text-emerald-400" aria-hidden="true" />,
  city_street_race: <Flag className="h-5 w-5 text-amber-400" aria-hidden="true" />,
  city_offroad_park: <Trees className="h-5 w-5 text-orange-400" aria-hidden="true" />,
};

export const EventsModal: React.FC<EventsModalProps> = ({
  save,
  activeMap,
  onStartMode,
  onClose,
}) => {
  const [tab, setTab] = useState<MapId>(activeMap);
  const filteredEvents = EVENTS.filter((ev) => ev.mapId === tab);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#06101c]/70 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="events-title"
    >
      <div className="w-full max-w-3xl rounded-xl border border-white/20 bg-[#0d1c2f] p-4 sm:p-6 text-white shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-3">
          <div>
            <h2 id="events-title" className="font-display text-xl sm:text-2xl font-extrabold">
              Yarışlar və Off-Road Tapşırıqları
            </h2>
            <p className="text-xs text-slate-300">
              Tapşırıqları tamamlayıb pul qazanın və qarajda yeni maşınlar alın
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

        {/* Map filter tabs */}
        <div className="mt-3 flex gap-2">
          {MAPS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setTab(m.id)}
              className={`rounded-lg px-4 py-1.5 text-xs font-extrabold transition ${
                tab === m.id
                  ? m.id === 'desert'
                    ? 'bg-amber-500 text-[#1c1108]'
                    : 'bg-sky-400 text-[#071929]'
                  : 'border border-white/15 bg-[#12263e] text-slate-200 hover:bg-[#1a3454]'
              }`}
            >
              {m.name}
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {filteredEvents.map((ev) => {
            const best = save.bestTimes[ev.id];
            const done = save.completedEvents.includes(ev.id);
            const isRoam =
              ev.id === 'free_roam' || ev.id === 'oasis_roam' || ev.id === 'open_world_roam';
            return (
              <div
                key={ev.id}
                className="flex flex-col justify-between rounded-lg border border-white/15 bg-[#12263e] p-3.5 transition hover:border-amber-400/70"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {MODE_ICONS[ev.id]}
                      <h3 className="font-display text-base font-bold text-white">{ev.title}</h3>
                    </div>
                    {done && <Trophy className="h-4 w-4 text-amber-400 shrink-0" aria-label="Tamamlanıb" />}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{ev.subtitle}</p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                    <span>{ev.difficulty}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {isRoam
                        ? `Hər nöqtə +$${ev.rewardCheckpoint}`
                        : `1-ci yer $${ev.rewardFirst.toLocaleString()}`}
                    </span>
                    {ev.timeLimit > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">{ev.timeLimit} san</span>
                      </>
                    )}
                    {best !== undefined && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num text-emerald-300">
                          Rekord {best.toFixed(1)}s
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onStartMode(ev.id)}
                  className="mt-3 w-full rounded-lg bg-amber-500 px-3 py-2 text-xs font-extrabold text-[#0c1a2b] transition hover:bg-amber-400"
                >
                  Başla
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
