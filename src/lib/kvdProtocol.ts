import type {
  KellyFaultCodeDef,
  KvdParameters,
  KvdTelemetryFrame,
  RidingGear,
  ThrottleCurvePoint,
} from '../types/kvd';

export const DEFAULT_KVD_PARAMS: KvdParameters = {
  sensorMode: 'hall_120',
  polePairs: 16,
  wheelCircumferenceMm: 1650,
  gearRatio: 1.0,
  sensorlessStartCurrentPct: 45,
  sensorlessRampRate: 62,
  backEmfCrossoverRpm: 380,
  phaseResistanceMohm: 28,
  maxMotorCurrentPct: 85,
  maxBatteryCurrentPct: 80,
  pwmFrequencyKhz: 16,
  fieldWeakeningPct: 12,

  nominalVoltage: 72,
  overVoltageCutoff: 88,
  underVoltageCutoff: 58,
  underVoltageSoftPct: 35,
  motorOverTempCutbackC: 115,
  motorOverTempCutoffC: 135,
  ctrlOverTempCutbackC: 82,
  regenMaxVoltage: 85,

  throttleType: '0-5V',
  throttleDeadLowPct: 6,
  throttleDeadHighPct: 92,
  accelRampRate: 72,
  decelRampRate: 60,
  maxRpm: 4800,
  speedLimitKmh: 95,
  reverseSpeedPct: 25,
  ecoSpeedPct: 55,
  streetSpeedPct: 82,
  sportSpeedPct: 100,
  regenBrakePct: 45,
  variableRegenEnabled: true,
  cruiseEnabled: true,
  antiTheftLock: false,
  throttleCurve: [
    { throttlePct: 0, outputPct: 0 },
    { throttlePct: 20, outputPct: 14 },
    { throttlePct: 45, outputPct: 42 },
    { throttlePct: 75, outputPct: 78 },
    { throttlePct: 100, outputPct: 100 },
  ],
};

export const PRESET_PROFILES: Array<{
  id: string;
  name: string;
  modeTag: 'Eco' | 'Street' | 'Sport' | 'Track' | 'Sensorless';
  description: string;
  params: KvdParameters;
}> = [
  {
    id: 'preset-street-torque',
    name: 'Street Hot Rod',
    modeTag: 'Street',
    description: 'Progressive mid-range punch, 95 km/h cap, balanced thermal ceiling and smooth variable regen.',
    params: { ...DEFAULT_KVD_PARAMS },
  },
  {
    id: 'preset-track-launch',
    name: 'Jaguar Drag Launch',
    modeTag: 'Track',
    description: '100% battery & phase current, aggressive early curve, field weakening boost, 130 km/h ceiling.',
    params: {
      ...DEFAULT_KVD_PARAMS,
      maxMotorCurrentPct: 100,
      maxBatteryCurrentPct: 100,
      accelRampRate: 96,
      fieldWeakeningPct: 28,
      maxRpm: 6400,
      speedLimitKmh: 130,
      regenBrakePct: 60,
      throttleCurve: [
        { throttlePct: 0, outputPct: 0 },
        { throttlePct: 20, outputPct: 32 },
        { throttlePct: 45, outputPct: 68 },
        { throttlePct: 75, outputPct: 92 },
        { throttlePct: 100, outputPct: 100 },
      ],
    },
  },
  {
    id: 'preset-sensorless-reliability',
    name: 'Sensorless Hall-Free',
    modeTag: 'Sensorless',
    description: 'Runs KVD completely without Hall sensors using tuned open-loop start boost and Back-EMF lock.',
    params: {
      ...DEFAULT_KVD_PARAMS,
      sensorMode: 'sensorless',
      sensorlessStartCurrentPct: 58,
      sensorlessRampRate: 70,
      backEmfCrossoverRpm: 340,
      accelRampRate: 64,
      maxMotorCurrentPct: 80,
      maxBatteryCurrentPct: 75,
      speedLimitKmh: 88,
      throttleCurve: [
        { throttlePct: 0, outputPct: 0 },
        { throttlePct: 20, outputPct: 18 },
        { throttlePct: 45, outputPct: 46 },
        { throttlePct: 75, outputPct: 76 },
        { throttlePct: 100, outputPct: 96 },
      ],
    },
  },
  {
    id: 'preset-eco-range',
    name: 'Long-Range Eco',
    modeTag: 'Eco',
    description: 'Soft launch ramp, 55 km/h cruise limit, 45% battery current cap for maximum Wh/km efficiency.',
    params: {
      ...DEFAULT_KVD_PARAMS,
      maxMotorCurrentPct: 55,
      maxBatteryCurrentPct: 45,
      accelRampRate: 38,
      speedLimitKmh: 55,
      regenBrakePct: 65,
      throttleCurve: [
        { throttlePct: 0, outputPct: 0 },
        { throttlePct: 20, outputPct: 10 },
        { throttlePct: 45, outputPct: 28 },
        { throttlePct: 75, outputPct: 56 },
        { throttlePct: 100, outputPct: 82 },
      ],
    },
  },
];

export const ACCENT_PRESETS = [
  { id: 'amber', name: 'Ignition Amber', hex: '#f59e0b' },
  { id: 'cyan', name: 'Electric Cyan', hex: '#06b6d4' },
  { id: 'crimson', name: 'Hot Rod Crimson', hex: '#ef4444' },
  { id: 'emerald', name: 'Track Emerald', hex: '#10b981' },
  { id: 'cobalt', name: 'Jaguar Cobalt', hex: '#3b82f6' },
];

export function evaluateThrottleCurve(curve: ThrottleCurvePoint[], throttlePct: number): number {
  if (curve.length === 0) return throttlePct;
  const sorted = [...curve].sort((a, b) => a.throttlePct - b.throttlePct);
  const clamped = Math.max(0, Math.min(100, throttlePct));
  if (clamped <= sorted[0].throttlePct) return sorted[0].outputPct;
  if (clamped >= sorted[sorted.length - 1].throttlePct) return sorted[sorted.length - 1].outputPct;

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (clamped >= a.throttlePct && clamped <= b.throttlePct) {
      const span = Math.max(0.001, b.throttlePct - a.throttlePct);
      const t = (clamped - a.throttlePct) / span;
      return a.outputPct + t * (b.outputPct - a.outputPct);
    }
  }
  return clamped;
}

// Kelly KVD Serial/BLE Frame Builder (Cmd + Len + Data + Checksum)
function buildKellyFrame(cmd: number, data: number[]): Uint8Array {
  const len = data.length;
  const bytes = [cmd & 0xff, len & 0xff, ...data.map((d) => d & 0xff)];
  const checksum = bytes.reduce((acc, b) => (acc + b) & 0xff, 0);
  return new Uint8Array([...bytes, checksum]);
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');
}

export function encodeReadMonitorFrame(bank: 1 | 2 | 3 = 1): Uint8Array {
  const cmd = bank === 1 ? 0x3a : bank === 2 ? 0x3b : 0x3c;
  return buildKellyFrame(cmd, []);
}

const PARAM_REGISTERS: Record<string, number> = {
  sensorMode: 0x10,
  polePairs: 0x11,
  maxMotorCurrentPct: 0x14,
  maxBatteryCurrentPct: 0x15,
  nominalVoltage: 0x17,
  overVoltageCutoff: 0x18,
  underVoltageCutoff: 0x19,
  regenMaxVoltage: 0x1a,
  accelRampRate: 0x22,
  decelRampRate: 0x23,
  maxRpm: 0x25,
  speedLimitKmh: 0x26,
  regenBrakePct: 0x2a,
  sensorlessStartCurrentPct: 0x31,
  backEmfCrossoverRpm: 0x32,
  fieldWeakeningPct: 0x35,
};

export function encodeWriteParamFrame(paramKey: string, numericValue: number): Uint8Array {
  const reg = PARAM_REGISTERS[paramKey] ?? 0x40;
  const val = Math.max(0, Math.min(65535, Math.round(numericValue)));
  return buildKellyFrame(0xf2, [reg, (val >> 8) & 0xff, val & 0xff]);
}

export function encodeAuxControlFrame(
  headlightOn: boolean,
  brakeOverride: boolean,
  gear: RidingGear,
): Uint8Array {
  const gearCode = gear === 'Eco' ? 1 : gear === 'Street' ? 2 : gear === 'Sport' ? 3 : 4;
  const flags = (headlightOn ? 0x01 : 0x00) | (brakeOverride ? 0x02 : 0x00);
  return buildKellyFrame(0x55, [flags, gearCode]);
}

// Kelly KVD User Program Motor Hall Auto-Identification Command (Identify Angle 170 -> Lock 85)
export function encodeAutoIdentificationFrame(angleCode: 170 | 85): Uint8Array {
  return buildKellyFrame(0xf2, [0x42, 0x00, angleCode]);
}

export const KELLY_KVD_FAULT_CODES: KellyFaultCodeDef[] = [
  {
    blinkCode: '1-2',
    hexCode: '0x01',
    title: 'Over-Voltage Protection',
    cause: 'Pack voltage exceeded configured Over-Voltage Cutoff (often during heavy regen on a full 72V/60V/48V pack).',
    remedy: 'Lower Regen Max Voltage Ceiling or discharge pack slightly before long descents.',
  },
  {
    blinkCode: '1-3',
    hexCode: '0x02',
    title: 'Under-Voltage Cutoff',
    cause: 'Pack voltage sagged below Under-Voltage Cutoff under load.',
    remedy: 'Check cell balance, tighten battery terminals, or trim Max Battery Current %.',
  },
  {
    blinkCode: '1-4',
    hexCode: '0x06',
    title: 'Hall Sensor Sequence Error',
    cause: 'Missing Hall +5V/GND, broken Hall phase wire, or incorrect Hall Angle alignment.',
    remedy: 'Run Motor Hall Auto-Identification (Angle 170 -> 85) or switch to Sensorless Hall-Free mode.',
  },
  {
    blinkCode: '2-1',
    hexCode: '0x07',
    title: 'High-Throttle Startup Lockout',
    cause: 'Throttle signal exceeded Deadband Low at controller power-on.',
    remedy: 'Release throttle before key-on, verify 0-5V vs 1-4V Throttle Type, or raise Deadband Low %.',
  },
  {
    blinkCode: '2-3',
    hexCode: '0x03',
    title: 'Controller Over-Temperature',
    cause: 'KVD MOSFET heatsink exceeded Controller Temp Cutback threshold.',
    remedy: 'Improve heatsink airflow or reduce Max Phase Current %.',
  },
  {
    blinkCode: '3-1',
    hexCode: '0x04',
    title: 'Motor Over-Temperature',
    cause: 'Motor stator thermistor reached Motor Temp Cutback / Cutoff limit.',
    remedy: 'Allow motor cooling or enable Thermal Endurance auto-learning goal.',
  },
  {
    blinkCode: '3-4',
    hexCode: '0x08',
    title: 'Motor Stall / Phase Over-Current',
    cause: 'Locked rotor or phase short during startup pull.',
    remedy: 'Inspect phase leads U/V/W and verify Motor Pole Pairs count.',
  },
];

export function parseIncomingKellyPacket(bytes: Uint8Array): Partial<KvdTelemetryFrame> | null {
  if (bytes.length < 4) return null;
  const cmd = bytes[0];
  const len = bytes[1];
  if (bytes.length < len + 3) return null;
  const expectedSum = bytes.slice(0, len + 2).reduce((a, b) => (a + b) & 0xff, 0);
  if (expectedSum !== bytes[len + 2]) return null;

  if (cmd === 0x3a && len >= 10) {
    // Bank 1: Throttle, Brake, Pack V, Motor Temp, Ctrl Temp, Batt A, Phase A
    const throttlePct = Math.round((bytes[2] / 255) * 100);
    const brakeSwitchActive = (bytes[3] & 0x01) !== 0;
    const batteryVoltage = Number(((bytes[4] * 256 + bytes[5]) / 10).toFixed(1));
    const motorTempC = bytes[6] - 40;
    const controllerTempC = bytes[7] - 40;
    const batteryCurrentA = bytes[8] * 2;
    const phaseCurrentA = bytes[9] * 3;
    return {
      throttlePct,
      brakeSwitchActive,
      batteryVoltage,
      motorTempC,
      controllerTempC,
      batteryCurrentA,
      phaseCurrentA,
      wattageW: Math.round(batteryVoltage * batteryCurrentA),
    };
  }

  if (cmd === 0x3b && len >= 6) {
    // Bank 2: RPM (16-bit), Fault code
    const rpm = bytes[2] * 256 + bytes[3];
    const faultCode = bytes[4];
    return { rpm, faultCode };
  }

  return null;
}

export interface SimulatorInput {
  prev: KvdTelemetryFrame;
  params: KvdParameters;
  throttleInputPct: number;
  brakeInput: boolean;
  headlightOn: boolean;
  brakeLightOverride: boolean;
  ridingGear: RidingGear;
  loadGradePct: number;
  dtSec: number;
}

export function stepSimulatedTelemetry(input: SimulatorInput): KvdTelemetryFrame {
  const {
    prev,
    params,
    throttleInputPct,
    brakeInput,
    headlightOn,
    brakeLightOverride,
    ridingGear,
    loadGradePct,
    dtSec,
  } = input;

  // Anti-theft lock forces zero drive
  const effectiveThrottle =
    params.antiTheftLock || brakeInput
      ? 0
      : throttleInputPct < params.throttleDeadLowPct
        ? 0
        : Math.min(
            100,
            ((throttleInputPct - params.throttleDeadLowPct) /
              Math.max(1, params.throttleDeadHighPct - params.throttleDeadLowPct)) *
              100,
          );

  const curveMapped = evaluateThrottleCurve(params.throttleCurve, effectiveThrottle);

  const gearCapPct =
    ridingGear === 'Eco'
      ? params.ecoSpeedPct
      : ridingGear === 'Street'
        ? params.streetSpeedPct
        : ridingGear === 'Reverse'
          ? params.reverseSpeedPct
          : params.sportSpeedPct;

  const effectiveSpeedLimit = (params.speedLimitKmh * gearCapPct) / 100;
  const maxTheoreticalSpeed = Math.max(
    15,
    (params.maxRpm * (params.wheelCircumferenceMm / 1000) * 60) / (1000 * Math.max(0.2, params.gearRatio)),
  );
  const speedCeiling = Math.min(effectiveSpeedLimit, maxTheoreticalSpeed);

  // Ramp smoothing
  const accelAlpha = Math.min(1, (0.6 + (params.accelRampRate / 100) * 3.4) * dtSec);
  const decelAlpha = Math.min(1, (0.5 + (params.decelRampRate / 100) * 2.5) * dtSec);

  const regenActive = (brakeInput || (effectiveThrottle === 0 && prev.speedKmh > 6 && params.variableRegenEnabled)) && prev.speedKmh > 4;

  let targetSpeed = (curveMapped / 100) * speedCeiling;
  if (loadGradePct > 0) {
    targetSpeed = Math.max(0, targetSpeed * (1 - loadGradePct * 0.012));
  }
  if (brakeInput) {
    targetSpeed = 0;
  }

  const alpha = targetSpeed >= prev.speedKmh ? accelAlpha : brakeInput ? Math.min(1, decelAlpha * 2.4) : decelAlpha * 0.45;
  const nextSpeed = Math.max(0, prev.speedKmh + (targetSpeed - prev.speedKmh) * alpha);

  const nextRpm = Math.round(
    (nextSpeed * 1000 * Math.max(0.2, params.gearRatio)) /
      (60 * Math.max(0.4, params.wheelCircumferenceMm / 1000)),
  );

  // Current draw calculation scaled smoothly across 48V–72V nominal KVD range
  const clampedNomV = Math.min(72, Math.max(48, params.nominalVoltage));
  const nominalControllerMaxBattA = 160 + ((clampedNomV - 48) / 24) * 60;
  const maxBattA = (nominalControllerMaxBattA * params.maxBatteryCurrentPct) / 100;
  const maxPhaseA = (450 * params.maxMotorCurrentPct) / 100;

  let battCurrentA = 0;
  let phaseCurrentA = 0;

  if (regenActive) {
    const regenStrength = (params.regenBrakePct / 100) * (brakeInput ? 1 : 0.35);
    battCurrentA = -Math.min(65, regenStrength * 75 * (nextSpeed / 50));
    phaseCurrentA = Math.abs(battCurrentA) * 1.4;
  } else if (curveMapped > 0 && !params.antiTheftLock) {
    const torqueDemand = curveMapped / 100;
    const speedRatio = nextSpeed / Math.max(10, speedCeiling);
    const gradeMultiplier = 1 + Math.max(0, loadGradePct) * 0.025;
    battCurrentA = Math.min(
      maxBattA,
      maxBattA * torqueDemand * (0.35 + 0.65 * Math.min(1.1, speedRatio + 0.25)) * gradeMultiplier,
    );
    const startupTorqueFactor = 1.45 - 0.65 * Math.min(1, speedRatio);
    phaseCurrentA = Math.min(
      maxPhaseA,
      maxPhaseA * torqueDemand * startupTorqueFactor * gradeMultiplier,
    );
    if (params.sensorMode === 'sensorless' && nextRpm < params.backEmfCrossoverRpm) {
      phaseCurrentA = Math.max(phaseCurrentA, (450 * params.sensorlessStartCurrentPct) / 100 * torqueDemand);
    }
  } else {
    // Idle electronics + headlight draw
    battCurrentA = headlightOn ? 0.9 : 0.2;
    phaseCurrentA = 0;
  }

  // Pack voltage with internal resistance sag + regen rise
  const restVoltage = params.nominalVoltage * 1.07; // e.g., 72V nominal ~ 77.0V resting
  const packResistanceOhm = 0.036;
  const rawVoltage = restVoltage - battCurrentA * packResistanceOhm;
  const batteryVoltage = Number(
    Math.max(params.underVoltageCutoff - 2, Math.min(params.overVoltageCutoff, rawVoltage)).toFixed(1),
  );

  const wattageW = Math.round(batteryVoltage * battCurrentA);

  // Motor & controller thermal dynamics
  const ambientC = 24;
  const motorHeatGain = (Math.pow(phaseCurrentA / 180, 2) * 1.65) * dtSec;
  const motorCooling = ((prev.motorTempC - ambientC) * (0.012 + nextSpeed * 0.0004)) * dtSec;
  const motorTempC = Number(Math.max(ambientC, Math.min(165, prev.motorTempC + motorHeatGain - motorCooling)).toFixed(1));

  const ctrlHeatGain = (Math.pow(Math.abs(battCurrentA) / 140, 2) * 0.95) * dtSec;
  const ctrlCooling = ((prev.controllerTempC - ambientC) * (0.018 + nextSpeed * 0.0005)) * dtSec;
  const controllerTempC = Number(
    Math.max(ambientC, Math.min(110, prev.controllerTempC + ctrlHeatGain - ctrlCooling)).toFixed(1),
  );

  // Motor efficiency model (peaking ~92% in mid-RPM cruise)
  let efficiencyPct = 0;
  if (nextSpeed > 2 && battCurrentA > 1) {
    const rpmNorm = Math.min(1.2, nextRpm / Math.max(500, params.maxRpm * 0.65));
    const copperLossPenalty = Math.min(18, (phaseCurrentA / 320) * 14);
    const sensorlessPenalty =
      params.sensorMode === 'sensorless' && nextRpm < params.backEmfCrossoverRpm ? 6.5 : 0;
    efficiencyPct = Number(
      Math.max(54, Math.min(94.8, 72 + 22 * Math.sin(Math.min(1, rpmNorm) * (Math.PI * 0.6)) - copperLossPenalty - sensorlessPenalty)).toFixed(1),
    );
  } else if (regenActive) {
    efficiencyPct = 78.4;
  }

  // Energy Wh & Distance km accumulation
  const deltaWh = (wattageW * dtSec) / 3600;
  const totalEnergyWh = Number(Math.max(0, prev.totalEnergyWh + deltaWh).toFixed(2));
  const tripDistanceKm = Number((prev.tripDistanceKm + (nextSpeed * dtSec) / 3600).toFixed(4));

  // Fault detection
  let faultCode = 0;
  let faultMessage = 'Nominal';
  if (params.antiTheftLock) {
    faultCode = 0x18;
    faultMessage = 'Park Lock Active';
  } else if (motorTempC >= params.motorOverTempCutoffC) {
    faultCode = 0x05;
    faultMessage = 'Motor Over-Temp Cutoff';
  } else if (motorTempC >= params.motorOverTempCutbackC) {
    faultCode = 0x04;
    faultMessage = 'Motor Thermal Cutback';
  } else if (controllerTempC >= params.ctrlOverTempCutbackC) {
    faultCode = 0x03;
    faultMessage = 'Controller Thermal Cutback';
  } else if (batteryVoltage <= params.underVoltageCutoff) {
    faultCode = 0x02;
    faultMessage = 'Pack Under-Voltage';
  }

  const sensorState: KvdTelemetryFrame['sensorState'] =
    params.sensorMode === 'sensorless'
      ? nextRpm >= params.backEmfCrossoverRpm
        ? 'Sensorless Back-EMF'
        : 'Sensorless Open-Loop'
      : 'Hall Sync';

  return {
    timestamp: Date.now(),
    batteryVoltage,
    batteryCurrentA: Number(battCurrentA.toFixed(1)),
    phaseCurrentA: Number(phaseCurrentA.toFixed(1)),
    wattageW,
    speedKmh: Number(nextSpeed.toFixed(1)),
    rpm: nextRpm,
    motorTempC,
    controllerTempC,
    efficiencyPct,
    throttlePct: Math.round(effectiveThrottle),
    mappedPowerPct: Math.round(curveMapped),
    regenActive,
    brakeSwitchActive: brakeInput,
    headlightOn,
    brakeLightOn: brakeInput || regenActive || brakeLightOverride,
    ridingGear,
    totalEnergyWh,
    tripDistanceKm,
    faultCode,
    faultMessage,
    sensorState,
  };
}
