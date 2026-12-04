import React, { useMemo, useState } from 'react';
import { Cloud, Download, LogIn, Trash2, TrendingUp } from 'lucide-react';
import type { TelemetrySessionRecord, UnitSystem } from '../types/kvd';

interface AnalyticsViewProps {
  sessions: TelemetrySessionRecord[];
  unitSystem: UnitSystem;
  accentColor: string;
  isSignedIn: boolean;
  userEmail: string | null;
  onSignIn: () => void;
  onDeleteSession: (id: string) => Promise<void>;
}

type SeriesKey = 'w' | 'spd' | 'v' | 'a' | 'mt' | 'eff';

const SERIES_META: Record<SeriesKey, { label: string; unit: string; color: string }> = {
  w: { label: 'Wattage', unit: 'W', color: '#f59e0b' },
  spd: { label: 'Speed', unit: 'km/h', color: '#06b6d4' },
  v: { label: 'Voltage', unit: 'V', color: '#10b981' },
  a: { label: 'Battery Amps', unit: 'A', color: '#ef4444' },
  mt: { label: 'Motor Temp', unit: '°C', color: '#f97316' },
  eff: { label: 'Efficiency', unit: '%', color: '#3b82f6' },
};

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  sessions,
  unitSystem,
  accentColor,
  isSignedIn,
  userEmail,
  onSignIn,
  onDeleteSession,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(sessions[0]?.id ?? null);
  const [primarySeries, setPrimarySeries] = useState<SeriesKey>('w');
  const [secondarySeries, setSecondarySeries] = useState<SeriesKey>('spd');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const selected = useMemo(
    () => sessions.find((s) => s.id === selectedId) ?? sessions[0] ?? null,
    [sessions, selectedId],
  );

  const isImperial = unitSystem === 'imperial';

  const exportCsv = (session: TelemetrySessionRecord) => {
    const header = 'time_s,voltage_v,current_a,power_w,speed_kmh,motor_temp_c,ctrl_temp_c,efficiency_pct';
    const rows = session.samples.map(
      (s) => `${s.t},${s.v},${s.a},${s.w},${s.spd},${s.mt},${s.ct},${s.eff}`,
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${session.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Chart geometry
  const W = 720;
  const H = 260;
  const padX = 48;
  const padY = 26;
  const plotW = W - padX * 2;
  const plotH = H - padY * 2;

  const samples = selected?.samples ?? [];

  const buildPolyline = (key: SeriesKey) => {
    if (samples.length === 0) return { points: '', min: 0, max: 100 };
    const vals = samples.map((s) => Number(s[key] ?? 0));
    const min = Math.min(...vals);
    const max = Math.max(...vals, min + 1);
    const span = max - min;
    const pts = samples
      .map((s, idx) => {
        const x = padX + (samples.length === 1 ? plotW / 2 : (idx / (samples.length - 1)) * plotW);
        const y = padY + plotH - ((Number(s[key] ?? 0) - min) / span) * plotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    return { points: pts, min, max };
  };

  const primaryLine = buildPolyline(primarySeries);
  const secondaryLine = buildPolyline(secondarySeries);

  const hoveredSample = hoverIdx !== null && samples[hoverIdx] ? samples[hoverIdx] : null;

  return (
    <div className="space-y-5">
      {/* Cloud Sync Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#0E131D]">
        <div className="flex items-center gap-3">
          <Cloud className="h-5 w-5 kvd-accent-text" />
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Cloud Performance Archive
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isSignedIn
                ? `Synced to Firestore cloud archive (${userEmail ?? 'Authenticated'})`
                : 'Sign in with Google to permanently archive ride telemetry across devices.'}
            </p>
          </div>
        </div>
        {!isSignedIn && (
          <button
            type="button"
            onClick={onSignIn}
            className="flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-slate-950 kvd-accent-bg"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>Sign In to Sync Cloud Logs</span>
          </button>
        )}
      </div>

      {!selected ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-center dark:border-slate-800 dark:bg-[#0E131D]">
          <TrendingUp className="h-8 w-8 text-slate-400" />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
            No Telemetry Runs Logged Yet
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
            Click "Log Run" on the live dashboard while riding or testing on the bench to record voltage sag, wattage curves, thermal rise, and efficiency data.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left 4 Cols: Recorded Sessions List */}
          <div className="space-y-2.5 lg:col-span-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0E131D]">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Recorded Runs ({sessions.length})
              </h3>
              <div className="mt-3 space-y-2">
                {sessions.map((sess) => {
                  const active = sess.id === selected.id;
                  return (
                    <div
                      key={sess.id}
                      className={`flex items-start justify-between gap-2 rounded-lg border p-3 transition-colors ${
                        active
                          ? 'border-amber-500/60 bg-amber-500/5'
                          : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedId(sess.id)}
                        className="flex-1 text-left"
                      >
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          {sess.title}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {sess.profileName} · {sess.durationSec}s · {(sess.peakPowerW / 1000).toFixed(2)} kW peak
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteSession(sess.id)}
                        aria-label={`Delete ${sess.title}`}
                        className="rounded p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right 8 Cols: Deep Analysis Charts & Metrics */}
          <div className="space-y-4 lg:col-span-8">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0E131D]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {selected.title}
                  </h3>
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Profile: {selected.profileName} · Duration {selected.durationSec}s · Distance{' '}
                    {(isImperial ? selected.distanceKm * 0.621371 : selected.distanceKm).toFixed(2)}{' '}
                    {isImperial ? 'mi' : 'km'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => exportCsv(selected)}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download CSV</span>
                </button>
              </div>

              {/* KPI Grid */}
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="text-[11px] text-slate-500">Peak Power</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                    {(selected.peakPowerW / 1000).toFixed(2)} kW
                  </div>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="text-[11px] text-slate-500">Peak Current</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                    {selected.peakCurrentA.toFixed(1)} A
                  </div>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="text-[11px] text-slate-500">Voltage Sag</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                    {(selected.peakVoltage - selected.minVoltage).toFixed(1)} V
                  </div>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="text-[11px] text-slate-500">Top Speed</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                    {(isImperial ? selected.peakSpeedKmh * 0.621371 : selected.peakSpeedKmh).toFixed(1)}{' '}
                    {isImperial ? 'mph' : 'km/h'}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="text-[11px] text-slate-500">Avg Efficiency</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                    {selected.avgEfficiencyPct.toFixed(1)}%
                  </div>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="text-[11px] text-slate-500">Total Energy</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                    {selected.totalEnergyWh.toFixed(1)} Wh
                  </div>
                </div>
              </div>

              {/* Dual-Axis SVG Chart Controls */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Primary:</span>
                  <select
                    value={primarySeries}
                    onChange={(e) => setPrimarySeries(e.target.value as SeriesKey)}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    {(Object.keys(SERIES_META) as SeriesKey[]).map((k) => (
                      <option key={k} value={k}>
                        {SERIES_META[k].label} ({SERIES_META[k].unit})
                      </option>
                    ))}
                  </select>

                  <span className="ml-2 text-slate-500 dark:text-slate-400">Overlay:</span>
                  <select
                    value={secondarySeries}
                    onChange={(e) => setSecondarySeries(e.target.value as SeriesKey)}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    {(Object.keys(SERIES_META) as SeriesKey[]).map((k) => (
                      <option key={k} value={k}>
                        {SERIES_META[k].label} ({SERIES_META[k].unit})
                      </option>
                    ))}
                  </select>
                </div>

                {hoveredSample && (
                  <div className="font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                    t={hoveredSample.t}s · {hoveredSample[primarySeries]} {SERIES_META[primarySeries].unit} ·{' '}
                    {hoveredSample[secondarySeries]} {SERIES_META[secondarySeries].unit}
                  </div>
                )}
              </div>

              {/* SVG Chart */}
              <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-[#070A10]">
                <svg
                  viewBox={`0 0 ${W} ${H}`}
                  className="h-auto w-full cursor-crosshair"
                  onMouseMove={(e) => {
                    if (samples.length === 0) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const relX = ((e.clientX - rect.left) / rect.width) * W;
                    const norm = Math.max(0, Math.min(1, (relX - padX) / plotW));
                    setHoverIdx(Math.round(norm * (samples.length - 1)));
                  }}
                  onMouseLeave={() => setHoverIdx(null)}
                >
                  {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                    const y = padY + t * plotH;
                    return (
                      <line
                        key={t}
                        x1={padX}
                        y1={y}
                        x2={padX + plotW}
                        y2={y}
                        className="stroke-slate-200 dark:stroke-slate-800"
                        strokeWidth="1"
                      />
                    );
                  })}

                  {secondaryLine.points && (
                    <polyline
                      fill="none"
                      stroke="#06b6d4"
                      strokeWidth="2"
                      strokeDasharray="5 3"
                      points={secondaryLine.points}
                    />
                  )}
                  {primaryLine.points && (
                    <polyline
                      fill="none"
                      stroke={accentColor}
                      strokeWidth="2.5"
                      points={primaryLine.points}
                    />
                  )}

                  {hoverIdx !== null && samples.length > 0 && (
                    <line
                      x1={padX + (samples.length === 1 ? plotW / 2 : (hoverIdx / (samples.length - 1)) * plotW)}
                      y1={padY}
                      x2={padX + (samples.length === 1 ? plotW / 2 : (hoverIdx / (samples.length - 1)) * plotW)}
                      y2={padY + plotH}
                      className="stroke-slate-400 dark:stroke-slate-500"
                      strokeWidth="1"
                    />
                  )}

                  <text x={padX} y={16} className="fill-slate-500 font-mono text-[10px]">
                    Max {primaryLine.max.toFixed(1)} {SERIES_META[primarySeries].unit}
                  </text>
                  <text x={padX + plotW} y={16} textAnchor="end" className="fill-cyan-500 font-mono text-[10px]">
                    Overlay Max {secondaryLine.max.toFixed(1)} {SERIES_META[secondarySeries].unit}
                  </text>
                </svg>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
