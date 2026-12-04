import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BatteryCharging,
  Flame,
  Gauge,
  LayoutGrid,
  Lightbulb,
  Moon,
  OctagonAlert,
  Play,
  SlidersHorizontal,
  Square,
  Sun,
  Zap,
} from 'lucide-react';
import { BarGauge, DialGauge } from './Gauges';
import { ACCENT_PRESETS } from '../lib/kvdProtocol';
import type {
  ConnectionMode,
  DashboardPreferences,
  GaugeStyle,
  KvdParameters,
  KvdTelemetryFrame,
  RidingGear,
  UnitSystem,
  WidgetId,
} from '../types/kvd';

interface DashboardViewProps {
  telemetry: KvdTelemetryFrame;
  params: KvdParameters;
  prefs: DashboardPreferences;
  connectionMode: ConnectionMode;
  deviceLabel: string;
  isRecording: boolean;
  recordedDurationSec: number;
  throttleInput: number;
  brakeInput: boolean;
  brakeLightOverride: boolean;
  loadGradePct: number;
  onUpdatePrefs: (patch: Partial<DashboardPreferences>) => void;
  onToggleHeadlight: () => void;
  onToggleBrakeLightOverride: () => void;
  onChangeGear: (gear: RidingGear) => void;
  onThrottleChange: (val: number) => void;
  onBrakeChange: (active: boolean) => void;
  onGradeChange: (grade: number) => void;
  onToggleRecording: () => void;
}

const WIDGET_LABELS: Record<WidgetId, string> = {
  speed: 'Speed & RPM',
  voltage: 'Pack Voltage',
  power: 'Current & Wattage',
  temps: 'Thermal Matrix',
  efficiency: 'Motor Efficiency',
  energy: 'Energy Consumption',
  throttle: 'Throttle & Regen',
  controls: 'Pro Aux & Gear',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  telemetry,
  params,
  prefs,
  connectionMode,
  deviceLabel,
  isRecording,
  recordedDurationSec,
  throttleInput,
  brakeInput,
  brakeLightOverride,
  loadGradePct,
  onUpdatePrefs,
  onToggleHeadlight,
  onToggleBrakeLightOverride,
  onChangeGear,
  onThrottleChange,
  onBrakeChange,
  onGradeChange,
  onToggleRecording,
}) => {
  const [showCustomizer, setShowCustomizer] = useState(false);

  const isImperial = prefs.unitSystem === 'imperial';
  const speedVal = isImperial ? telemetry.speedKmh * 0.621371 : telemetry.speedKmh;
  const speedMax = isImperial ? Math.round(params.speedLimitKmh * 0.621371 * 1.15) : Math.round(params.speedLimitKmh * 1.15);
  const speedUnit = isImperial ? 'MPH' : 'KM/H';
  const distVal = isImperial ? telemetry.tripDistanceKm * 0.621371 : telemetry.tripDistanceKm;
  const distUnit = isImperial ? 'mi' : 'km';
  const motorTempVal = isImperial ? (telemetry.motorTempC * 9) / 5 + 32 : telemetry.motorTempC;
  const ctrlTempVal = isImperial ? (telemetry.controllerTempC * 9) / 5 + 32 : telemetry.controllerTempC;
  const tempUnit = isImperial ? '°F' : '°C';
  const tempMax = isImperial ? 300 : 150;
  const whPerDist = distVal > 0.005 ? telemetry.totalEnergyWh / distVal : 0;

  const isVisible = (id: WidgetId) => prefs.visibleWidgets.includes(id);

  const toggleWidget = (id: WidgetId) => {
    const exists = prefs.visibleWidgets.includes(id);
    if (exists && prefs.visibleWidgets.length <= 1) return;
    const next = exists
      ? prefs.visibleWidgets.filter((w) => w !== id)
      : [...prefs.visibleWidgets, id];
    onUpdatePrefs({ visibleWidgets: next });
  };

  const moveWidget = (id: WidgetId, dir: -1 | 1) => {
    const idx = prefs.visibleWidgets.indexOf(id);
    if (idx === -1) return;
    const target = idx + dir;
    if (target < 0 || target >= prefs.visibleWidgets.length) return;
    const next = [...prefs.visibleWidgets];
    [next[idx], next[target]] = [next[target], next[idx]];
    onUpdatePrefs({ visibleWidgets: next });
  };

  // RacePak Shift/Power LED Bar segments (20 LEDs)
  const rpmRatio = Math.min(1, telemetry.rpm / Math.max(500, params.maxRpm));
  const activeLeds = Math.round(rpmRatio * 20);

  return (
    <div className="space-y-5">
      {/* Workspace Toolbar: Gauge Style, Theme, Glow Color, Units, Recording */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#0E131D]">
        <div className="flex flex-wrap items-center gap-3">
          {/* Gauge Style Switcher */}
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
            {(
              [
                { id: 'dial', label: 'Dial Gauges' },
                { id: 'bar', label: 'Bar Gauges' },
                { id: 'racepak', label: 'RacePak Dash' },
              ] as Array<{ id: GaugeStyle; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdatePrefs({ gaugeStyle: opt.id })}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  prefs.gaugeStyle === opt.id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <span className="hidden text-xs text-slate-400 sm:inline dark:text-slate-500">
            {connectionMode === 'simulator' ? 'Bench Telemetry' : deviceLabel} · {telemetry.sensorState}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Unit System */}
          <button
            type="button"
            onClick={() =>
              onUpdatePrefs({ unitSystem: (isImperial ? 'metric' : 'imperial') as UnitSystem })
            }
            className="whitespace-nowrap shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/60"
          >
            {isImperial ? 'Imperial (MPH)' : 'Metric (KM/H)'}
          </button>

          {/* Dark / Light Mode Toggle */}
          <button
            type="button"
            onClick={() => onUpdatePrefs({ darkMode: !prefs.darkMode })}
            aria-label={prefs.darkMode ? 'Switch to Light Mode' : 'Switch to Night Dark Mode'}
            className="flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800/60"
          >
            {prefs.darkMode ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            <span>{prefs.darkMode ? 'Night Mode' : 'Day Mode'}</span>
          </button>

          {/* Customize Layout & Glow */}
          <button
            type="button"
            onClick={() => setShowCustomizer((s) => !s)}
            className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              showCustomizer
                ? 'border-transparent text-slate-950 kvd-accent-bg'
                : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800/60'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>Customize</span>
          </button>

          {/* Cloud Session Recorder */}
          <button
            type="button"
            onClick={onToggleRecording}
            className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              isRecording
                ? 'bg-rose-600 text-white hover:bg-rose-700'
                : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white'
            }`}
          >
            {isRecording ? (
              <>
                <Square className="h-3 w-3 fill-current" />
                <span className="font-mono tabular-nums">Stop & Save ({recordedDurationSec}s)</span>
              </>
            ) : (
              <>
                <Play className="h-3 w-3 fill-current" />
                <span>Log Run</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Dashboard Customizer Panel */}
      {showCustomizer && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0E131D]">
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Instrument Glow Color
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Match dashboard needles, RacePak bars, and highlights to your vehicle build.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2.5">
                {ACCENT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onUpdatePrefs({ accentColor: preset.hex })}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      prefs.accentColor.toLowerCase() === preset.hex.toLowerCase()
                        ? 'border-slate-900 bg-slate-100 text-slate-900 dark:border-white dark:bg-slate-800 dark:text-white'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-sm"
                      style={{ backgroundColor: preset.hex, boxShadow: `0 0 8px ${preset.hex}` }}
                    />
                    <span className="whitespace-nowrap">{preset.name}</span>
                  </button>
                ))}
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-800 dark:text-slate-300">
                  <span>Custom</span>
                  <input
                    type="color"
                    value={prefs.accentColor}
                    onChange={(e) => onUpdatePrefs({ accentColor: e.target.value })}
                    className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                </label>
              </div>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Visible Telemetry Modules & Order
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Toggle gauges or reorder their layout priority on screen.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(Object.keys(WIDGET_LABELS) as WidgetId[]).map((wId) => {
                  const active = isVisible(wId);
                  return (
                    <div
                      key={wId}
                      className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs ${
                        active
                          ? 'border-slate-300 bg-slate-50 text-slate-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-white'
                          : 'border-slate-200 text-slate-400 dark:border-slate-800/60 dark:text-slate-500'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleWidget(wId)}
                        className="truncate text-left font-medium"
                      >
                        {WIDGET_LABELS[wId]}
                      </button>
                      {active && (
                        <div className="ml-1 flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => moveWidget(wId, -1)}
                            aria-label={`Move ${WIDGET_LABELS[wId]} earlier`}
                            className="rounded p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveWidget(wId, 1)}
                            aria-label={`Move ${WIDGET_LABELS[wId]} later`}
                            className="rounded p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fault / Status Banner when non-nominal */}
      {telemetry.faultCode !== 0 && (
        <div className="flex items-center justify-between rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-800 dark:text-amber-300">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              KVD Alert (0x{telemetry.faultCode.toString(16).padStart(2, '0').toUpperCase()}): {telemetry.faultMessage}
            </span>
          </div>
          <span className="font-mono text-xs tabular-nums">
            {telemetry.batteryVoltage.toFixed(1)}V · {telemetry.motorTempC.toFixed(0)}°C
          </span>
        </div>
      )}

      {/* Prominent Energy, Wattage & Current Strip (Always immediately readable) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0E131D]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Wattage Draw</span>
            <Zap className="h-3.5 w-3.5 kvd-accent-text" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums sm:text-3xl">
              {Math.abs(telemetry.wattageW) >= 1000
                ? (telemetry.wattageW / 1000).toFixed(2)
                : telemetry.wattageW}
            </span>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {Math.abs(telemetry.wattageW) >= 1000 ? 'kW' : 'W'}
            </span>
          </div>
          <div className="mt-1 font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
            {telemetry.regenActive ? 'Regenerating into pack' : 'Trapezoidal DC Load'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0E131D]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Current Draw</span>
            <Activity className="h-3.5 w-3.5 kvd-accent-text" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums sm:text-3xl">
              {telemetry.batteryCurrentA.toFixed(1)}
            </span>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">A Batt</span>
          </div>
          <div className="mt-1 font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
            Phase: {telemetry.phaseCurrentA.toFixed(0)} A
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0E131D]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Total Energy Used</span>
            <BatteryCharging className="h-3.5 w-3.5 kvd-accent-text" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums sm:text-3xl">
              {telemetry.totalEnergyWh >= 1000
                ? (telemetry.totalEnergyWh / 1000).toFixed(2)
                : telemetry.totalEnergyWh.toFixed(1)}
            </span>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {telemetry.totalEnergyWh >= 1000 ? 'kWh' : 'Wh'}
            </span>
          </div>
          <div className="mt-1 font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
            {whPerDist > 0 ? `${whPerDist.toFixed(1)} Wh/${distUnit}` : `Trip ${distVal.toFixed(2)} ${distUnit}`}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0E131D]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Motor Efficiency</span>
            <Gauge className="h-3.5 w-3.5 kvd-accent-text" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums sm:text-3xl">
              {telemetry.efficiencyPct.toFixed(1)}
            </span>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">%</span>
          </div>
          <div className="mt-1 font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
            {params.sensorMode === 'sensorless' ? 'Hall-Free Drive' : 'Hall Commutated'}
          </div>
        </div>
      </div>

      {/* RACEPAK STYLE TABLET DASHBOARD */}
      {prefs.gaugeStyle === 'racepak' ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 kvd-glow-box dark:border-slate-800 dark:bg-[#0A0E17]">
          {/* Sweeping Horizontal Shift/RPM LED Array */}
          <div className="mb-5">
            <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              <span>0 RPM</span>
              <span>TRAPEZOIDAL TACHOMETER · {telemetry.rpm} RPM</span>
              <span>{params.maxRpm} RPM</span>
            </div>
            <div className="grid grid-cols-20 gap-1.5 rounded-lg border border-slate-200 bg-slate-100 p-2 dark:border-slate-800 dark:bg-[#06080D]">
              {Array.from({ length: 20 }).map((_, idx) => {
                const lit = idx < activeLeds;
                const color =
                  idx >= 16
                    ? '#ef4444'
                    : idx >= 12
                      ? '#f59e0b'
                      : prefs.accentColor;
                return (
                  <div
                    key={idx}
                    className="h-5 rounded-sm transition-opacity duration-75 sm:h-7"
                    style={{
                      backgroundColor: lit ? color : undefined,
                      boxShadow: lit ? `0 0 12px ${color}99` : undefined,
                    }}
                  >
                    {!lit && <div className="h-full w-full rounded-sm bg-slate-200 dark:bg-slate-800/80" />}
                  </div>
                );
              })}
            </div>
          </div>

          {/* RacePak Main Grid */}
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Left Data Stack */}
            <div className="grid grid-cols-2 gap-3 lg:col-span-4 lg:grid-cols-1">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#101623]">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">PACK VOLTAGE</div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                    {telemetry.batteryVoltage.toFixed(1)}
                  </span>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    V / {params.nominalVoltage}V NOM
                  </span>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#101623]">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">BATTERY / PHASE AMPS</div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                    {telemetry.batteryCurrentA.toFixed(0)}
                  </span>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    A · {telemetry.phaseCurrentA.toFixed(0)}A PH
                  </span>
                </div>
              </div>
              <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:col-span-1 dark:border-slate-800 dark:bg-[#101623]">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">THROTTLE / REGEN</div>
                <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full transition-all duration-100"
                    style={{
                      width: `${telemetry.regenActive ? 100 : telemetry.mappedPowerPct}%`,
                      backgroundColor: telemetry.regenActive ? '#10b981' : prefs.accentColor,
                    }}
                  />
                </div>
                <div className="mt-1.5 flex justify-between font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>IN: {telemetry.throttlePct}%</span>
                  <span>{telemetry.regenActive ? 'REGEN BRAKING' : `OUT: ${telemetry.mappedPowerPct}%`}</span>
                </div>
              </div>
            </div>

            {/* Center RacePak Hero Speed & Gear Block */}
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-6 text-center lg:col-span-4 dark:border-slate-800 dark:bg-[#101623]">
              <div className="font-mono text-xs font-semibold tracking-widest kvd-accent-text">
                MODE · {telemetry.ridingGear.toUpperCase()}
              </div>
              <div className="my-2 font-mono text-7xl font-extrabold leading-none tracking-tighter text-slate-900 dark:text-white kvd-glow-text tabular-nums sm:text-8xl">
                {Math.round(speedVal)}
              </div>
              <div className="font-display text-sm font-semibold tracking-widest text-slate-500 dark:text-slate-400">
                {speedUnit}
              </div>
              <div className="mt-5 grid w-full grid-cols-3 gap-2 border-t border-slate-200 pt-4 font-mono text-xs dark:border-slate-800 tabular-nums">
                <div>
                  <div className="text-slate-400">TRIP</div>
                  <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                    {distVal.toFixed(2)} {distUnit}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">EFF</div>
                  <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                    {telemetry.efficiencyPct.toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">ENERGY</div>
                  <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                    {telemetry.totalEnergyWh.toFixed(0)} Wh
                  </div>
                </div>
              </div>
            </div>

            {/* Right Thermal & Lighting Stack */}
            <div className="grid grid-cols-2 gap-3 lg:col-span-4 lg:grid-cols-1">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#101623]">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">MOTOR TEMP</div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span
                    className={`font-mono text-3xl font-bold tabular-nums ${
                      telemetry.motorTempC >= params.motorOverTempCutbackC
                        ? 'text-rose-500'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {motorTempVal.toFixed(1)}
                  </span>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {tempUnit} · MAX {params.motorOverTempCutoffC}°C
                  </span>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#101623]">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">KVD CONTROLLER TEMP</div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                    {ctrlTempVal.toFixed(1)}
                  </span>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {tempUnit} · CUT {params.ctrlOverTempCutbackC}°C
                  </span>
                </div>
              </div>
              <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:col-span-1 dark:border-slate-800 dark:bg-[#101623]">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">VEHICLE AUX STATUS</div>
                <div className="mt-2 flex items-center justify-between font-mono text-xs">
                  <span className={telemetry.headlightOn ? 'font-semibold kvd-accent-text' : 'text-slate-400'}>
                    HEADLIGHT: {telemetry.headlightOn ? 'ON' : 'OFF'}
                  </span>
                  <span className={telemetry.brakeLightOn ? 'font-semibold text-rose-500' : 'text-slate-400'}>
                    BRAKE LAMP: {telemetry.brakeLightOn ? 'LIT' : 'IDLE'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* CUSTOMIZABLE DIAL OR BAR GAUGE GRID */
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {prefs.visibleWidgets.map((widgetId) => {
            if (widgetId === 'speed') {
              return prefs.gaugeStyle === 'dial' ? (
                <DialGauge
                  key={widgetId}
                  label={`Speed (${telemetry.ridingGear})`}
                  value={speedVal}
                  max={speedMax}
                  unit={speedUnit}
                  sublabel={`${telemetry.rpm} RPM`}
                  secondaryValue={`Trip ${distVal.toFixed(2)} ${distUnit}`}
                  accentColor={prefs.accentColor}
                  decimals={1}
                />
              ) : (
                <BarGauge
                  key={widgetId}
                  label={`Speed (${telemetry.ridingGear})`}
                  value={speedVal}
                  max={speedMax}
                  unit={speedUnit}
                  secondaryLabel={`${telemetry.rpm} RPM · Trip ${distVal.toFixed(2)} ${distUnit}`}
                  accentColor={prefs.accentColor}
                  decimals={1}
                />
              );
            }

            if (widgetId === 'voltage') {
              return prefs.gaugeStyle === 'dial' ? (
                <DialGauge
                  key={widgetId}
                  label="Battery Voltage"
                  value={telemetry.batteryVoltage}
                  min={Math.max(32, params.underVoltageCutoff - 4)}
                  max={params.overVoltageCutoff}
                  unit="Volts DC"
                  sublabel={`${params.nominalVoltage}V Nom`}
                  secondaryValue={`Cutoff ${params.underVoltageCutoff}V – ${params.overVoltageCutoff}V`}
                  accentColor={prefs.accentColor}
                  decimals={1}
                />
              ) : (
                <BarGauge
                  key={widgetId}
                  label="Battery Voltage"
                  value={telemetry.batteryVoltage}
                  min={Math.max(32, params.underVoltageCutoff - 4)}
                  max={params.overVoltageCutoff}
                  unit="V"
                  secondaryLabel={`Nominal ${params.nominalVoltage}V · UVP ${params.underVoltageCutoff}V`}
                  accentColor={prefs.accentColor}
                  decimals={1}
                />
              );
            }

            if (widgetId === 'power') {
              return prefs.gaugeStyle === 'dial' ? (
                <DialGauge
                  key={widgetId}
                  label="Battery Current"
                  value={Math.abs(telemetry.batteryCurrentA)}
                  max={240}
                  unit={telemetry.regenActive ? 'Amps Regen' : 'Amps DC'}
                  sublabel={`${(telemetry.wattageW / 1000).toFixed(2)} kW`}
                  secondaryValue={`Phase Current: ${telemetry.phaseCurrentA.toFixed(0)} A`}
                  accentColor={telemetry.regenActive ? '#10b981' : prefs.accentColor}
                  warnThreshold={175}
                  critThreshold={215}
                  decimals={1}
                />
              ) : (
                <BarGauge
                  key={widgetId}
                  label="Battery Current"
                  value={Math.abs(telemetry.batteryCurrentA)}
                  max={240}
                  unit="A"
                  secondaryLabel={`Power ${(telemetry.wattageW / 1000).toFixed(2)} kW · Phase ${telemetry.phaseCurrentA.toFixed(0)} A`}
                  accentColor={telemetry.regenActive ? '#10b981' : prefs.accentColor}
                  warnThreshold={175}
                  critThreshold={215}
                  decimals={1}
                />
              );
            }

            if (widgetId === 'temps') {
              return prefs.gaugeStyle === 'dial' ? (
                <DialGauge
                  key={widgetId}
                  label="Motor Temperature"
                  value={motorTempVal}
                  min={0}
                  max={tempMax}
                  unit={tempUnit}
                  sublabel={`Ctrl ${ctrlTempVal.toFixed(0)}${tempUnit}`}
                  secondaryValue={`Cutback ${params.motorOverTempCutbackC}°C / Max ${params.motorOverTempCutoffC}°C`}
                  accentColor={prefs.accentColor}
                  warnThreshold={isImperial ? (params.motorOverTempCutbackC * 9) / 5 + 32 : params.motorOverTempCutbackC}
                  critThreshold={isImperial ? (params.motorOverTempCutoffC * 9) / 5 + 32 : params.motorOverTempCutoffC}
                  decimals={1}
                />
              ) : (
                <BarGauge
                  key={widgetId}
                  label="Motor Temperature"
                  value={motorTempVal}
                  min={0}
                  max={tempMax}
                  unit={tempUnit}
                  secondaryLabel={`KVD Controller: ${ctrlTempVal.toFixed(1)} ${tempUnit}`}
                  accentColor={prefs.accentColor}
                  warnThreshold={isImperial ? (params.motorOverTempCutbackC * 9) / 5 + 32 : params.motorOverTempCutbackC}
                  critThreshold={isImperial ? (params.motorOverTempCutoffC * 9) / 5 + 32 : params.motorOverTempCutoffC}
                  decimals={1}
                />
              );
            }

            if (widgetId === 'efficiency') {
              return prefs.gaugeStyle === 'dial' ? (
                <DialGauge
                  key={widgetId}
                  label="Motor Efficiency"
                  value={telemetry.efficiencyPct}
                  max={100}
                  unit="Percent"
                  sublabel={params.sensorMode === 'sensorless' ? 'Sensorless' : 'Hall'}
                  secondaryValue={`PWM ${params.pwmFrequencyKhz} kHz · FW ${params.fieldWeakeningPct}%`}
                  accentColor={prefs.accentColor}
                  decimals={1}
                />
              ) : (
                <BarGauge
                  key={widgetId}
                  label="Motor Efficiency"
                  value={telemetry.efficiencyPct}
                  max={100}
                  unit="%"
                  secondaryLabel={`${telemetry.sensorState} · PWM ${params.pwmFrequencyKhz} kHz`}
                  accentColor={prefs.accentColor}
                  decimals={1}
                />
              );
            }

            if (widgetId === 'energy') {
              return (
                <div
                  key={widgetId}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0E131D]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Energy Telemetry
                    </span>
                    <Flame className="h-4 w-4 kvd-accent-text" />
                  </div>
                  <div className="my-3 space-y-2.5">
                    <div className="flex items-baseline justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                      <span className="text-xs text-slate-500 dark:text-slate-400">Total Consumed</span>
                      <span className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                        {telemetry.totalEnergyWh.toFixed(1)} Wh
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                      <span className="text-xs text-slate-500 dark:text-slate-400">Economy</span>
                      <span className="font-mono text-base font-semibold text-slate-900 dark:text-white tabular-nums">
                        {whPerDist > 0 ? `${whPerDist.toFixed(1)} Wh/${distUnit}` : '--'}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs text-slate-500 dark:text-slate-400">Peak Power Cap</span>
                      <span className="font-mono text-sm font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                        {params.maxBatteryCurrentPct}% Batt / {params.maxMotorCurrentPct}% Ph
                      </span>
                    </div>
                  </div>
                  <div className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                    Trip Distance: {distVal.toFixed(3)} {distUnit}
                  </div>
                </div>
              );
            }

            if (widgetId === 'throttle') {
              return (
                <div
                  key={widgetId}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0E131D]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Throttle Curve Response
                    </span>
                    <SlidersHorizontal className="h-4 w-4 kvd-accent-text" />
                  </div>
                  <div className="my-3 space-y-3">
                    <div>
                      <div className="mb-1 flex justify-between font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>Raw Grip Input</span>
                        <span>{telemetry.throttlePct}%</span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full bg-slate-500 transition-all duration-100 dark:bg-slate-400"
                          style={{ width: `${telemetry.throttlePct}%` }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>KVD Curve Output</span>
                        <span className="kvd-accent-text font-semibold">{telemetry.mappedPowerPct}%</span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full kvd-accent-bg transition-all duration-100"
                          style={{ width: `${telemetry.mappedPowerPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                    {telemetry.regenActive
                      ? `Regen Active (${params.regenBrakePct}% Strength)`
                      : `Accel Ramp ${params.accelRampRate}% · ${params.throttleType}`}
                  </div>
                </div>
              );
            }

            // controls widget
            return (
              <div
                key={widgetId}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0E131D]"
              >
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Pro Auxiliary & Lighting
                </div>
                <div className="my-3 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={onToggleHeadlight}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border py-3 text-xs font-semibold transition-colors ${
                      telemetry.headlightOn
                        ? 'border-transparent text-slate-950 kvd-accent-bg'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Lightbulb className="h-4 w-4" />
                    <span>Headlight {telemetry.headlightOn ? 'ON' : 'OFF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleBrakeLightOverride}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border py-3 text-xs font-semibold transition-colors ${
                      telemetry.brakeLightOn
                        ? 'border-rose-500 bg-rose-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <OctagonAlert className="h-4 w-4" />
                    <span>Brake {telemetry.brakeLightOn ? 'LIT' : 'OFF'}</span>
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(['Eco', 'Street', 'Sport', 'Reverse'] as RidingGear[]).map((gear) => (
                    <button
                      key={gear}
                      type="button"
                      onClick={() => onChangeGear(gear)}
                      className={`rounded-md py-1.5 text-[11px] font-semibold transition-colors ${
                        telemetry.ridingGear === gear
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
                      }`}
                    >
                      {gear}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pro Aux Bar (always visible when in RacePak mode or if user hid the controls card) */}
      {(prefs.gaugeStyle === 'racepak' || !isVisible('controls')) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#0E131D]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleHeadlight}
              className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors ${
                telemetry.headlightOn
                  ? 'border-transparent text-slate-950 kvd-accent-bg'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Lightbulb className="h-3.5 w-3.5" />
              <span>Headlight: {telemetry.headlightOn ? 'ON' : 'OFF'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleBrakeLightOverride}
              className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors ${
                telemetry.brakeLightOn
                  ? 'border-rose-500 bg-rose-600 text-white'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <OctagonAlert className="h-3.5 w-3.5" />
              <span>Brake Light: {brakeLightOverride ? 'TEST ON' : telemetry.brakeLightOn ? 'ACTIVE' : 'OFF'}</span>
            </button>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
            {(['Eco', 'Street', 'Sport', 'Reverse'] as RidingGear[]).map((gear) => (
              <button
                key={gear}
                type="button"
                onClick={() => onChangeGear(gear)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  telemetry.ridingGear === gear
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {gear}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Live Bench Dyno / Throttle & Brake Test Deck (when in Simulator mode) */}
      {connectionMode === 'simulator' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0E131D]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Interactive Bench Throttle & Load Control
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Test custom acceleration curves, speed limits, regen braking, and sensorless transitions live before flashing.
              </p>
            </div>
            <button
              type="button"
              onMouseDown={() => onBrakeChange(true)}
              onMouseUp={() => onBrakeChange(false)}
              onMouseLeave={() => {
                if (brakeInput) onBrakeChange(false);
              }}
              onClick={() => onBrakeChange(!brakeInput)}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                brakeInput
                  ? 'bg-rose-600 text-white'
                  : 'border border-slate-200 bg-slate-100 text-slate-800 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {brakeInput ? 'Brake Engaged (Regen Active)' : 'Hold / Toggle Brake'}
            </button>
          </div>

          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <div>
              <div className="mb-2 flex justify-between text-xs font-medium">
                <span className="text-slate-600 dark:text-slate-300">Throttle Position</span>
                <span className="font-mono font-semibold kvd-accent-text tabular-nums">{throttleInput}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={throttleInput}
                onChange={(e) => onThrottleChange(Number(e.target.value))}
                className="kvd-slider w-full bg-slate-200 dark:bg-slate-800"
              />
            </div>

            <div>
              <div className="mb-2 flex justify-between text-xs font-medium">
                <span className="text-slate-600 dark:text-slate-300">Road Grade / Dyno Load</span>
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                  {loadGradePct}% Grade
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={20}
                value={loadGradePct}
                onChange={(e) => onGradeChange(Number(e.target.value))}
                className="kvd-slider w-full bg-slate-200 dark:bg-slate-800"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
