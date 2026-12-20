import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Disc,
  Gauge,
  Lock,
  Palette,
  Play,
  Shield,
  ShoppingBag,
  Snowflake,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';
import { createDefaultVisualMods, getUpgradeCost } from '../game/economy';
import {
  MAX_UPGRADE_LEVEL,
  RideHeightSetting,
  RIM_COLOR_OPTIONS,
  SaveState,
  SpoilerStyle,
  UnderglowColor,
  UpgradeKey,
  VEHICLE_MAP,
  VehicleId,
  VEHICLES,
  VehicleVisualMods,
  WindowTintSetting,
} from '../game/types';

interface GaragePanelProps {
  save: SaveState;
  onPreview: (id: VehicleId, colorHex: string) => void;
  onBuy: (id: VehicleId) => void;
  onSelect: (id: VehicleId) => void;
  onUpgrade: (id: VehicleId, key: UpgradeKey) => void;
  onColorChange: (id: VehicleId, hex: string) => void;
  onVisualModChange: (id: VehicleId, partial: Partial<VehicleVisualMods>) => void;
  onBack: () => void;
  onDrive: () => void;
}

type FilterTab = 'all' | 'suv' | 'moto' | 'rally';
type DockTab = 'perf' | 'mods';

export const GaragePanel: React.FC<GaragePanelProps> = ({
  save,
  onPreview,
  onBuy,
  onSelect,
  onUpgrade,
  onColorChange,
  onVisualModChange,
  onBack,
  onDrive,
}) => {
  const [activeId, setActiveId] = useState<VehicleId>(save.selectedVehicle);
  const [filter, setFilter] = useState<FilterTab>('all');
  const [dockTab, setDockTab] = useState<DockTab>('perf');

  const spec = VEHICLE_MAP[activeId];
  const isOwned = save.ownedVehicles.includes(activeId);
  const isSelected = save.selectedVehicle === activeId;
  const activeColor = save.selectedColors[activeId] || spec.defaultColor;
  const canAfford = save.money >= spec.price;
  const upg = save.upgrades[activeId] ?? { engine: 0, tires: 0, nitro: 0, suspension: 0, brakes: 0 };
  const mods = save.visualMods[activeId] ?? createDefaultVisualMods();

  const filteredVehicles = useMemo(() => {
    if (filter === 'all') return VEHICLES;
    if (filter === 'moto') return VEHICLES.filter((v) => v.vehicleGroup === 'moto');
    if (filter === 'rally') return VEHICLES.filter((v) => v.vehicleGroup === 'rally');
    return VEHICLES.filter((v) => !v.vehicleGroup || v.vehicleGroup === 'suv');
  }, [filter]);

  const chooseCard = (id: VehicleId) => {
    setActiveId(id);
    onPreview(id, save.selectedColors[id] || VEHICLE_MAP[id].defaultColor);
  };

  const handlePaint = (hex: string) => {
    onColorChange(activeId, hex);
    onPreview(activeId, hex);
  };

  const applyFilter = (next: FilterTab) => {
    setFilter(next);
    const list =
      next === 'all'
        ? VEHICLES
        : next === 'moto'
          ? VEHICLES.filter((v) => v.vehicleGroup === 'moto')
          : next === 'rally'
            ? VEHICLES.filter((v) => v.vehicleGroup === 'rally')
            : VEHICLES.filter((v) => !v.vehicleGroup || v.vehicleGroup === 'suv');
    if (list.length > 0 && !list.some((v) => v.id === activeId)) {
      chooseCard(list[0].id);
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Bar: Back + Money */}
      <div className="flex items-start justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="pointer-events-auto flex items-center gap-2 rounded-lg border border-white/25 bg-[#0c1a2b]/85 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#17304f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Geri</span>
        </button>

        <div className="text-right">
          <div className="text-[11px] font-semibold tracking-wider text-white/80 hud-text-shadow uppercase">
            Qaraj & Modifikasiya · Balans
          </div>
          <div className="font-mono-num text-2xl sm:text-3xl font-bold text-amber-300 hud-text-shadow">
            ${save.money.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Bottom Dock (keeps center 3D vehicle unobstructed) */}
      <div className="pointer-events-auto mx-auto w-full max-w-6xl rounded-xl border border-white/20 bg-[#0b1829]/92 p-3 sm:p-4 shadow-2xl">
        {/* Top Row inside Dock: Vehicle Title + Performans/Modifikasiya tabs + Buy/Drive CTA */}
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-white">
                {spec.name}
              </h2>
              <span className="text-xs font-medium text-sky-300">· {spec.category}</span>

              <div className="ml-auto flex items-center gap-1 rounded-lg border border-white/15 bg-[#081220] p-0.5 sm:ml-3">
                <button
                  type="button"
                  onClick={() => setDockTab('perf')}
                  className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                    dockTab === 'perf'
                      ? 'bg-amber-500 text-[#0c1a2b]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Wrench className="h-3 w-3" aria-hidden="true" />
                  <span>Performans</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDockTab('mods')}
                  className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                    dockTab === 'mods'
                      ? 'bg-emerald-500 text-[#071e17]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Palette className="h-3 w-3" aria-hidden="true" />
                  <span>Modifikasiya</span>
                </button>
              </div>
            </div>
            <p className="mt-0.5 text-xs text-slate-300 line-clamp-1">{spec.description}</p>

            {dockTab === 'perf' ? (
              <>
                <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
                  {[
                    { label: 'Sürət', val: Math.min(100, spec.uiStats.speed + upg.engine * 4) },
                    { label: 'Güc', val: Math.min(100, spec.uiStats.power + upg.engine * 4 + upg.nitro * 2) },
                    {
                      label: 'İdarəetmə',
                      val: Math.min(100, spec.uiStats.handling + upg.tires * 2 + (upg.suspension ?? 0) * 3),
                    },
                    {
                      label: 'Tutunma',
                      val: Math.min(100, spec.uiStats.iceGrip + upg.tires * 4 + (upg.brakes ?? 0) * 2),
                    },
                  ].map((s) => (
                    <div key={s.label}>
                      <div className="flex justify-between text-[11px] text-slate-300">
                        <span>{s.label}</span>
                        <span className="font-mono-num font-semibold text-white">{s.val}</span>
                      </div>
                      <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                        <div
                          className="h-full rounded-full bg-amber-400 transition-all duration-200"
                          style={{ width: `${s.val}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {isOwned && (
                  <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                    {(
                      [
                        { key: 'engine', label: 'Mühərrik', icon: <Gauge className="h-3.5 w-3.5 text-amber-300" /> },
                        { key: 'tires', label: 'Təkər', icon: <Snowflake className="h-3.5 w-3.5 text-sky-300" /> },
                        { key: 'nitro', label: 'Nitro', icon: <Zap className="h-3.5 w-3.5 text-emerald-300" /> },
                        { key: 'suspension', label: 'Asqı', icon: <Sparkles className="h-3.5 w-3.5 text-violet-300" /> },
                        { key: 'brakes', label: 'Əyləc', icon: <Shield className="h-3.5 w-3.5 text-rose-300" /> },
                      ] as const
                    ).map((item) => {
                      const lv = upg[item.key] ?? 0;
                      const cost = getUpgradeCost(item.key, lv);
                      const maxed = cost === null;
                      const affordable = cost !== null && save.money >= cost;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          disabled={maxed || !affordable}
                          onClick={() => onUpgrade(activeId, item.key)}
                          className={`flex items-center justify-between gap-1 rounded-md border px-2 py-1 text-[11px] transition ${
                            maxed
                              ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300 cursor-default'
                              : affordable
                                ? 'border-amber-400/50 bg-[#172e49] text-white hover:bg-[#1f3d61]'
                                : 'border-white/10 bg-white/5 text-white/45 cursor-not-allowed'
                          }`}
                        >
                          <span className="flex items-center gap-1 font-semibold truncate">
                            {item.icon}
                            <span>{item.label}</span>
                          </span>
                          <span className="font-mono-num text-[10px] shrink-0">
                            {maxed ? 'MAX' : `S${lv}·$${cost}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              /* Visual Modifikasiya Studio Controls */
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {/* Rim Color */}
                <div className="rounded-lg border border-white/10 bg-white/5 p-2">
                  <div className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-slate-300">
                    <Disc className="h-3 w-3 text-amber-300" aria-hidden="true" />
                    <span>Disk rəngi</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {RIM_COLOR_OPTIONS.map((opt) => (
                      <button
                        key={opt.hex}
                        type="button"
                        title={opt.name}
                        aria-label={`Disk: ${opt.name}`}
                        onClick={() => onVisualModChange(activeId, { rimColor: opt.hex })}
                        className={`h-5 w-5 rounded-full border-2 transition ${
                          mods.rimColor.toLowerCase() === opt.hex.toLowerCase()
                            ? 'scale-110 border-emerald-400'
                            : 'border-white/40 hover:border-white'
                        }`}
                        style={{ backgroundColor: opt.hex }}
                      />
                    ))}
                  </div>
                </div>

                {/* Spoiler / Aero Kit */}
                <div className="rounded-lg border border-white/10 bg-white/5 p-2">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-300">
                    Spoyler / Aero
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'stock', label: 'Std' },
                        { id: 'sport', label: 'Sport' },
                        { id: 'gt', label: 'GT' },
                      ] as { id: SpoilerStyle; label: string }[]
                    ).map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => onVisualModChange(activeId, { spoiler: o.id })}
                        className={`rounded px-1.5 py-1 text-[10px] font-bold transition ${
                          mods.spoiler === o.id
                            ? 'bg-emerald-500 text-[#071e17]'
                            : 'bg-white/10 text-slate-200 hover:bg-white/20'
                        }`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Underglow Neon LED */}
                <div className="rounded-lg border border-white/10 bg-white/5 p-2">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-300">
                    Alt İşıq (Neon)
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {(
                      [
                        { id: 'none', hex: '#1e293b', label: 'Yox' },
                        { id: 'blue', hex: '#38bdf8', label: 'Göy' },
                        { id: 'gold', hex: '#facc15', label: 'Qızıl' },
                        { id: 'red', hex: '#ef4444', label: 'Qırm' },
                        { id: 'green', hex: '#22c55e', label: 'Yaşıl' },
                      ] as { id: UnderglowColor; hex: string; label: string }[]
                    ).map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        title={o.label}
                        aria-label={`Neon: ${o.label}`}
                        onClick={() => onVisualModChange(activeId, { underglow: o.id })}
                        className={`h-6 rounded border-2 text-[9px] font-bold transition ${
                          mods.underglow === o.id ? 'border-white scale-105' : 'border-white/20'
                        }`}
                        style={{ backgroundColor: o.hex }}
                      />
                    ))}
                  </div>
                </div>

                {/* Ride Height & Window Tint */}
                <div className="rounded-lg border border-white/10 bg-white/5 p-2 flex flex-col gap-1.5">
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'low', label: 'Alçaq' },
                        { id: 'normal', label: 'Orta' },
                        { id: 'high', label: 'Hündür' },
                      ] as { id: RideHeightSetting; label: string }[]
                    ).map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => onVisualModChange(activeId, { rideHeight: o.id })}
                        className={`rounded px-1 py-0.5 text-[10px] font-bold transition ${
                          mods.rideHeight === o.id
                            ? 'bg-amber-500 text-[#0c1a2b]'
                            : 'bg-white/10 text-slate-200 hover:bg-white/20'
                        }`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'light', label: 'Açıq şüşə' },
                        { id: 'dark', label: 'Tünd' },
                        { id: 'mirror', label: 'Ayna' },
                      ] as { id: WindowTintSetting; label: string }[]
                    ).map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => onVisualModChange(activeId, { windowTint: o.id })}
                        className={`rounded px-1 py-0.5 text-[9px] font-bold transition ${
                          mods.windowTint === o.id
                            ? 'bg-sky-400 text-[#071929]'
                            : 'bg-white/10 text-slate-200 hover:bg-white/20'
                        }`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Paint Swatches + Buy / Select / Drive CTA */}
          <div className="flex flex-wrap items-center gap-3 lg:flex-col lg:items-end shrink-0">
            <div className="flex items-center gap-1.5" role="group" aria-label="Rəng seçimi">
              {spec.paintOptions.map((p) => (
                <button
                  key={p.hex}
                  type="button"
                  title={p.name}
                  aria-label={`Rəng: ${p.name}`}
                  onClick={() => handlePaint(p.hex)}
                  className={`h-6 w-6 rounded-full border-2 transition ${
                    activeColor.toLowerCase() === p.hex.toLowerCase()
                      ? 'scale-110 border-amber-400'
                      : 'border-white/40 hover:border-white'
                  }`}
                  style={{ backgroundColor: p.hex }}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              {isOwned ? (
                <>
                  {!isSelected && (
                    <button
                      type="button"
                      onClick={() => onSelect(activeId)}
                      className="flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/20 whitespace-nowrap"
                    >
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      <span>Seç</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (!isSelected) onSelect(activeId);
                      onDrive();
                    }}
                    className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-5 py-2 text-xs sm:text-sm font-extrabold text-[#0c1a2b] transition hover:bg-amber-400 whitespace-nowrap"
                  >
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    <span>Sür</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={() => onBuy(activeId)}
                  className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs sm:text-sm font-extrabold transition whitespace-nowrap ${
                    canAfford
                      ? 'bg-emerald-500 text-[#071e17] hover:bg-emerald-400'
                      : 'cursor-not-allowed border border-white/15 bg-white/10 text-white/50'
                  }`}
                >
                  {canAfford ? (
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Lock className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span className="font-mono-num">
                    Al · ${spec.price.toLocaleString()}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2">
          {(
            [
              { id: 'all', label: `Hamısı (${VEHICLES.length})` },
              { id: 'suv', label: '4x4 Off-Road (7)' },
              { id: 'moto', label: 'Moto (5)' },
              { id: 'rally', label: 'Sürət Rallisi (5)' },
            ] as { id: FilterTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => applyFilter(t.id)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                filter === t.id
                  ? 'bg-sky-400 text-[#071929]'
                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Scrollable Vehicle Switcher Cards */}
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {filteredVehicles.map((v) => {
            const owned = save.ownedVehicles.includes(v.id);
            const active = v.id === activeId;
            const current = save.selectedVehicle === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => chooseCard(v.id)}
                className={`flex min-w-[126px] shrink-0 flex-col items-start rounded-lg border px-2.5 py-1.5 text-left transition ${
                  active
                    ? 'border-amber-400 bg-[#1a3454]'
                    : 'border-white/15 bg-white/5 hover:bg-white/10'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="truncate text-[11px] font-bold text-white">{v.name}</span>
                  {current && <Check className="h-3 w-3 shrink-0 text-emerald-400" />}
                  {!owned && <Lock className="h-3 w-3 shrink-0 text-amber-300/80" />}
                </div>
                <div className="mt-0.5 font-mono-num text-[10px] text-slate-300">
                  {owned ? (current ? 'Aktiv' : 'Alınıb') : `$${v.price.toLocaleString()}`}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
