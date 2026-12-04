export type SensorMode = 'hall_120' | 'hall_60' | 'sensorless';
export type ThrottleType = '0-5V' | '1-4V' | '0-5K';
export type RidingGear = 'Eco' | 'Street' | 'Sport' | 'Reverse';
export type GaugeStyle = 'dial' | 'bar' | 'racepak';
export type UnitSystem = 'metric' | 'imperial';
export type ConnectionMode = 'simulator' | 'bluetooth' | 'usb_serial';
export type ProfileModeTag = 'Eco' | 'Street' | 'Sport' | 'Track' | 'Sensorless' | 'Custom';

export type WidgetId =
  | 'speed'
  | 'voltage'
  | 'power'
  | 'temps'
  | 'efficiency'
  | 'energy'
  | 'throttle'
  | 'controls';

export interface ThrottleCurvePoint {
  throttlePct: number;
  outputPct: number;
}

export interface KvdParameters {
  // Motor & Sensorless
  sensorMode: SensorMode;
  polePairs: number;
  wheelCircumferenceMm: number;
  gearRatio: number;
  sensorlessStartCurrentPct: number;
  sensorlessRampRate: number;
  backEmfCrossoverRpm: number;
  phaseResistanceMohm: number;
  maxMotorCurrentPct: number;
  maxBatteryCurrentPct: number;
  pwmFrequencyKhz: number;
  fieldWeakeningPct: number;

  // Battery & Thermal Protection
  nominalVoltage: number;
  overVoltageCutoff: number;
  underVoltageCutoff: number;
  underVoltageSoftPct: number;
  motorOverTempCutbackC: number;
  motorOverTempCutoffC: number;
  ctrlOverTempCutbackC: number;
  regenMaxVoltage: number;

  // Throttle, Accel Curves & Speed Limits
  throttleType: ThrottleType;
  throttleDeadLowPct: number;
  throttleDeadHighPct: number;
  accelRampRate: number;
  decelRampRate: number;
  maxRpm: number;
  speedLimitKmh: number;
  reverseSpeedPct: number;
  ecoSpeedPct: number;
  streetSpeedPct: number;
  sportSpeedPct: number;
  regenBrakePct: number;
  variableRegenEnabled: boolean;
  cruiseEnabled: boolean;
  antiTheftLock: boolean;
  throttleCurve: ThrottleCurvePoint[];
}

export interface KvdTelemetryFrame {
  timestamp: number;
  batteryVoltage: number;
  batteryCurrentA: number;
  phaseCurrentA: number;
  wattageW: number;
  speedKmh: number;
  rpm: number;
  motorTempC: number;
  controllerTempC: number;
  efficiencyPct: number;
  throttlePct: number;
  mappedPowerPct: number;
  regenActive: boolean;
  brakeSwitchActive: boolean;
  headlightOn: boolean;
  brakeLightOn: boolean;
  ridingGear: RidingGear;
  totalEnergyWh: number;
  tripDistanceKm: number;
  faultCode: number;
  faultMessage: string;
  sensorState: 'Hall Sync' | 'Sensorless Open-Loop' | 'Sensorless Back-EMF';
}

export interface TelemetrySamplePoint {
  t: number;
  v: number;
  a: number;
  w: number;
  spd: number;
  mt: number;
  ct: number;
  eff: number;
}

export interface RideProfileRecord {
  id: string;
  ownerId: string;
  name: string;
  modeTag: ProfileModeTag;
  description: string;
  params: KvdParameters;
  createdAt?: string;
  updatedAt?: string;
}

export interface TelemetrySessionRecord {
  id: string;
  ownerId: string;
  title: string;
  profileName: string;
  durationSec: number;
  distanceKm: number;
  peakVoltage: number;
  minVoltage: number;
  peakCurrentA: number;
  peakPowerW: number;
  peakSpeedKmh: number;
  peakMotorTempC: number;
  peakCtrlTempC: number;
  avgEfficiencyPct: number;
  totalEnergyWh: number;
  samples: TelemetrySamplePoint[];
  createdAt?: string;
}

export interface DashboardPreferences {
  gaugeStyle: GaugeStyle;
  accentColor: string;
  darkMode: boolean;
  unitSystem: UnitSystem;
  visibleWidgets: WidgetId[];
}

export interface ProtocolLogEntry {
  id: string;
  timestamp: string;
  direction: 'TX' | 'RX' | 'SYS';
  transport: 'BLE' | 'USB' | 'SIM';
  hexPayload: string;
  summary: string;
}

export type LearningGoal =
  | 'Range & Efficiency'
  | 'Balanced Street'
  | 'Max Launch Torque'
  | 'Thermal Endurance';

export interface AutoTuneEvent {
  id: string;
  timestamp: string;
  param: string;
  previousValue: number;
  newValue: number;
  reason: string;
  source: 'Closed-Loop' | 'AI Synthesis';
}

export interface LearnedDrivetrainState {
  samplesProcessed: number;
  activeLoadSamples: number;
  restVoltageEstimate: number;
  learnedPackResistanceMohm: number;
  peakObservedSagV: number;
  peakEfficiencyRpm: number;
  peakObservedEfficiencyPct: number;
  peakObservedMotorTempC: number;
  thermalHeadroomC: number;
  sensorlessLockRpm: number;
  efficiencyByRpmBand: Array<{ bandLabel: string; avgEff: number; count: number }>;
  history: AutoTuneEvent[];
}

export interface DeepLearnRecommendation {
  summary: string;
  rationale: string;
  recommendedProfileName: string;
  adjustments: Array<{
    param: string;
    previousValue: number;
    recommendedValue: number;
    reason: string;
  }>;
  recommendedCurve: ThrottleCurvePoint[];
  parameterPatch: Partial<KvdParameters>;
}

export type OperatorRole = 'Lead Tuner' | 'Shop Tech' | 'Rider';

export interface ControllerOperatorRecord {
  id: string;
  ownerId: string;
  displayName: string;
  role: OperatorRole;
  vehicleLabel: string;
  kvdModel: string;
  canFlashParams: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface KellyFaultCodeDef {
  blinkCode: string;
  hexCode: string;
  title: string;
  cause: string;
  remedy: string;
}


