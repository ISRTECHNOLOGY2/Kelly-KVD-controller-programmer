import React, { useState } from 'react';
import {
  Activity,
  Brain,
  Check,
  RotateCcw,
  Save,
  Sliders,
  Thermometer,
  Zap,
} from 'lucide-react';
import { requestDeepAiLearning } from '../lib/selfLearning';
import type {
  DeepLearnRecommendation,
  KvdParameters,
  LearnedDrivetrainState,
  LearningGoal,
  TelemetrySessionRecord,
} from '../types/kvd';

interface SelfLearningViewProps {
  params: KvdParameters;
  learned: LearnedDrivetrainState;
  autoLearnEnabled: boolean;
  learningGoal: LearningGoal;
  sessions: TelemetrySessionRecord[];
  canUndo: boolean;
  accentColor: string;
  onToggleAutoLearn: () => void;
  onChangeGoal: (goal: LearningGoal) => void;
  onRunClosedLoopNow: () => void;
  onApplyRecommendation: (rec: DeepLearnRecommendation, saveAsProfile: boolean) => Promise<void>;
  onUndoLastPatch: () => void;
  onResetLearnedModel: () => void;
}

const GOALS: Array<{ id: LearningGoal; desc: string }> = [
  { id: 'Balanced Street', desc: 'Balances crisp launch torque with pack longevity and thermal margin.' },
  { id: 'Range & Efficiency', desc: 'Minimizes I²R losses, trims voltage sag, and maximizes regen Wh recovery.' },
  { id: 'Max Launch Torque', desc: 'Pushes phase/battery amps and ramp rate up within safe thermal & sag limits.' },
  { id: 'Thermal Endurance', desc: 'Protects stator and controller MOSFETs during sustained climbs or heavy loads.' },
];

export const SelfLearningView: React.FC<SelfLearningViewProps> = ({
  params,
  learned,
  autoLearnEnabled,
  learningGoal,
  sessions,
  canUndo,
  accentColor,
  onToggleAutoLearn,
  onChangeGoal,
  onRunClosedLoopNow,
  onApplyRecommendation,
  onUndoLastPatch,
  onResetLearnedModel,
}) => {
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [recommendation, setRecommendation] = useState<DeepLearnRecommendation | null>(null);
  const [appliedBanner, setAppliedBanner] = useState<string | null>(null);

  const handleRunAiSynthesis = async () => {
    setAiLoading(true);
    setAiError(null);
    setAppliedBanner(null);
    try {
      const rec = await requestDeepAiLearning(learningGoal, params, learned, sessions);
      setRecommendation(rec);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to generate AI optimization.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleApply = async (saveAsProfile: boolean) => {
    if (!recommendation) return;
    await onApplyRecommendation(recommendation, saveAsProfile);
    setAppliedBanner(
      saveAsProfile
        ? `Applied & saved "${recommendation.recommendedProfileName}" to your riding profiles.`
        : `Applied learned optimization to live Kelly KVD parameters.`,
    );
  };

  const maxBandEff = Math.max(
    100,
    ...learned.efficiencyByRpmBand.map((b) => b.avgEff),
  );

  return (
    <div className="space-y-5">
      {/* Top Control Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#0E131D]">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Adaptive Self-Learning Calibration
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Continuously models pack internal resistance, thermal rise, efficiency bands, and sensorless lock from live telemetry.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleAutoLearn}
            className={`whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              autoLearnEnabled
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400'
            }`}
          >
            Auto-Learn Loop: {autoLearnEnabled ? 'ACTIVE' : 'PAUSED'}
          </button>

          <button
            type="button"
            onClick={onRunClosedLoopNow}
            className="flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>Calibrate Step</span>
          </button>

          {canUndo && (
            <button
              type="button"
              onClick={onUndoLastPatch}
              className="flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Undo Last Tune</span>
            </button>
          )}

          <button
            type="button"
            disabled={aiLoading}
            onClick={() => void handleRunAiSynthesis()}
            className="flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-4 py-1.5 text-xs font-semibold text-slate-950 kvd-accent-bg disabled:opacity-50"
          >
            <Brain className="h-3.5 w-3.5" />
            <span>{aiLoading ? 'Synthesizing...' : 'Analyze & Optimize Tune'}</span>
          </button>
        </div>
      </div>

      {/* Optimization Goal Selector */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {GOALS.map((g) => {
          const active = learningGoal === g.id;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => onChangeGoal(g.id)}
              className={`rounded-xl border p-4 text-left transition-colors ${
                active
                  ? 'border-amber-500/70 bg-amber-500/10 dark:border-amber-500/60'
                  : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-[#0E131D] dark:hover:bg-slate-900'
              }`}
            >
              <div className="text-xs font-bold text-slate-900 dark:text-white">{g.id}</div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                {g.desc}
              </p>
            </button>
          );
        })}
      </div>

      {/* Learned Physical Metrics Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0E131D]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Learned Pack Resistance</span>
            <Zap className="h-3.5 w-3.5 kvd-accent-text" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {learned.learnedPackResistanceMohm} <span className="text-xs font-normal text-slate-400">mΩ</span>
          </div>
          <div className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Peak Sag: {learned.peakObservedSagV} V · Rest {learned.restVoltageEstimate} V
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0E131D]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Efficiency Sweet Spot</span>
            <Activity className="h-3.5 w-3.5 kvd-accent-text" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {learned.peakObservedEfficiencyPct > 0 ? `${learned.peakObservedEfficiencyPct}%` : '--'}
          </div>
          <div className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            At {learned.peakEfficiencyRpm} RPM · Sensorless Lock {learned.sensorlessLockRpm} RPM
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0E131D]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Thermal Headroom</span>
            <Thermometer className="h-3.5 w-3.5 kvd-accent-text" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {learned.thermalHeadroomC} <span className="text-xs font-normal text-slate-400">°C</span>
          </div>
          <div className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Peak Motor: {learned.peakObservedMotorTempC}°C / Cut {params.motorOverTempCutbackC}°C
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0E131D]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Telemetry Training Set</span>
            <Brain className="h-3.5 w-3.5 kvd-accent-text" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {learned.samplesProcessed.toLocaleString()}
          </div>
          <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            <span>{learned.activeLoadSamples} under load</span>
            <button
              type="button"
              onClick={onResetLearnedModel}
              className="text-slate-400 underline hover:text-slate-700 dark:hover:text-slate-200"
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {aiError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
          {aiError}
        </div>
      )}

      {appliedBanner && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {appliedBanner}
        </div>
      )}

      {/* AI Synthesis Proposal (if generated) */}
      {recommendation && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 kvd-glow-box dark:border-slate-800 dark:bg-[#0E131D]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="font-mono text-[11px] font-semibold kvd-accent-text">
                PROPOSED PROFILE · {recommendation.recommendedProfileName}
              </div>
              <h3 className="mt-1 font-display text-base font-bold text-slate-900 dark:text-white">
                {recommendation.summary}
              </h3>
              <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {recommendation.rationale}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleApply(false)}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Apply to Controller</span>
              </button>
              <button
                type="button"
                onClick={() => void handleApply(true)}
                className="flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-slate-950 kvd-accent-bg"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Apply & Save Profile</span>
              </button>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {recommendation.adjustments.map((adj, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/70"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                    {adj.param}
                  </span>
                  <span className="font-mono text-xs font-bold kvd-accent-text tabular-nums">
                    {adj.previousValue} → {adj.recommendedValue}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {adj.reason}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bottom Split: Efficiency Map by RPM + Adaptation History Log */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-[#0E131D]">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Learned Drivetrain Efficiency by RPM Band
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Populated automatically as the motor sweeps through RPM bands under load.
          </p>
          <div className="mt-4 space-y-3">
            {learned.efficiencyByRpmBand.map((band) => {
              const pct = Math.min(100, (band.avgEff / maxBandEff) * 100);
              return (
                <div key={band.bandLabel}>
                  <div className="mb-1 flex justify-between font-mono text-xs tabular-nums">
                    <span className="text-slate-700 dark:text-slate-300">{band.bandLabel} RPM</span>
                    <span className="text-slate-900 dark:text-white">
                      {band.count > 0 ? `${band.avgEff.toFixed(1)}% (${band.count})` : 'No data yet'}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full transition-all duration-150"
                      style={{ width: `${pct}%`, backgroundColor: accentColor }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-[#0E131D]">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Adaptive Parameter Adaptation Log
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Every autonomous or AI-synthesized adjustment applied to your Kelly KVD controller.
          </p>

          <div className="mt-4 max-h-64 space-y-2.5 overflow-y-auto pr-1">
            {learned.history.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Enable Auto-Learn during throttle pulls or click "Calibrate Step" / "Analyze & Optimize Tune" to record learned refinements.
              </div>
            ) : (
              learned.history.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-mono text-xs">
                      <span className="text-slate-400">{ev.timestamp}</span>
                      <span className="font-semibold text-slate-900 dark:text-white">{ev.param}</span>
                      <span className="font-bold kvd-accent-text tabular-nums">
                        {ev.previousValue} → {ev.newValue}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {ev.source}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{ev.reason}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
