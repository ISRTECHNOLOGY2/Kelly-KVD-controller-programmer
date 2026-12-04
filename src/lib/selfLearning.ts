import type {
  AutoTuneEvent,
  DeepLearnRecommendation,
  KvdParameters,
  KvdTelemetryFrame,
  LearnedDrivetrainState,
  LearningGoal,
  TelemetrySessionRecord,
} from '../types/kvd';

const RPM_BANDS = [
  { min: 0, max: 1000, label: '0-1k' },
  { min: 1000, max: 2000, label: '1k-2k' },
  { min: 2000, max: 3500, label: '2k-3.5k' },
  { min: 3500, max: 5500, label: '3.5k-5.5k' },
  { min: 5500, max: 99999, label: '5.5k+' },
];

export function createInitialLearnedState(params: KvdParameters): LearnedDrivetrainState {
  return {
    samplesProcessed: 0,
    activeLoadSamples: 0,
    restVoltageEstimate: Number((params.nominalVoltage * 1.07).toFixed(1)),
    learnedPackResistanceMohm: 36,
    peakObservedSagV: 0,
    peakEfficiencyRpm: Math.round(params.maxRpm * 0.55),
    peakObservedEfficiencyPct: 0,
    peakObservedMotorTempC: 28,
    thermalHeadroomC: params.motorOverTempCutbackC - 28,
    sensorlessLockRpm: params.backEmfCrossoverRpm,
    efficiencyByRpmBand: RPM_BANDS.map((b) => ({ bandLabel: b.label, avgEff: 0, count: 0 })),
    history: [],
  };
}

export function stepAdaptiveLearner(
  prev: LearnedDrivetrainState,
  frame: KvdTelemetryFrame,
  params: KvdParameters,
): LearnedDrivetrainState {
  const samplesProcessed = prev.samplesProcessed + 1;
  let restVoltageEstimate = prev.restVoltageEstimate;
  let learnedPackResistanceMohm = prev.learnedPackResistanceMohm;
  let activeLoadSamples = prev.activeLoadSamples;

  // Estimate resting voltage when idle
  if (Math.abs(frame.batteryCurrentA) <= 1.5 && frame.speedKmh < 1) {
    restVoltageEstimate = Number((restVoltageEstimate * 0.92 + frame.batteryVoltage * 0.08).toFixed(2));
  }

  // Learn pack internal resistance from voltage sag under real load
  const sagV = Math.max(0, restVoltageEstimate - frame.batteryVoltage);
  if (frame.batteryCurrentA >= 15) {
    activeLoadSamples += 1;
    const instMohm = (sagV / frame.batteryCurrentA) * 1000;
    if (instMohm > 5 && instMohm < 250) {
      learnedPackResistanceMohm = Number((learnedPackResistanceMohm * 0.94 + instMohm * 0.06).toFixed(1));
    }
  }

  const peakObservedSagV = Number(Math.max(prev.peakObservedSagV, sagV).toFixed(2));
  const peakObservedMotorTempC = Number(
    Math.max(prev.peakObservedMotorTempC, frame.motorTempC).toFixed(1),
  );
  const thermalHeadroomC = Number(
    Math.max(0, params.motorOverTempCutbackC - peakObservedMotorTempC).toFixed(1),
  );

  let peakEfficiencyRpm = prev.peakEfficiencyRpm;
  let peakObservedEfficiencyPct = prev.peakObservedEfficiencyPct;
  if (frame.efficiencyPct > peakObservedEfficiencyPct && frame.rpm > 300) {
    peakObservedEfficiencyPct = frame.efficiencyPct;
    peakEfficiencyRpm = frame.rpm;
  }

  // Update RPM band efficiency histogram
  const efficiencyByRpmBand = prev.efficiencyByRpmBand.map((band, idx) => {
    const def = RPM_BANDS[idx];
    if (frame.efficiencyPct > 10 && frame.rpm >= def.min && frame.rpm < def.max) {
      const nextCount = band.count + 1;
      const nextAvg = Number(((band.avgEff * band.count + frame.efficiencyPct) / nextCount).toFixed(1));
      return { ...band, avgEff: nextAvg, count: nextCount };
    }
    return band;
  });

  // Refine optimal sensorless Back-EMF crossover RPM if efficiency rises smoothly above 300 RPM
  let sensorlessLockRpm = prev.sensorlessLockRpm;
  if (
    params.sensorMode === 'sensorless' &&
    frame.rpm >= 220 &&
    frame.rpm <= 650 &&
    frame.efficiencyPct >= 75
  ) {
    sensorlessLockRpm = Math.round(sensorlessLockRpm * 0.92 + frame.rpm * 0.08);
  }

  return {
    ...prev,
    samplesProcessed,
    activeLoadSamples,
    restVoltageEstimate,
    learnedPackResistanceMohm,
    peakObservedSagV,
    peakEfficiencyRpm,
    peakObservedEfficiencyPct,
    peakObservedMotorTempC,
    thermalHeadroomC,
    sensorlessLockRpm,
    efficiencyByRpmBand,
  };
}

export function computeClosedLoopStep(
  learned: LearnedDrivetrainState,
  params: KvdParameters,
  goal: LearningGoal,
): { patch: Partial<KvdParameters>; events: AutoTuneEvent[] } {
  const patch: Partial<KvdParameters> = {};
  const events: AutoTuneEvent[] = [];
  const stamp = new Date().toTimeString().slice(0, 8);

  const pushEvent = (param: keyof KvdParameters, prevVal: number, nextVal: number, reason: string) => {
    if (Math.round(prevVal) === Math.round(nextVal)) return;
    (patch as Record<string, unknown>)[param] = nextVal;
    events.push({
      id: `tune-${Date.now()}-${String(param)}`,
      timestamp: stamp,
      param: String(param),
      previousValue: prevVal,
      newValue: nextVal,
      reason,
      source: 'Closed-Loop',
    });
  };

  // 1. Pack Sag Protection (learned pack internal resistance)
  const sagRatio = learned.peakObservedSagV / Math.max(24, params.nominalVoltage);
  if (sagRatio > 0.13 && params.maxBatteryCurrentPct > 55) {
    const nextBatt = Math.max(50, params.maxBatteryCurrentPct - 4);
    pushEvent(
      'maxBatteryCurrentPct',
      params.maxBatteryCurrentPct,
      nextBatt,
      `Observed ${learned.peakObservedSagV}V sag (${learned.learnedPackResistanceMohm} mΩ pack); trimmed battery current cap to prevent UVP cutout.`,
    );
  } else if (goal === 'Max Launch Torque' && sagRatio < 0.08 && params.maxBatteryCurrentPct < 96) {
    const nextBatt = Math.min(100, params.maxBatteryCurrentPct + 3);
    pushEvent(
      'maxBatteryCurrentPct',
      params.maxBatteryCurrentPct,
      nextBatt,
      `Low pack sag (${learned.learnedPackResistanceMohm} mΩ); unlocked +3% battery current headroom for Launch Torque.`,
    );
  }

  // 2. Thermal Endurance Loop
  if (learned.thermalHeadroomC < 18 && params.maxMotorCurrentPct > 60) {
    const nextMotor = Math.max(55, params.maxMotorCurrentPct - 5);
    pushEvent(
      'maxMotorCurrentPct',
      params.maxMotorCurrentPct,
      nextMotor,
      `Thermal headroom narrowed to ${learned.thermalHeadroomC}°C; reduced phase current to stabilize stator temperature.`,
    );
  } else if (goal === 'Max Launch Torque' && learned.thermalHeadroomC > 40 && params.maxMotorCurrentPct < 96) {
    const nextMotor = Math.min(100, params.maxMotorCurrentPct + 4);
    pushEvent(
      'maxMotorCurrentPct',
      params.maxMotorCurrentPct,
      nextMotor,
      `Abundant thermal margin (${learned.thermalHeadroomC}°C); raised phase current ceiling for launch response.`,
    );
  }

  // 3. Goal-aligned Regen & Accel Ramp refinement
  if (goal === 'Range & Efficiency') {
    if (params.regenBrakePct < 60) {
      pushEvent(
        'regenBrakePct',
        params.regenBrakePct,
        Math.min(70, params.regenBrakePct + 5),
        'Increased regen recovery strength to recapture deceleration Wh.',
      );
    }
    if (params.accelRampRate > 55) {
      pushEvent(
        'accelRampRate',
        params.accelRampRate,
        Math.max(45, params.accelRampRate - 4),
        'Smoothed acceleration ramp to minimize I²R copper losses at launch.',
      );
    }
  } else if (goal === 'Max Launch Torque' && params.accelRampRate < 90) {
    pushEvent(
      'accelRampRate',
      params.accelRampRate,
      Math.min(95, params.accelRampRate + 5),
      'Sharpened acceleration ramp rate toward track launch response.',
    );
  }

  // 4. Sensorless Back-EMF Lock refinement
  if (
    params.sensorMode === 'sensorless' &&
    Math.abs(learned.sensorlessLockRpm - params.backEmfCrossoverRpm) >= 15
  ) {
    const nextRpm = Math.max(180, Math.min(800, learned.sensorlessLockRpm));
    pushEvent(
      'backEmfCrossoverRpm',
      params.backEmfCrossoverRpm,
      nextRpm,
      `Aligned sensorless Back-EMF crossover to ${nextRpm} RPM based on observed commutation efficiency.`,
    );
  }

  return { patch, events };
}

export async function requestDeepAiLearning(
  goal: LearningGoal,
  currentParams: KvdParameters,
  learnedMetrics: LearnedDrivetrainState,
  recentSessions: TelemetrySessionRecord[],
): Promise<DeepLearnRecommendation> {
  const compactSessions = recentSessions.slice(0, 5).map((s) => ({
    title: s.title,
    profileName: s.profileName,
    durationSec: s.durationSec,
    peakPowerW: s.peakPowerW,
    peakCurrentA: s.peakCurrentA,
    voltageSagV: Number((s.peakVoltage - s.minVoltage).toFixed(1)),
    peakMotorTempC: s.peakMotorTempC,
    avgEfficiencyPct: s.avgEfficiencyPct,
    totalEnergyWh: s.totalEnergyWh,
  }));

  const response = await fetch('/api/kvd/self-learn', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      goal,
      currentParams,
      learnedMetrics: {
        samplesProcessed: learnedMetrics.samplesProcessed,
        learnedPackResistanceMohm: learnedMetrics.learnedPackResistanceMohm,
        peakObservedSagV: learnedMetrics.peakObservedSagV,
        peakEfficiencyRpm: learnedMetrics.peakEfficiencyRpm,
        peakObservedEfficiencyPct: learnedMetrics.peakObservedEfficiencyPct,
        thermalHeadroomC: learnedMetrics.thermalHeadroomC,
        sensorlessLockRpm: learnedMetrics.sensorlessLockRpm,
        efficiencyByRpmBand: learnedMetrics.efficiencyByRpmBand,
      },
      recentSessions: compactSessions,
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error || `Optimization failed (${response.status})`);
  }
  return data as DeepLearnRecommendation;
}
