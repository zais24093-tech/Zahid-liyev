import React from 'react';
import {
  Camera,
  Car,
  ChevronLeft,
  ChevronRight,
  Fuel,
  Moon,
  Pause,
  RotateCcw,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { HudSnapshot, InputState, SurfaceType } from '../game/types';
import { Minimap } from './Minimap';

interface PlayingHudProps {
  hud: HudSnapshot;
  onTouchChange: (partial: Partial<InputState>) => void;
  onPause: () => void;
  onCycleCamera: () => void;
  onCycleLighting: () => void;
  onToggleMute: () => void;
  onReset: () => void;
  onToggleAwd: () => void;
  onOpenGarage: () => void;
}

const SURFACE_LABELS: Record<SurfaceType, string> = {
  ice: 'Buz',
  snow: 'Qar',
  mud: 'Palçıq',
  rock: 'Qaya',
  stream: 'Çay',
  sand: 'Qum',
  asphalt: 'Asfalt',
};

function formatTime(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  const d = Math.floor((s * 10) % 10);
  return `${m}:${r.toString().padStart(2, '0')}.${d}`;
}

export const PlayingHud: React.FC<PlayingHudProps> = ({
  hud,
  onTouchChange,
  onPause,
  onCycleCamera,
  onCycleLighting,
  onToggleMute,
  onReset,
  onToggleAwd,
  onOpenGarage,
}) => {
  const remaining = hud.timeLimit > 0 ? Math.max(0, hud.timeLimit - hud.timer) : hud.timer;
  const bindTouch = (key: keyof InputState) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      onTouchChange({ [key]: true });
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      onTouchChange({ [key]: false });
    },
    onPointerCancel: () => onTouchChange({ [key]: false }),
    onPointerLeave: () => onTouchChange({ [key]: false }),
  });

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Perimeter Bar */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Balance, Timer, Position/Lap */}
        <div className="flex flex-col gap-0.5 rounded-lg border border-white/15 bg-[#0b1829]/65 px-3 py-1.5">
          <div className="flex items-baseline gap-3">
            <span className="font-mono-num text-xl sm:text-2xl font-extrabold text-amber-300">
              ${hud.money.toLocaleString()}
            </span>
            <span className="font-mono-num text-sm sm:text-base font-bold text-white">
              {formatTime(remaining)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 text-[11px] sm:text-xs font-semibold text-white/90 hud-text-shadow">
            {hud.totalRacers > 1 && (
              <>
                <span className="text-amber-300">
                  Yer {hud.placement}/{hud.totalRacers}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            {hud.mode !== 'free_roam' &&
            hud.mode !== 'oasis_roam' &&
            hud.mode !== 'open_world_roam' ? (
              <>
                <span>
                  Dövrə {hud.lap}/{hud.totalLaps}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Nöqtə {hud.checkpoint}/{hud.totalCheckpoints}
                </span>
              </>
            ) : (
              <span>Yığılan nöqtə: {hud.checkpoint}</span>
            )}
            <span aria-hidden="true">·</span>
            <span className="text-sky-200">{SURFACE_LABELS[hud.surface]}</span>
            {hud.driftBonus > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-300">Drift +${hud.driftBonus}</span>
              </>
            )}
          </div>
        </div>

        {/* Top-Right: Compact Square Utility Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          {[
            {
              icon:
                hud.lightingMood === 'day' ? (
                  <Sun className="h-4 w-4 text-amber-300" />
                ) : hud.lightingMood === 'golden' ? (
                  <Sunset className="h-4 w-4 text-orange-300" />
                ) : (
                  <Moon className="h-4 w-4 text-sky-300" />
                ),
              label: 'Hava / İşıq (L)',
              onClick: onCycleLighting,
            },
            { icon: <Car className="h-4 w-4" />, label: 'Qaraj', onClick: onOpenGarage },
            { icon: <Camera className="h-4 w-4" />, label: 'Kamera (C)', onClick: onCycleCamera },
            { icon: <RotateCcw className="h-4 w-4" />, label: 'Yola qaytar (R)', onClick: onReset },
            {
              icon: hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />,
              label: hud.muted ? 'Səsi aç (M)' : 'Səsi bağla (M)',
              onClick: onToggleMute,
            },
            { icon: <Pause className="h-4 w-4" />, label: 'Pauza (P)', onClick: onPause },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              tabIndex={-1}
              aria-label={btn.label}
              title={btn.label}
              onClick={(e) => {
                e.currentTarget.blur();
                btn.onClick();
              }}
              className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg border border-white/25 bg-[#0c1a2b]/80 text-white transition hover:bg-[#193354] active:scale-95"
            >
              {btn.icon}
            </button>
          ))}
        </div>
      </div>

      {/* Center Start Countdown / Checkpoint Flash (only visible transiently) */}
      {(hud.countdown > 0 || hud.checkpointBanner) && (
        <div className="pointer-events-none fixed left-1/2 top-[22%] -translate-x-1/2 text-center">
          {hud.countdown > 0 ? (
            <div className="font-display text-6xl sm:text-7xl font-extrabold text-amber-400 hud-text-shadow">
              {hud.countdown}
            </div>
          ) : (
            <div className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-amber-300 hud-text-shadow">
              {hud.checkpointBanner}
            </div>
          )}
        </div>
      )}

      {/* Bottom Corners: Left Telemetry + Steering, Right Minimap + Pedals */}
      <div className="flex items-end justify-between gap-2">
        {/* Bottom-Left: Touch Steering + SnowRunner-inspired Fuel / Speed / AWD */}
        <div className="flex flex-col gap-2">
          {/* Compact Fuel / RPM / AWD Telemetry */}
          <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-white/20 bg-[#0b1829]/82 px-2.5 py-1.5 text-white">
            <div className="flex flex-col pr-1.5 border-r border-white/15">
              <div className="flex items-baseline gap-1">
                <span
                  className="font-mono-num text-2xl sm:text-3xl font-extrabold leading-none"
                  data-testid="hud-speed"
                >
                  {hud.speedKmh}
                </span>
                <span className="text-[10px] font-semibold text-slate-300">km/h</span>
              </div>
              <div className="mt-1 h-1 w-14 overflow-hidden rounded-full bg-white/15" aria-label="RPM">
                <div
                  className={`h-full rounded-full transition-all duration-75 ${
                    hud.rpm > 0.85 ? 'bg-red-500' : 'bg-sky-400'
                  }`}
                  style={{ width: `${Math.round(hud.rpm * 100)}%` }}
                />
              </div>
            </div>
            <div className="flex flex-col gap-0.5 text-[10px] leading-none">
              <div className="flex items-center gap-1 text-slate-200">
                <Fuel className="h-3 w-3 text-amber-400" aria-hidden="true" />
                <span className="font-mono-num font-bold">{Math.min(100, Math.max(0, hud.fuel))}%</span>
              </div>
              <div className="h-1 w-14 overflow-hidden rounded-full bg-white/15">
                <div
                  className={`h-full rounded-full ${hud.fuel < 25 ? 'bg-red-500' : 'bg-amber-400'}`}
                  style={{ width: `${Math.min(100, Math.max(0, hud.fuel))}%` }}
                />
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[10px]">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleAwd();
                  }}
                  className={`font-bold ${hud.awd ? 'text-emerald-400' : 'text-slate-400'}`}
                  title="Tam ötürücü (E)"
                >
                  {hud.awd ? 'AWD ON' : '2WD'}
                </button>
                <span className="text-white/40">|</span>
                <span className="font-mono-num font-bold text-sky-300">
                  {hud.gear === -1 ? 'R' : `G${hud.gear}`}
                </span>
              </div>
            </div>
          </div>

          {/* Mobile Touch Steering Arrows */}
          <div className="pointer-events-auto flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Sola dön"
              className="touch-control-btn flex h-14 w-16 sm:h-14 sm:w-16 items-center justify-center rounded-xl border border-white/30 bg-[#0d1f35]/75 text-white active:bg-amber-500 active:text-[#0c1a2b]"
              {...bindTouch('left')}
            >
              <ChevronLeft className="h-8 w-8" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Sağa dön"
              className="touch-control-btn flex h-14 w-16 sm:h-14 sm:w-16 items-center justify-center rounded-xl border border-white/30 bg-[#0d1f35]/75 text-white active:bg-amber-500 active:text-[#0c1a2b]"
              {...bindTouch('right')}
            >
              <ChevronRight className="h-8 w-8" />
            </button>
          </div>
        </div>

        {/* Bottom-Right: Minimap + Nitro + Handbrake / Brake / Gas Pedals */}
        <div className="flex flex-col items-end gap-2">
          <div className="hidden sm:block">
            <Minimap
              mapId={hud.mapId}
              playerX={hud.playerX}
              playerZ={hud.playerZ}
              playerHeading={hud.playerHeading}
              targetX={hud.targetX}
              targetZ={hud.targetZ}
              rivals={hud.rivals}
            />
          </div>

          <div className="pointer-events-auto flex items-end gap-1.5 sm:gap-2">
            {/* Nitro Button */}
            <button
              type="button"
              tabIndex={-1}
              aria-label="Nitro"
              className="touch-control-btn flex h-12 w-12 sm:h-13 sm:w-13 flex-col items-center justify-center rounded-xl border border-sky-400/50 bg-[#0e2640]/80 text-sky-300 active:bg-sky-400 active:text-[#0b1829]"
              {...bindTouch('nitro')}
            >
              <Zap className="h-4 w-4" aria-hidden="true" />
              <span className="font-mono-num text-[9px] font-bold">{hud.nitro}%</span>
            </button>

            {/* Handbrake */}
            <button
              type="button"
              tabIndex={-1}
              aria-label="Əl əyləci"
              className={`touch-control-btn flex h-12 w-12 sm:h-13 sm:w-14 items-center justify-center rounded-xl border text-[10px] font-extrabold tracking-tight transition ${
                hud.handbrake
                  ? 'border-red-300 bg-red-600 text-white'
                  : 'border-white/30 bg-[#0d1f35]/75 text-red-300 active:bg-red-600 active:text-white'
              }`}
              {...bindTouch('handbrake')}
            >
              P
            </button>

            {/* Brake / Reverse */}
            <button
              type="button"
              tabIndex={-1}
              aria-label="Əyləc və Geri"
              className="touch-control-btn flex h-14 w-14 sm:h-15 sm:w-16 items-center justify-center rounded-xl border border-red-400/50 bg-[#2a141d]/80 text-xs font-extrabold text-red-200 active:bg-red-500 active:text-white"
              {...bindTouch('brake')}
            >
              ƏYLƏC
            </button>

            {/* Gas Pedal */}
            <button
              type="button"
              tabIndex={-1}
              aria-label="Qaz"
              className="touch-control-btn flex h-16 w-16 sm:h-18 sm:w-18 items-center justify-center rounded-xl border border-emerald-400/60 bg-[#0f2f28]/85 text-xs sm:text-sm font-extrabold text-emerald-200 active:bg-emerald-500 active:text-[#062018]"
              {...bindTouch('throttle')}
            >
              QAZ
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
