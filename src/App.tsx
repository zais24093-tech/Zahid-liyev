/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useEffect, useRef, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { WinterRallyEngine } from './game/engine';
import {
  loadSaveState,
  persistSaveState,
  purchaseUpgrade,
  purchaseVehicle,
  selectVehicle,
  setVehicleColor,
  setVehicleVisualMod,
} from './game/economy';
import {
  GameModeId,
  HudSnapshot,
  InputState,
  MAP_SPEC_MAP,
  MapId,
  SaveState,
  UpgradeKey,
  VehicleId,
  VehicleVisualMods,
} from './game/types';
import { TitleOverlay } from './components/TitleOverlay';
import { PlayingHud } from './components/PlayingHud';
import { GaragePanel } from './components/GaragePanel';
import { EventsModal } from './components/EventsModal';
import { MapSelectModal } from './components/MapSelectModal';
import { PauseModal, ResultModal } from './components/StatusModals';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WinterRallyEngine | null>(null);

  const [save, setSave] = useState<SaveState>(() => loadSaveState());
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [showMapSelect, setShowMapSelect] = useState(false);
  const [dismissedRotate, setDismissedRotate] = useState(false);

  const saveRef = useRef(save);
  saveRef.current = save;

  const updateSave = (next: SaveState) => {
    setSave(next);
    persistSaveState(next);
    engineRef.current?.setSaveState(next);
  };

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new WinterRallyEngine(el, saveRef.current, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onSaveUpdate: (next) => {
        setSave(next);
        persistSaveState(next);
      },
    });
    engineRef.current = engine;

    // Support ?autostart=1, ?map=desert|snow|open_world, ?cam=hood to jump directly into gameplay/views
    const params = new URLSearchParams(window.location.search);
    const mapParam = params.get('map');
    if (mapParam === 'desert' || mapParam === 'snow' || mapParam === 'open_world') {
      engine.switchMap(mapParam);
    }
    if (params.get('autostart') === '1') {
      const mId =
        mapParam === 'open_world'
          ? 'open_world_roam'
          : mapParam === 'desert'
            ? 'desert_race'
            : mapParam === 'snow'
              ? 'ice_race'
              : MAP_SPEC_MAP[saveRef.current.selectedMap].defaultMode;
      engine.startEvent(mId, false);
      if (params.get('cam') === 'hood') {
        engine.cycleCamera();
        engine.cycleCamera();
      }
    }

    // Attempt optional landscape orientation lock when entering fullscreen on mobile
    try {
      const screenObj = window.screen as unknown as {
        orientation?: { lock?: (o: string) => Promise<void> };
      };
      if (screenObj.orientation?.lock) {
        screenObj.orientation.lock('landscape').catch(() => {
          // ignored when not fullscreen
        });
      }
    } catch {
      // ignore
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const tryLandscapeLock = () => {
    try {
      const screenObj = window.screen as unknown as {
        orientation?: { lock?: (o: string) => Promise<void> };
      };
      if (screenObj.orientation?.lock) {
        screenObj.orientation.lock('landscape').catch(() => {});
      }
    } catch {
      // ignore
    }
  };

  const handleStartMode = (mode: GameModeId) => {
    tryLandscapeLock();
    setShowMapSelect(false);
    engineRef.current?.startEvent(mode);
  };

  const handleSelectMap = (mapId: MapId) => {
    const next = { ...save, selectedMap: mapId };
    updateSave(next);
    engineRef.current?.switchMap(mapId);
    engineRef.current?.playUiClick();
  };

  const handleBuyVehicle = (id: VehicleId) => {
    const res = purchaseVehicle(save, id);
    if (res.ok) {
      updateSave(res.state);
      engineRef.current?.playCashSound();
    }
  };

  const handleUpgradeVehicle = (id: VehicleId, key: UpgradeKey) => {
    const res = purchaseUpgrade(save, id, key);
    if (res.ok) {
      updateSave(res.state);
      engineRef.current?.playCashSound();
    }
  };

  const handleSelectVehicle = (id: VehicleId) => {
    const next = selectVehicle(save, id);
    updateSave(next);
    engineRef.current?.playUiClick();
  };

  const handleColorChange = (id: VehicleId, hex: string) => {
    const next = setVehicleColor(save, id, hex);
    updateSave(next);
  };

  const handleVisualModChange = (id: VehicleId, partial: Partial<VehicleVisualMods>) => {
    const next = setVehicleVisualMod(save, id, partial);
    updateSave(next);
    engineRef.current?.playUiClick();
  };

  const handleStartOpenWorld = () => {
    tryLandscapeLock();
    const next = { ...save, selectedMap: 'open_world' as MapId };
    updateSave(next);
    engineRef.current?.switchMap('open_world');
    engineRef.current?.startEvent('open_world_roam');
  };

  const handleTouchChange = (partial: Partial<InputState>) => {
    engineRef.current?.setTouchControl(partial);
  };

  const screen = hud?.screen ?? 'title';
  const activeMap: MapId = hud?.mapId ?? save.selectedMap ?? 'snow';

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#0d1929]">
      {/* Isolated WebGL canvas container (never re-created on React HUD updates) */}
      <div ref={mountRef} className="fixed inset-0 z-0 h-full w-full" />

      {/* Title Screen */}
      {screen === 'title' && !showMapSelect && (
        <TitleOverlay
          save={save}
          activeMap={activeMap}
          muted={hud?.muted ?? false}
          onPlay={() => handleStartMode(MAP_SPEC_MAP[activeMap].defaultMode)}
          onOpenWorld={handleStartOpenWorld}
          onOpenMaps={() => setShowMapSelect(true)}
          onOpenEvents={() => engineRef.current?.setScreen('events')}
          onOpenGarage={() => engineRef.current?.setScreen('garage')}
          onToggleMute={() => engineRef.current?.toggleMute()}
        />
      )}

      {/* Map Selector Modal */}
      {showMapSelect && (
        <MapSelectModal
          selectedMap={activeMap}
          onSelectMap={handleSelectMap}
          onClose={() => setShowMapSelect(false)}
        />
      )}

      {/* Race / Off-Road Events Picker */}
      {screen === 'events' && (
        <EventsModal
          save={save}
          activeMap={activeMap}
          onStartMode={handleStartMode}
          onClose={() => engineRef.current?.setScreen('title')}
        />
      )}

      {/* 3D Garage Showcase */}
      {screen === 'garage' && (
        <GaragePanel
          save={save}
          onPreview={(id, hex) => engineRef.current?.previewVehicle(id, hex)}
          onBuy={handleBuyVehicle}
          onSelect={handleSelectVehicle}
          onUpgrade={handleUpgradeVehicle}
          onColorChange={handleColorChange}
          onVisualModChange={handleVisualModChange}
          onBack={() => engineRef.current?.setScreen('title')}
          onDrive={() => handleStartMode(MAP_SPEC_MAP[activeMap].defaultMode)}
        />
      )}

      {/* Active Driving HUD & Mobile Touch Controls */}
      {screen === 'playing' && hud && (
        <PlayingHud
          hud={hud}
          onTouchChange={handleTouchChange}
          onPause={() => engineRef.current?.setScreen('paused')}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onCycleLighting={() => engineRef.current?.cycleLightingMood()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onReset={() => engineRef.current?.resetVehicleOnTrack()}
          onToggleAwd={() => engineRef.current?.toggleAwd()}
          onOpenGarage={() => engineRef.current?.setScreen('garage')}
        />
      )}

      {/* Pause Modal */}
      {screen === 'paused' && (
        <PauseModal
          onResume={() => engineRef.current?.setScreen('playing')}
          onRestart={() => handleStartMode(hud?.mode ?? 'ice_race')}
          onGarage={() => engineRef.current?.setScreen('garage')}
          onTitle={() => engineRef.current?.setScreen('title')}
        />
      )}

      {/* Race Finished / Result Modal */}
      {screen === 'gameover' && hud?.result && (
        <ResultModal
          result={hud.result}
          onReplay={() => handleStartMode(hud.result!.mode)}
          onGarage={() => engineRef.current?.setScreen('garage')}
          onTitle={() => engineRef.current?.setScreen('title')}
        />
      )}

      {/* Landscape Rotation Hint for Portrait Mobile Phones */}
      {!dismissedRotate && (
        <div className="fixed inset-x-3 bottom-3 z-40 hidden items-center justify-between gap-3 rounded-xl border border-amber-400/40 bg-[#0d1c2f]/95 px-4 py-3 text-white shadow-2xl max-md:portrait:flex">
          <div className="flex items-center gap-2.5 text-xs">
            <Smartphone className="h-5 w-5 shrink-0 rotate-90 text-amber-400" aria-hidden="true" />
            <span>Daha rahat oynamaq üçün telefonu yan (landscape) çevirin.</span>
          </div>
          <button
            type="button"
            onClick={() => setDismissedRotate(true)}
            className="shrink-0 rounded-md bg-white/15 px-2.5 py-1 text-xs font-bold hover:bg-white/25"
          >
            Bağla
          </button>
        </div>
      )}
    </main>
  );
}
