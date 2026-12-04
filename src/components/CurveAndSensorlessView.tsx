import React, { useRef, useState } from 'react';
import { Cpu, Gauge, RotateCcw, ShieldCheck } from 'lucide-react';
import { evaluateThrottleCurve } from '../lib/kvdProtocol';
import type { KvdParameters, KvdTelemetryFrame, SensorMode, ThrottleCurvePoint } from '../types/kvd';

interface CurveAndSensorlessViewProps {
  params: KvdParameters;
  telemetry: KvdTelemetryFrame;
  accentColor: string;
  onUpdateParam: <K extends keyof KvdParameters>(key: K, value: KvdParameters[K]) => void;
}

const CURVE_PRESETS: Array<{ id: string; label: string; points: ThrottleCurvePoint[] }> = [
  {
    id: 'linear',
    label: 'Linear 1:1',
    points: [
      { throttlePct: 0, outputPct: 0 },
      { throttlePct: 25, outputPct: 25 },
      { throttlePct: 50, outputPct: 50 },
      { throttlePct: 75, outputPct: 75 },
      { throttlePct: 100, outputPct: 100 },
    ],
  },
  {
    id: 'smooth',
    label: 'Rain / Soft Launch',
    points: [
      { throttlePct: 0, outputPct: 0 },
      { throttlePct: 20, outputPct: 10 },
      { throttlePct: 45, outputPct: 26 },
      { throttlePct: 75, outputPct: 58 },
      { throttlePct: 100, outputPct: 92 },
    ],
  },
  {
    id: 'hotrod',
    label: 'Progressive Hot Rod',
    points: [
      { throttlePct: 0, outputPct: 0 },
      { throttlePct: 20, outputPct: 14 },
      { throttlePct: 45, outputPct: 42 },
      { throttlePct: 75, outputPct: 78 },
      { throttlePct: 100, outputPct: 100 },
    ],
  },
  {
    id: 'drag',
    label: 'Aggressive Track',
    points: [
      { throttlePct: 0, outputPct: 0 },
      { throttlePct: 20, outputPct: 34 },
      { throttlePct: 45, outputPct: 68 },
      { throttlePct: 75, outputPct: 92 },
      { throttlePct: 100, outputPct: 100 },
    ],
  },
];

export const CurveAndSensorlessView: React.FC<CurveAndSensorlessViewProps> = ({
  params,
  telemetry,
  accentColor,
  onUpdateParam,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);

  const curve = params.throttleCurve;
  const width = 520;
  const height = 280;
  const pad = 36;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;

  const toX = (pct: number) => pad + (pct / 100) * innerW;
  const toY = (pct: number) => pad + innerH - (pct / 100) * innerH;

  const updatePointOutput = (idx: number, nextOut: number) => {
    const clamped = Math.round(Math.max(0, Math.min(100, nextOut)));
    const next = curve.map((pt, i) => (i === idx ? { ...pt, outputPct: clamped } : pt));
    onUpdateParam('throttleCurve', next);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIdx === null || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const relY = ((e.clientY - rect.top) / rect.height) * height;
    const pct = ((pad + innerH - relY) / innerH) * 100;
    updatePointOutput(draggingIdx, pct);
  };

  const polylinePoints = curve.map((pt) => `${toX(pt.throttlePct)},${toY(pt.outputPct)}`).join(' ');
  const areaPoints = `${toX(0)},${toY(0)} ${polylinePoints} ${toX(100)},${toY(0)}`;

  const liveOut = evaluateThrottleCurve(curve, telemetry.throttlePct);

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Left 7 Cols: Interactive Acceleration Curve Editor */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-[#0E131D]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Custom Acceleration Curve Mapper
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Drag any control node vertically to sculpt throttle response and launch torque delivery.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CURVE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onUpdateParam('throttleCurve', preset.points)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* SVG Interactive Graph */}
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-[#070A10]">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${width} ${height}`}
            className="h-auto w-full select-none touch-none"
            onPointerMove={handlePointerMove}
            onPointerUp={() => setDraggingIdx(null)}
            onPointerLeave={() => setDraggingIdx(null)}
          >
            {/* Grid Lines */}
            {[0, 25, 50, 75, 100].map((v) => (
              <g key={v}>
                <line
                  x1={toX(0)}
                  y1={toY(v)}
                  x2={toX(100)}
                  y2={toY(v)}
                  className="stroke-slate-200 dark:stroke-slate-800"
                  strokeWidth="1"
                />
                <line
                  x1={toX(v)}
                  y1={toY(0)}
                  x2={toX(v)}
                  y2={toY(100)}
                  className="stroke-slate-200 dark:stroke-slate-800"
                  strokeWidth="1"
                />
                <text
                  x={pad - 8}
                  y={toY(v) + 4}
                  textAnchor="end"
                  className="fill-slate-400 font-mono text-[10px]"
                >
                  {v}%
                </text>
                <text
                  x={toX(v)}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-slate-400 font-mono text-[10px]"
                >
                  {v}%
                </text>
              </g>
            ))}

            {/* 1:1 Reference Diagonal */}
            <line
              x1={toX(0)}
              y1={toY(0)}
              x2={toX(100)}
              y2={toY(100)}
              className="stroke-slate-300 dark:stroke-slate-700"
              strokeDasharray="4 4"
              strokeWidth="1.5"
            />

            {/* Area Fill */}
            <polygon points={areaPoints} fill={accentColor} fillOpacity="0.12" />

            {/* Curve Path */}
            <polyline
              fill="none"
              stroke={accentColor}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polylinePoints}
            />

            {/* Live Throttle Crosshair Position */}
            <circle
              cx={toX(telemetry.throttlePct)}
              cy={toY(liveOut)}
              r="5"
              fill="#10b981"
              stroke="#ffffff"
              strokeWidth="1.5"
            />

            {/* Draggable Control Nodes */}
            {curve.map((pt, idx) => (
              <g
                key={idx}
                className="cursor-ns-resize"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  setDraggingIdx(idx);
                }}
              >
                <circle
                  cx={toX(pt.throttlePct)}
                  cy={toY(pt.outputPct)}
                  r="14"
                  fill="transparent"
                />
                <circle
                  cx={toX(pt.throttlePct)}
                  cy={toY(pt.outputPct)}
                  r="6.5"
                  fill={draggingIdx === idx ? '#ffffff' : accentColor}
                  stroke="#0f172a"
                  strokeWidth="2"
                />
                <text
                  x={toX(pt.throttlePct)}
                  y={toY(pt.outputPct) - 12}
                  textAnchor="middle"
                  className="fill-slate-700 font-mono text-[10px] font-semibold dark:fill-slate-200"
                >
                  {pt.outputPct}%
                </text>
              </g>
            ))}
          </svg>
        </div>

        {/* Numeric Node Sliders for Smartphone Precision */}
        <div className="mt-4 grid grid-cols-5 gap-2">
          {curve.map((pt, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-center dark:border-slate-800 dark:bg-slate-900/70"
            >
              <div className="font-mono text-[10px] text-slate-400">IN {pt.throttlePct}%</div>
              <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                {pt.outputPct}%
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={pt.outputPct}
                onChange={(e) => updatePointOutput(idx, Number(e.target.value))}
                className="kvd-slider mt-2 w-full bg-slate-200 dark:bg-slate-800"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Right 5 Cols: Sensorless (Hall-Free) Operation & Speed Limits */}
      <div className="space-y-5 lg:col-span-5">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0E131D]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Sensorless (Hall-Free) Drive Mode
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Run your Kelly KVD trapezoidal controller without Hall sensors for maximum reliability and simpler motor swaps.
              </p>
            </div>
            <Cpu className="h-5 w-5 shrink-0 kvd-accent-text" />
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {(
              [
                { id: 'sensorless', label: 'Sensorless', sub: 'No Hall Sensors' },
                { id: 'hall_120', label: '120° Hall', sub: 'Standard 3-Wire' },
                { id: 'hall_60', label: '60° Hall', sub: 'Legacy Motors' },
              ] as Array<{ id: SensorMode; label: string; sub: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateParam('sensorMode', opt.id)}
                className={`rounded-lg border p-2.5 text-left transition-colors ${
                  params.sensorMode === opt.id
                    ? 'border-transparent text-slate-950 kvd-accent-bg'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="text-xs font-bold">{opt.label}</div>
                <div
                  className={`mt-0.5 text-[10px] ${
                    params.sensorMode === opt.id ? 'text-slate-900/80' : 'text-slate-400'
                  }`}
                >
                  {opt.sub}
                </div>
              </button>
            ))}
          </div>

          {/* Live Sensorless Sync State Indicator */}
          <div className="mt-4 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              <span>Commutation State</span>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
              {telemetry.sensorState}
            </span>
          </div>

          {/* Sensorless Calibration Sliders */}
          <div className="mt-4 space-y-3">
            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Open-Loop Start Current Boost
                </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {params.sensorlessStartCurrentPct}%
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={95}
                value={params.sensorlessStartCurrentPct}
                onChange={(e) => onUpdateParam('sensorlessStartCurrentPct', Number(e.target.value))}
                className="kvd-slider w-full bg-slate-200 dark:bg-slate-800"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Back-EMF Crossover Threshold
                </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {params.backEmfCrossoverRpm} RPM
                </span>
              </div>
              <input
                type="range"
                min={150}
                max={900}
                step={10}
                value={params.backEmfCrossoverRpm}
                onChange={(e) => onUpdateParam('backEmfCrossoverRpm', Number(e.target.value))}
                className="kvd-slider w-full bg-slate-200 dark:bg-slate-800"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Sensorless Alignment Ramp
                </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {params.sensorlessRampRate}%
                </span>
              </div>
              <input
                type="range"
                min={15}
                max={100}
                value={params.sensorlessRampRate}
                onChange={(e) => onUpdateParam('sensorlessRampRate', Number(e.target.value))}
                className="kvd-slider w-full bg-slate-200 dark:bg-slate-800"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Stator Phase Resistance
                </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {params.phaseResistanceMohm} mΩ
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={120}
                value={params.phaseResistanceMohm}
                onChange={(e) => onUpdateParam('phaseResistanceMohm', Number(e.target.value))}
                className="kvd-slider w-full bg-slate-200 dark:bg-slate-800"
              />
            </div>
          </div>
        </div>

        {/* Speed & Gear Limiter Quick Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0E131D]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Gauge className="h-4 w-4 kvd-accent-text" />
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Quick Speed Limiter
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                onUpdateParam('speedLimitKmh', 95);
                onUpdateParam('maxRpm', 4800);
              }}
              className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Default</span>
            </button>
          </div>
          <div className="mt-3">
            <div className="mb-1 flex justify-between font-mono text-xs tabular-nums">
              <span className="text-slate-600 dark:text-slate-400">Vehicle Speed Cap</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {params.speedLimitKmh} km/h ({(params.speedLimitKmh * 0.621371).toFixed(0)} mph)
              </span>
            </div>
            <input
              type="range"
              min={15}
              max={180}
              value={params.speedLimitKmh}
              onChange={(e) => onUpdateParam('speedLimitKmh', Number(e.target.value))}
              className="kvd-slider w-full bg-slate-200 dark:bg-slate-800"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
