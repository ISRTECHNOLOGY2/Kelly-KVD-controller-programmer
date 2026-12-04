import React, { useState } from 'react';
import {
  Check,
  Cloud,
  Download,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { DEFAULT_KVD_PARAMS, PRESET_PROFILES } from '../lib/kvdProtocol';
import type {
  KvdParameters,
  ProfileModeTag,
  RideProfileRecord,
  ThrottleType,
} from '../types/kvd';

interface TuningViewProps {
  params: KvdParameters;
  activeProfileName: string;
  liveApply: boolean;
  cloudProfiles: RideProfileRecord[];
  isSignedIn: boolean;
  onToggleLiveApply: () => void;
  onUpdateParam: <K extends keyof KvdParameters>(key: K, value: KvdParameters[K]) => void;
  onLoadProfile: (name: string, nextParams: KvdParameters) => void;
  onSaveProfile: (name: string, modeTag: ProfileModeTag, description: string, existingId?: string) => Promise<void>;
  onDeleteProfile: (id: string) => Promise<void>;
  onFlashAllParams: () => void;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  hint?: string;
  onChange: (v: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  hint,
  onChange,
}) => (
  <div className="space-y-1.5 py-2">
    <div className="flex items-baseline justify-between gap-2">
      <div>
        <div className="text-xs font-medium text-slate-800 dark:text-slate-200">{label}</div>
        {hint && <div className="text-[11px] text-slate-500 dark:text-slate-400">{hint}</div>}
      </div>
      <div className="flex items-center gap-1.5">
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            if (!Number.isNaN(parsed)) onChange(Math.min(max, Math.max(min, parsed)));
          }}
          className="w-20 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-right font-mono text-xs font-semibold text-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white tabular-nums"
        />
        <span className="w-10 font-mono text-[11px] text-slate-500 dark:text-slate-400">{unit}</span>
      </div>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="kvd-slider w-full bg-slate-200 dark:bg-slate-800"
    />
  </div>
);

export const TuningView: React.FC<TuningViewProps> = ({
  params,
  activeProfileName,
  liveApply,
  cloudProfiles,
  isSignedIn,
  onToggleLiveApply,
  onUpdateParam,
  onLoadProfile,
  onSaveProfile,
  onDeleteProfile,
  onFlashAllParams,
}) => {
  const [section, setSection] = useState<'motor' | 'battery' | 'throttle'>('motor');
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newTag, setNewTag] = useState<ProfileModeTag>('Street');
  const [newDesc, setNewDesc] = useState('');
  const [saving, setSaving] = useState(false);
  const [flashMsg, setFlashMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setSaving(true);
    try {
      await onSaveProfile(newName.trim(), newTag, newDesc.trim());
      setShowSaveForm(false);
      setNewName('');
      setNewDesc('');
    } finally {
      setSaving(false);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob(
      [JSON.stringify({ name: activeProfileName, controller: 'Kelly Jaguar KVD', params }, null, 2)],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeProfileName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-kvd.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed && parsed.params && typeof parsed.params.maxRpm === 'number') {
          const merged = { ...DEFAULT_KVD_PARAMS, ...parsed.params };
          merged.nominalVoltage = Math.min(72, Math.max(48, Number(merged.nominalVoltage) || 72));
          onLoadProfile(parsed.name || file.name.replace('.json', ''), merged);
          setFlashMsg('Imported profile loaded.');
          setTimeout(() => setFlashMsg(null), 2500);
        }
      } catch {
        setFlashMsg('Invalid KVD profile JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      {/* Top Action & Real-Time Tuning Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#0E131D]">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Kelly Jaguar KVD Parameter Matrix
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Active Profile: <span className="font-semibold text-slate-800 dark:text-slate-200">{activeProfileName}</span> · {params.sensorMode === 'sensorless' ? 'Sensorless Hall-Free' : params.sensorMode === 'hall_120' ? '120° Hall' : '60° Hall'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleLiveApply}
            className={`flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              liveApply
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400'
            }`}
          >
            <span>Real-Time Tuning: {liveApply ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onFlashAllParams();
              setFlashMsg('All KVD parameters written to controller buffer.');
              setTimeout(() => setFlashMsg(null), 2600);
            }}
            className="flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-slate-950 kvd-accent-bg hover:opacity-95"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Write to KVD</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSaveForm((s) => !s)}
            className="flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Profile</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>

          <label className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800">
            <Upload className="h-3.5 w-3.5" />
            <span>Import</span>
            <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
          </label>
        </div>
      </div>

      {flashMsg && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {flashMsg}
        </div>
      )}

      {/* Save Profile Form */}
      {showSaveForm && (
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0E131D]"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Save Riding Mode Profile {isSignedIn ? '(Syncs to Cloud)' : '(Saved Locally)'}
            </h3>
            <Cloud className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              maxLength={48}
              placeholder="Profile name (e.g. Canyon Attack)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <select
              value={newTag}
              onChange={(e) => setNewTag(e.target.value as ProfileModeTag)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {(['Eco', 'Street', 'Sport', 'Track', 'Sensorless', 'Custom'] as ProfileModeTag[]).map((t) => (
                <option key={t} value={t}>
                  {t} Mode
                </option>
              ))}
            </select>
            <input
              type="text"
              maxLength={180}
              placeholder="Short tune note"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowSaveForm(false)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-800 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold text-slate-950 kvd-accent-bg disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save Riding Mode'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Main Split: Left Riding Mode Library / Right Parameter Workbench */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Riding Mode Profiles */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0E131D]">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Riding Mode Profiles
              </h3>
              <button
                type="button"
                onClick={() => onLoadProfile('Factory KVD Default', { ...DEFAULT_KVD_PARAMS })}
                className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>

            {cloudProfiles.length > 0 && (
              <div className="mt-3 space-y-2">
                <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                  {isSignedIn ? 'Cloud Synced Profiles' : 'Saved Local Profiles'}
                </div>
                {cloudProfiles.map((prof) => {
                  const isActive = activeProfileName === prof.name;
                  return (
                    <div
                      key={prof.id}
                      className={`flex items-start justify-between gap-2 rounded-lg border p-3 transition-colors ${
                        isActive
                          ? 'border-amber-500/60 bg-amber-500/5 dark:border-amber-500/50'
                          : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onLoadProfile(prof.name, prof.params)}
                        className="flex-1 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">
                            {prof.name}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            · {prof.modeTag}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {prof.description || `${prof.params.nominalVoltage}V · ${prof.params.speedLimitKmh} km/h`}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteProfile(prof.id)}
                        aria-label={`Delete ${prof.name}`}
                        className="rounded p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-4 space-y-2">
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                Kelly Jaguar KVD Factory Presets
              </div>
              {PRESET_PROFILES.map((preset) => {
                const isActive = activeProfileName === preset.name;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onLoadProfile(preset.name, { ...preset.params })}
                    className={`w-full rounded-lg border p-3 text-left transition-colors ${
                      isActive
                        ? 'border-amber-500/60 bg-amber-500/5 dark:border-amber-500/50'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        {preset.name}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {preset.modeTag}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Parameter Tuning Controls */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8 dark:border-slate-800 dark:bg-[#0E131D]">
          {/* Section Segmented Control */}
          <div className="mb-5 flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
            {(
              [
                { id: 'motor', label: 'Motor & Speed Limits' },
                { id: 'battery', label: 'Battery & Thermal' },
                { id: 'throttle', label: 'Throttle, Regen & Locks' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                  section === tab.id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {section === 'motor' && (
            <div className="grid gap-x-8 gap-y-2 md:grid-cols-2">
              <SliderRow
                label="Global Speed Limit"
                value={params.speedLimitKmh}
                min={15}
                max={200}
                unit="km/h"
                hint={`${(params.speedLimitKmh * 0.621371).toFixed(0)} mph ceiling`}
                onChange={(v) => onUpdateParam('speedLimitKmh', v)}
              />
              <SliderRow
                label="Max Motor RPM"
                value={params.maxRpm}
                min={500}
                max={16000}
                step={100}
                unit="RPM"
                onChange={(v) => onUpdateParam('maxRpm', v)}
              />
              <SliderRow
                label="Max Phase Current"
                value={params.maxMotorCurrentPct}
                min={20}
                max={100}
                unit="%"
                hint="Controls low-end launch torque"
                onChange={(v) => onUpdateParam('maxMotorCurrentPct', v)}
              />
              <SliderRow
                label="Max Battery Current"
                value={params.maxBatteryCurrentPct}
                min={15}
                max={100}
                unit="%"
                hint="Limits peak BMS draw & voltage sag"
                onChange={(v) => onUpdateParam('maxBatteryCurrentPct', v)}
              />
              <SliderRow
                label="Motor Pole Pairs"
                value={params.polePairs}
                min={2}
                max={48}
                unit="pairs"
                onChange={(v) => onUpdateParam('polePairs', v)}
              />
              <SliderRow
                label="Wheel Circumference"
                value={params.wheelCircumferenceMm}
                min={600}
                max={2600}
                step={10}
                unit="mm"
                onChange={(v) => onUpdateParam('wheelCircumferenceMm', v)}
              />
              <SliderRow
                label="Drive Gear Ratio"
                value={params.gearRatio}
                min={0.5}
                max={12}
                step={0.1}
                unit=":1"
                onChange={(v) => onUpdateParam('gearRatio', v)}
              />
              <SliderRow
                label="Field Weakening Boost"
                value={params.fieldWeakeningPct}
                min={0}
                max={45}
                unit="%"
                hint="Extends top-end RPM above base speed"
                onChange={(v) => onUpdateParam('fieldWeakeningPct', v)}
              />
              <SliderRow
                label="PWM Carrier Frequency"
                value={params.pwmFrequencyKhz}
                min={10}
                max={20}
                unit="kHz"
                onChange={(v) => onUpdateParam('pwmFrequencyKhz', v)}
              />
              <SliderRow
                label="Eco / Street / Sport Caps"
                value={params.ecoSpeedPct}
                min={20}
                max={100}
                unit="% Eco"
                hint={`Street ${params.streetSpeedPct}% · Sport ${params.sportSpeedPct}%`}
                onChange={(v) => onUpdateParam('ecoSpeedPct', v)}
              />
              <SliderRow
                label="Street Gear Cap"
                value={params.streetSpeedPct}
                min={30}
                max={100}
                unit="%"
                onChange={(v) => onUpdateParam('streetSpeedPct', v)}
              />
              <SliderRow
                label="Reverse Speed Cap"
                value={params.reverseSpeedPct}
                min={10}
                max={50}
                unit="%"
                onChange={(v) => onUpdateParam('reverseSpeedPct', v)}
              />
            </div>
          )}

          {section === 'battery' && (
            <div className="space-y-4">
              <div>
                <div className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                  Nominal Pack Voltage Quick Select (48V – 72V Nominal)
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    { v: 48, ovp: 58, uvp: 40, regen: 56 },
                    { v: 52, ovp: 62, uvp: 43, regen: 60 },
                    { v: 60, ovp: 72, uvp: 50, regen: 70 },
                    { v: 72, ovp: 88, uvp: 58, regen: 85 },
                  ].map((pack) => (
                    <button
                      key={pack.v}
                      type="button"
                      onClick={() => {
                        onUpdateParam('nominalVoltage', pack.v);
                        onUpdateParam('overVoltageCutoff', pack.ovp);
                        onUpdateParam('underVoltageCutoff', pack.uvp);
                        onUpdateParam('regenMaxVoltage', pack.regen);
                      }}
                      className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition-colors ${
                        params.nominalVoltage === pack.v
                          ? 'border-transparent text-slate-950 kvd-accent-bg'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {pack.v}V Pack
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-x-8 gap-y-2 md:grid-cols-2">
                <SliderRow
                  label="Nominal Pack Voltage"
                  value={params.nominalVoltage}
                  min={48}
                  max={72}
                  unit="V"
                  hint="Supports 48V to 72V nominal battery configurations"
                  onChange={(v) => onUpdateParam('nominalVoltage', v)}
                />
                <SliderRow
                  label="Over-Voltage Cutoff"
                  value={params.overVoltageCutoff}
                  min={50}
                  max={92}
                  unit="V"
                  onChange={(v) => onUpdateParam('overVoltageCutoff', v)}
                />
                <SliderRow
                  label="Under-Voltage Cutoff"
                  value={params.underVoltageCutoff}
                  min={36}
                  max={70}
                  unit="V"
                  onChange={(v) => onUpdateParam('underVoltageCutoff', v)}
                />
                <SliderRow
                  label="Regen Max Voltage Ceiling"
                  value={params.regenMaxVoltage}
                  min={48}
                  max={90}
                  unit="V"
                  hint="Protects BMS from overcharge during regen"
                  onChange={(v) => onUpdateParam('regenMaxVoltage', v)}
                />
                <SliderRow
                  label="Under-Voltage Soft Cutback"
                  value={params.underVoltageSoftPct}
                  min={10}
                  max={80}
                  unit="%"
                  onChange={(v) => onUpdateParam('underVoltageSoftPct', v)}
                />
                <SliderRow
                  label="Motor Temp Cutback Start"
                  value={params.motorOverTempCutbackC}
                  min={70}
                  max={150}
                  unit="°C"
                  onChange={(v) => onUpdateParam('motorOverTempCutbackC', v)}
                />
                <SliderRow
                  label="Motor Temp Hard Cutoff"
                  value={params.motorOverTempCutoffC}
                  min={90}
                  max={175}
                  unit="°C"
                  onChange={(v) => onUpdateParam('motorOverTempCutoffC', v)}
                />
                <SliderRow
                  label="Controller Temp Cutback"
                  value={params.ctrlOverTempCutbackC}
                  min={55}
                  max={105}
                  unit="°C"
                  onChange={(v) => onUpdateParam('ctrlOverTempCutbackC', v)}
                />
              </div>
            </div>
          )}

          {section === 'throttle' && (
            <div className="space-y-5">
              <div className="grid gap-x-8 gap-y-2 md:grid-cols-2">
                <div className="space-y-1.5 py-2">
                  <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    Throttle Sensor Type
                  </div>
                  <div className="flex gap-2">
                    {(['0-5V', '1-4V', '0-5K'] as ThrottleType[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => onUpdateParam('throttleType', t)}
                        className={`flex-1 rounded-lg border py-2 font-mono text-xs font-semibold transition-colors ${
                          params.throttleType === t
                            ? 'border-transparent text-slate-950 kvd-accent-bg'
                            : 'border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <SliderRow
                  label="Regen Braking Strength"
                  value={params.regenBrakePct}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(v) => onUpdateParam('regenBrakePct', v)}
                />
                <SliderRow
                  label="Throttle Deadband Low"
                  value={params.throttleDeadLowPct}
                  min={0}
                  max={25}
                  unit="%"
                  onChange={(v) => onUpdateParam('throttleDeadLowPct', v)}
                />
                <SliderRow
                  label="Throttle Effective High"
                  value={params.throttleDeadHighPct}
                  min={75}
                  max={100}
                  unit="%"
                  onChange={(v) => onUpdateParam('throttleDeadHighPct', v)}
                />
                <SliderRow
                  label="Acceleration Ramp Rate"
                  value={params.accelRampRate}
                  min={10}
                  max={100}
                  unit="%"
                  onChange={(v) => onUpdateParam('accelRampRate', v)}
                />
                <SliderRow
                  label="Release Decel Rate"
                  value={params.decelRampRate}
                  min={10}
                  max={100}
                  unit="%"
                  onChange={(v) => onUpdateParam('decelRampRate', v)}
                />
              </div>

              <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => onUpdateParam('variableRegenEnabled', !params.variableRegenEnabled)}
                  className={`rounded-lg border p-3 text-left transition-colors ${
                    params.variableRegenEnabled
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                      : 'border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400'
                  }`}
                >
                  <div className="text-xs font-semibold">Variable Lift-Off Regen</div>
                  <div className="mt-0.5 font-mono text-[11px]">
                    {params.variableRegenEnabled ? 'Enabled' : 'Disabled'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateParam('cruiseEnabled', !params.cruiseEnabled)}
                  className={`rounded-lg border p-3 text-left transition-colors ${
                    params.cruiseEnabled
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                      : 'border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400'
                  }`}
                >
                  <div className="text-xs font-semibold">Cruise Hold Control</div>
                  <div className="mt-0.5 font-mono text-[11px]">
                    {params.cruiseEnabled ? 'Enabled' : 'Disabled'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateParam('antiTheftLock', !params.antiTheftLock)}
                  className={`rounded-lg border p-3 text-left transition-colors ${
                    params.antiTheftLock
                      ? 'border-rose-500/50 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      : 'border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Lock className="h-3.5 w-3.5" />
                    <span>Anti-Theft Phase Lock</span>
                  </div>
                  <div className="mt-0.5 font-mono text-[11px]">
                    {params.antiTheftLock ? 'LOCKED (Zero Drive)' : 'Unlocked'}
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
