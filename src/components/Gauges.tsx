import React from 'react';

interface DialGaugeProps {
  label: string;
  value: number;
  max: number;
  min?: number;
  unit: string;
  sublabel?: string;
  secondaryValue?: string;
  accentColor: string;
  warnThreshold?: number;
  critThreshold?: number;
  decimals?: number;
}

export const DialGauge: React.FC<DialGaugeProps> = ({
  label,
  value,
  max,
  min = 0,
  unit,
  sublabel,
  secondaryValue,
  accentColor,
  warnThreshold,
  critThreshold,
  decimals = 0,
}) => {
  const clamped = Math.max(min, Math.min(max, value));
  const ratio = (clamped - min) / Math.max(0.001, max - min);
  // Sweep from -135 deg to +135 deg (270 deg total)
  const startAngle = -135;
  const sweepDeg = 270;
  const currentAngle = startAngle + ratio * sweepDeg;

  const radius = 78;
  const cx = 100;
  const cy = 100;
  const circumference = 2 * Math.PI * radius;
  const arcLength = (sweepDeg / 360) * circumference;
  const activeLength = ratio * arcLength;

  let ringColor = accentColor;
  if (critThreshold !== undefined && value >= critThreshold) {
    ringColor = '#ef4444';
  } else if (warnThreshold !== undefined && value >= warnThreshold) {
    ringColor = '#f59e0b';
  }

  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="relative flex flex-col items-center justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800/90 dark:bg-[#0E131D]">
      <div className="flex w-full items-center justify-between">
        <span className="text-xs font-medium tracking-wide text-slate-500 dark:text-slate-400">
          {label}
        </span>
        {sublabel && (
          <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
            {sublabel}
          </span>
        )}
      </div>

      <div className="relative my-2 h-44 w-44">
        <svg viewBox="0 0 200 200" className="h-full w-full overflow-visible">
          <defs>
            <filter id={`glow-${label.replace(/\s+/g, '')}`} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {/* Outer Hot-Rod Bezel Ring */}
          <circle
            cx={cx}
            cy={cy}
            r={90}
            fill="none"
            className="stroke-slate-200 dark:stroke-slate-800"
            strokeWidth="1.5"
          />

          {/* Track Arc */}
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            className="stroke-slate-200 dark:stroke-slate-800/80"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${arcLength} ${circumference}`}
            transform={`rotate(135 ${cx} ${cy})`}
          />

          {/* Active Glowing Arc */}
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke={ringColor}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${activeLength} ${circumference}`}
            transform={`rotate(135 ${cx} ${cy})`}
            style={{
              filter: `drop-shadow(0 0 8px ${ringColor}66)`,
              transition: 'stroke-dasharray 120ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          />

          {/* Tick Marks */}
          {ticks.map((t) => {
            const deg = startAngle + t * sweepDeg - 90;
            const rad = (deg * Math.PI) / 180;
            const x1 = cx + Math.cos(rad) * 63;
            const y1 = cy + Math.sin(rad) * 63;
            const x2 = cx + Math.cos(rad) * 70;
            const y2 = cy + Math.sin(rad) * 70;
            return (
              <line
                key={t}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                className="stroke-slate-400 dark:stroke-slate-600"
                strokeWidth="2"
                strokeLinecap="round"
              />
            );
          })}

          {/* Precision Needle */}
          <g
            transform={`rotate(${currentAngle} ${cx} ${cy})`}
            style={{ transition: 'transform 110ms cubic-bezier(0.16, 1, 0.3, 1)' }}
          >
            <line
              x1={cx}
              y1={cy + 10}
              x2={cx}
              y2={cy - 64}
              stroke={ringColor}
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx={cx} cy={cy} r="5.5" fill={ringColor} />
          </g>
        </svg>

        {/* Center Readout */}
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-col items-center">
          <div className="font-mono text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
            {value.toFixed(decimals)}
          </div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {unit}
          </div>
        </div>
      </div>

      {secondaryValue && (
        <div className="w-full border-t border-slate-100 pt-2 text-center font-mono text-xs text-slate-600 dark:border-slate-800/80 dark:text-slate-400 tabular-nums">
          {secondaryValue}
        </div>
      )}
    </div>
  );
};

interface BarGaugeProps {
  label: string;
  value: number;
  max: number;
  min?: number;
  unit: string;
  accentColor: string;
  secondaryLabel?: string;
  warnThreshold?: number;
  critThreshold?: number;
  decimals?: number;
}

export const BarGauge: React.FC<BarGaugeProps> = ({
  label,
  value,
  max,
  min = 0,
  unit,
  accentColor,
  secondaryLabel,
  warnThreshold,
  critThreshold,
  decimals = 1,
}) => {
  const clamped = Math.max(min, Math.min(max, value));
  const pct = Math.max(0, Math.min(100, ((clamped - min) / Math.max(0.001, max - min)) * 100));

  let barColor = accentColor;
  if (critThreshold !== undefined && value >= critThreshold) {
    barColor = '#ef4444';
  } else if (warnThreshold !== undefined && value >= warnThreshold) {
    barColor = '#f59e0b';
  }

  const segments = 24;
  const activeSegments = Math.round((pct / 100) * segments);

  return (
    <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800/90 dark:bg-[#0E131D]">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
          {secondaryLabel && (
            <div className="mt-0.5 font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
              {secondaryLabel}
            </div>
          )}
        </div>
        <div className="text-right">
          <span className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {value.toFixed(decimals)}
          </span>
          <span className="ml-1.5 font-mono text-xs text-slate-500 dark:text-slate-400">{unit}</span>
        </div>
      </div>

      <div className="mt-4">
        <div className="grid grid-cols-24 gap-1" role="progressbar" aria-valuenow={value} aria-valuemin={min} aria-valuemax={max}>
          {Array.from({ length: segments }).map((_, idx) => {
            const filled = idx < activeSegments;
            return (
              <div
                key={idx}
                className="h-5 rounded-[2px] transition-opacity duration-100"
                style={{
                  backgroundColor: filled ? barColor : undefined,
                  opacity: filled ? 0.45 + (idx / segments) * 0.55 : undefined,
                  boxShadow: filled && idx >= activeSegments - 2 ? `0 0 8px ${barColor}88` : undefined,
                }}
              >
                {!filled && <div className="h-full w-full rounded-[2px] bg-slate-200 dark:bg-slate-800" />}
              </div>
            );
          })}
        </div>
        <div className="mt-1.5 flex justify-between font-mono text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
          <span>{min} {unit}</span>
          <span>{Math.round((min + max) / 2)}</span>
          <span>{max} {unit}</span>
        </div>
      </div>
    </div>
  );
};
