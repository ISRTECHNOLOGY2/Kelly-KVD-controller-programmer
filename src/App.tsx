import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  deleteOperator,
  deleteRideProfile,
  deleteTelemetrySession,
  loadDashboardPreferences,
  saveDashboardPreferences,
  saveOperator,
  saveRideProfile,
  saveTelemetrySession,
  signInWithGoogle,
  signOutUser,
  subscribeOperators,
  subscribeRideProfiles,
  subscribeTelemetrySessions,
} from './lib/firebase';
import {
  bytesToHex,
  DEFAULT_KVD_PARAMS,
  encodeAutoIdentificationFrame,
  encodeAuxControlFrame,
  encodeWriteParamFrame,
  stepSimulatedTelemetry,
} from './lib/kvdProtocol';
import { HardwareLinkManager } from './lib/hardwareLink';
import {
  computeClosedLoopStep,
  createInitialLearnedState,
  stepAdaptiveLearner,
} from './lib/selfLearning';
import { DashboardView } from './components/DashboardView';
import { TuningView } from './components/TuningView';
import { CurveAndSensorlessView } from './components/CurveAndSensorlessView';
import { KvdUserProgramView } from './components/KvdUserProgramView';
import { SelfLearningView } from './components/SelfLearningView';
import { AnalyticsView } from './components/AnalyticsView';
import { ConnectivityView } from './components/ConnectivityView';
import { ErrorBoundary } from './components/ErrorBoundary';
import type {
  ConnectionMode,
  ControllerOperatorRecord,
  DashboardPreferences,
  DeepLearnRecommendation,
  KvdParameters,
  KvdTelemetryFrame,
  LearnedDrivetrainState,
  LearningGoal,
  ProfileModeTag,
  ProtocolLogEntry,
  RideProfileRecord,
  RidingGear,
  TelemetrySamplePoint,
  TelemetrySessionRecord,
} from './types/kvd';

type NavTab = 'dashboard' | 'tuning' | 'learn' | 'logs' | 'hardware';

const DEFAULT_PREFS: DashboardPreferences = {
  gaugeStyle: 'dial',
  accentColor: '#f59e0b',
  darkMode: true,
  unitSystem: 'metric',
  visibleWidgets: ['speed', 'voltage', 'power', 'temps', 'efficiency', 'energy', 'throttle', 'controls'],
};

const INITIAL_TELEMETRY: KvdTelemetryFrame = {
  timestamp: Date.now(),
  batteryVoltage: 77.0,
  batteryCurrentA: 0.2,
  phaseCurrentA: 0,
  wattageW: 15,
  speedKmh: 0,
  rpm: 0,
  motorTempC: 28.4,
  controllerTempC: 26.1,
  efficiencyPct: 0,
  throttlePct: 0,
  mappedPowerPct: 0,
  regenActive: false,
  brakeSwitchActive: false,
  headlightOn: false,
  brakeLightOn: false,
  ridingGear: 'Street',
  totalEnergyWh: 0,
  tripDistanceKm: 0,
  faultCode: 0,
  faultMessage: 'Nominal',
  sensorState: 'Hall Sync',
};

const LOCAL_PROFILES_KEY = 'jaguar_kvd_local_profiles';
const LOCAL_SESSIONS_KEY = 'jaguar_kvd_local_sessions';
const LOCAL_PREFS_KEY = 'jaguar_kvd_prefs';
const LOCAL_OPERATORS_KEY = 'jaguar_kvd_local_operators';

function hexToRgbTuple(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '245, 158, 11';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

export function AppContent() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [tuningSubTab, setTuningSubTab] = useState<'matrix' | 'curves' | 'users'>('matrix');
  const [user, setUser] = useState<User | null>(null);

  const [prefs, setPrefs] = useState<DashboardPreferences>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_PREFS_KEY);
      if (saved) return { ...DEFAULT_PREFS, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_PREFS;
  });

  const [params, setParams] = useState<KvdParameters>({ ...DEFAULT_KVD_PARAMS });
  const [activeProfileName, setActiveProfileName] = useState<string>('Street Hot Rod');
  const [liveApply, setLiveApply] = useState<boolean>(true);

  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('simulator');
  const [deviceLabel, setDeviceLabel] = useState<string>('Bench Simulator');
  const [telemetry, setTelemetry] = useState<KvdTelemetryFrame>(INITIAL_TELEMETRY);

  // Interactive bench / aux inputs
  const [throttleInput, setThrottleInput] = useState<number>(0);
  const [brakeInput, setBrakeInput] = useState<boolean>(false);
  const [headlightOn, setHeadlightOn] = useState<boolean>(false);
  const [brakeLightOverride, setBrakeLightOverride] = useState<boolean>(false);
  const [ridingGear, setRidingGear] = useState<RidingGear>('Street');
  const [loadGradePct, setLoadGradePct] = useState<number>(0);

  // Profiles & Telemetry Logs
  const [cloudProfiles, setCloudProfiles] = useState<RideProfileRecord[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_PROFILES_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [sessions, setSessions] = useState<TelemetrySessionRecord[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_SESSIONS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [operators, setOperators] = useState<ControllerOperatorRecord[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_OPERATORS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [activeOperatorId, setActiveOperatorId] = useState<string | null>(null);

  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordedDurationSec, setRecordedDurationSec] = useState(0);
  const recSamplesRef = useRef<TelemetrySamplePoint[]>([]);
  const recStartRef = useRef<number>(0);
  const recPeaksRef = useRef({
    peakVoltage: 0,
    minVoltage: 999,
    peakCurrentA: 0,
    peakPowerW: 0,
    peakSpeedKmh: 0,
    peakMotorTempC: 0,
    peakCtrlTempC: 0,
    effSum: 0,
    effCount: 0,
    startWh: 0,
    startKm: 0,
  });

  // Protocol Logs
  const [protocolLogs, setProtocolLogs] = useState<ProtocolLogEntry[]>([]);
  const hardwareRef = useRef<HardwareLinkManager>(new HardwareLinkManager());

  // Self-Learning & Adaptive Calibration State
  const [autoLearnEnabled, setAutoLearnEnabled] = useState<boolean>(true);
  const [learningGoal, setLearningGoal] = useState<LearningGoal>('Balanced Street');
  const [learnedState, setLearnedState] = useState<LearnedDrivetrainState>(() =>
    createInitialLearnedState(DEFAULT_KVD_PARAMS),
  );
  const [previousParamsSnapshot, setPreviousParamsSnapshot] = useState<KvdParameters | null>(null);
  const lastAutoTuneSampleRef = useRef<number>(0);

  const appendLog = useCallback(
    (direction: 'TX' | 'RX' | 'SYS', hexPayload: string, summary: string, transportOverride?: 'BLE' | 'USB' | 'SIM') => {
      const transport =
        transportOverride ??
        (connectionMode === 'bluetooth' ? 'BLE' : connectionMode === 'usb_serial' ? 'USB' : 'SIM');
      const now = new Date();
      const timestamp = now.toTimeString().slice(0, 8);
      setProtocolLogs((prev) => [
        {
          id: `${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp,
          direction,
          transport,
          hexPayload,
          summary,
        },
        ...prev.slice(0, 149),
      ]);
    },
    [connectionMode],
  );

  // Sync Dark Mode & Custom Glow CSS Vars
  useEffect(() => {
    const root = document.documentElement;
    if (prefs.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const rgb = hexToRgbTuple(prefs.accentColor);
    root.style.setProperty('--kvd-accent', prefs.accentColor);
    root.style.setProperty('--kvd-accent-rgb', rgb);
    root.style.setProperty('--kvd-glow', `rgba(${rgb}, 0.4)`);
  }, [prefs.darkMode, prefs.accentColor]);

  // Firebase Auth & Real-time Subscriptions
  useEffect(() => {
    let unsubProfiles: (() => void) | null = null;
    let unsubSessions: (() => void) | null = null;
    let unsubOperators: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (u) => {
      setUser(u);
      unsubProfiles?.();
      unsubSessions?.();
      unsubOperators?.();
      if (u) {
        unsubProfiles = subscribeRideProfiles(
          u.uid,
          (items) => setCloudProfiles(items),
          (err) => console.error(err),
        );
        unsubSessions = subscribeTelemetrySessions(
          u.uid,
          (items) => setSessions(items),
          (err) => console.error(err),
        );
        unsubOperators = subscribeOperators(
          u.uid,
          (items) => setOperators(items),
          (err) => console.error(err),
        );
        void loadDashboardPreferences(u.uid).then((cloudPrefs) => {
          if (cloudPrefs) {
            setPrefs((prev) => ({ ...prev, ...cloudPrefs }));
          }
        });
      }
    });

    return () => {
      unsubAuth();
      unsubProfiles?.();
      unsubSessions?.();
      unsubOperators?.();
    };
  }, []);

  // Telemetry Loop (10Hz)
  const simStateRef = useRef({
    params,
    throttleInput,
    brakeInput,
    headlightOn,
    brakeLightOverride,
    ridingGear,
    loadGradePct,
  });

  useEffect(() => {
    simStateRef.current = {
      params,
      throttleInput,
      brakeInput,
      headlightOn,
      brakeLightOverride,
      ridingGear,
      loadGradePct,
    };
  }, [params, throttleInput, brakeInput, headlightOn, brakeLightOverride, ridingGear, loadGradePct]);

  useEffect(() => {
    if (connectionMode !== 'simulator') return;

    const timer = window.setInterval(() => {
      const s = simStateRef.current;
      setTelemetry((prev) =>
        stepSimulatedTelemetry({
          prev,
          params: s.params,
          throttleInputPct: s.throttleInput,
          brakeInput: s.brakeInput,
          headlightOn: s.headlightOn,
          brakeLightOverride: s.brakeLightOverride,
          ridingGear: s.ridingGear,
          loadGradePct: s.loadGradePct,
          dtSec: 0.1,
        }),
      );
    }, 100);

    return () => window.clearInterval(timer);
  }, [connectionMode]);

  // Feed every live telemetry frame into the Adaptive Self-Learning model
  useEffect(() => {
    setLearnedState((prev) => stepAdaptiveLearner(prev, telemetry, params));
  }, [telemetry, params]);

  // Closed-Loop Auto-Tune Trigger every 50 active load samples
  useEffect(() => {
    if (!autoLearnEnabled) return;
    if (
      learnedState.activeLoadSamples > 0 &&
      learnedState.activeLoadSamples - lastAutoTuneSampleRef.current >= 50
    ) {
      lastAutoTuneSampleRef.current = learnedState.activeLoadSamples;
      const { patch, events } = computeClosedLoopStep(learnedState, params, learningGoal);
      if (events.length > 0) {
        setPreviousParamsSnapshot(params);
        setParams((prev) => ({ ...prev, ...patch }));
        setLearnedState((prev) => ({
          ...prev,
          history: [...events, ...prev.history].slice(0, 60),
        }));
        const transport =
          connectionMode === 'bluetooth' ? 'BLE' : connectionMode === 'usb_serial' ? 'USB' : 'SIM';
        events.forEach((ev) => {
          const frame = encodeWriteParamFrame(ev.param, ev.newValue);
          void hardwareRef.current.sendBytes(
            frame,
            transport,
            `Auto-Learn ${ev.param}: ${ev.previousValue} -> ${ev.newValue}`,
            (d, h, s) => appendLog(d, h, s, transport),
          );
        });
      }
    }
  }, [autoLearnEnabled, learnedState, params, learningGoal, connectionMode, appendLog]);

  // Recording sampler
  useEffect(() => {
    if (!isRecording) return;
    const elapsedSec = Math.round((Date.now() - recStartRef.current) / 1000);
    setRecordedDurationSec(elapsedSec);

    const p = recPeaksRef.current;
    p.peakVoltage = Math.max(p.peakVoltage, telemetry.batteryVoltage);
    p.minVoltage = Math.min(p.minVoltage, telemetry.batteryVoltage);
    p.peakCurrentA = Math.max(p.peakCurrentA, Math.abs(telemetry.batteryCurrentA));
    p.peakPowerW = Math.max(p.peakPowerW, Math.abs(telemetry.wattageW));
    p.peakSpeedKmh = Math.max(p.peakSpeedKmh, telemetry.speedKmh);
    p.peakMotorTempC = Math.max(p.peakMotorTempC, telemetry.motorTempC);
    p.peakCtrlTempC = Math.max(p.peakCtrlTempC, telemetry.controllerTempC);
    if (telemetry.efficiencyPct > 0) {
      p.effSum += telemetry.efficiencyPct;
      p.effCount += 1;
    }

    const lastT = recSamplesRef.current[recSamplesRef.current.length - 1]?.t ?? -1;
    if (elapsedSec > lastT && recSamplesRef.current.length < 120) {
      recSamplesRef.current.push({
        t: elapsedSec,
        v: telemetry.batteryVoltage,
        a: telemetry.batteryCurrentA,
        w: telemetry.wattageW,
        spd: telemetry.speedKmh,
        mt: telemetry.motorTempC,
        ct: telemetry.controllerTempC,
        eff: telemetry.efficiencyPct,
      });
    }
  }, [isRecording, telemetry]);

  const handleUpdatePrefs = (patch: Partial<DashboardPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(next));
      if (user) {
        void saveDashboardPreferences(user.uid, next);
      }
      return next;
    });
  };

  const activeOperator = operators.find((o) => o.id === activeOperatorId) ?? null;
  const operatorCanWrite = activeOperator ? activeOperator.canFlashParams : true;

  const handleUpdateParam = <K extends keyof KvdParameters>(key: K, value: KvdParameters[K]) => {
    setParams((prev) => ({ ...prev, [key]: value }));
    if (liveApply && operatorCanWrite && typeof value === 'number') {
      const frame = encodeWriteParamFrame(String(key), value);
      const transport =
        connectionMode === 'bluetooth' ? 'BLE' : connectionMode === 'usb_serial' ? 'USB' : 'SIM';
      void hardwareRef.current.sendBytes(frame, transport, `Live Tune ${String(key)} = ${value}`, (d, h, s) =>
        appendLog(d, h, s, transport),
      );
    }
  };

  const handleFlashAllParams = () => {
    if (!operatorCanWrite) {
      appendLog('SYS', '-- --', `Write blocked: ${activeOperator?.displayName} is set to Read-Only`);
      return;
    }
    const transport =
      connectionMode === 'bluetooth' ? 'BLE' : connectionMode === 'usb_serial' ? 'USB' : 'SIM';
    const actor = activeOperator ? ` (${activeOperator.displayName})` : '';
    const keys: Array<keyof KvdParameters> = [
      'nominalVoltage',
      'maxMotorCurrentPct',
      'maxBatteryCurrentPct',
      'speedLimitKmh',
      'maxRpm',
      'regenBrakePct',
      'backEmfCrossoverRpm',
    ];
    keys.forEach((k) => {
      const val = params[k];
      if (typeof val === 'number') {
        const frame = encodeWriteParamFrame(String(k), val);
        void hardwareRef.current.sendBytes(frame, transport, `Write ${String(k)} = ${val}${actor}`, (d, h, s) =>
          appendLog(d, h, s, transport),
        );
      }
    });
  };

  const handleToggleHeadlight = () => {
    const next = !headlightOn;
    setHeadlightOn(next);
    const frame = encodeAuxControlFrame(next, brakeLightOverride, ridingGear);
    const transport =
      connectionMode === 'bluetooth' ? 'BLE' : connectionMode === 'usb_serial' ? 'USB' : 'SIM';
    void hardwareRef.current.sendBytes(frame, transport, `Headlight ${next ? 'ON' : 'OFF'}`, (d, h, s) =>
      appendLog(d, h, s, transport),
    );
  };

  const handleToggleBrakeLightOverride = () => {
    const next = !brakeLightOverride;
    setBrakeLightOverride(next);
    const frame = encodeAuxControlFrame(headlightOn, next, ridingGear);
    const transport =
      connectionMode === 'bluetooth' ? 'BLE' : connectionMode === 'usb_serial' ? 'USB' : 'SIM';
    void hardwareRef.current.sendBytes(frame, transport, `Brake Lamp ${next ? 'TEST ON' : 'AUTO'}`, (d, h, s) =>
      appendLog(d, h, s, transport),
    );
  };

  const handleChangeGear = (gear: RidingGear) => {
    setRidingGear(gear);
    const frame = encodeAuxControlFrame(headlightOn, brakeLightOverride, gear);
    const transport =
      connectionMode === 'bluetooth' ? 'BLE' : connectionMode === 'usb_serial' ? 'USB' : 'SIM';
    void hardwareRef.current.sendBytes(frame, transport, `Gear Mode -> ${gear}`, (d, h, s) =>
      appendLog(d, h, s, transport),
    );
  };

  const handleToggleRecording = async () => {
    if (!isRecording) {
      recStartRef.current = Date.now();
      recSamplesRef.current = [];
      recPeaksRef.current = {
        peakVoltage: telemetry.batteryVoltage,
        minVoltage: telemetry.batteryVoltage,
        peakCurrentA: Math.abs(telemetry.batteryCurrentA),
        peakPowerW: Math.abs(telemetry.wattageW),
        peakSpeedKmh: telemetry.speedKmh,
        peakMotorTempC: telemetry.motorTempC,
        peakCtrlTempC: telemetry.controllerTempC,
        effSum: telemetry.efficiencyPct > 0 ? telemetry.efficiencyPct : 0,
        effCount: telemetry.efficiencyPct > 0 ? 1 : 0,
        startWh: telemetry.totalEnergyWh,
        startKm: telemetry.tripDistanceKm,
      };
      setRecordedDurationSec(0);
      setIsRecording(true);
      return;
    }

    setIsRecording(false);
    const durationSec = Math.max(1, Math.round((Date.now() - recStartRef.current) / 1000));
    const p = recPeaksRef.current;
    const newSession: TelemetrySessionRecord = {
      id: `run_${Date.now()}`,
      ownerId: user?.uid ?? 'local',
      title: `KVD Run ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      profileName: activeProfileName,
      durationSec,
      distanceKm: Math.max(0, Number((telemetry.tripDistanceKm - p.startKm).toFixed(3))),
      peakVoltage: Number(p.peakVoltage.toFixed(1)),
      minVoltage: Number((p.minVoltage === 999 ? telemetry.batteryVoltage : p.minVoltage).toFixed(1)),
      peakCurrentA: Number(p.peakCurrentA.toFixed(1)),
      peakPowerW: Math.round(p.peakPowerW),
      peakSpeedKmh: Number(p.peakSpeedKmh.toFixed(1)),
      peakMotorTempC: Number(p.peakMotorTempC.toFixed(1)),
      peakCtrlTempC: Number(p.peakCtrlTempC.toFixed(1)),
      avgEfficiencyPct: p.effCount > 0 ? Number((p.effSum / p.effCount).toFixed(1)) : 0,
      totalEnergyWh: Math.max(0, Number((telemetry.totalEnergyWh - p.startWh).toFixed(2))),
      samples: recSamplesRef.current.slice(0, 120),
    };

    if (user) {
      await saveTelemetrySession(user.uid, newSession);
    } else {
      setSessions((prev) => {
        const next = [newSession, ...prev];
        localStorage.setItem(LOCAL_SESSIONS_KEY, JSON.stringify(next));
        return next;
      });
    }
    setActiveTab('logs');
  };

  const handleSaveProfile = async (
    name: string,
    modeTag: ProfileModeTag,
    description: string,
    existingId?: string,
  ) => {
    const id = existingId || `prof_${Date.now()}`;
    const record: RideProfileRecord = {
      id,
      ownerId: user?.uid ?? 'local',
      name,
      modeTag,
      description,
      params,
    };
    setActiveProfileName(name);
    if (user) {
      await saveRideProfile(user.uid, record, Boolean(existingId));
    } else {
      setCloudProfiles((prev) => {
        const next = existingId ? prev.map((p) => (p.id === id ? record : p)) : [record, ...prev];
        localStorage.setItem(LOCAL_PROFILES_KEY, JSON.stringify(next));
        return next;
      });
    }
  };

  const handleDeleteProfile = async (id: string) => {
    if (user) {
      await deleteRideProfile(user.uid, id);
    } else {
      setCloudProfiles((prev) => {
        const next = prev.filter((p) => p.id !== id);
        localStorage.setItem(LOCAL_PROFILES_KEY, JSON.stringify(next));
        return next;
      });
    }
  };

  const handleDeleteSession = async (id: string) => {
    if (user) {
      await deleteTelemetrySession(user.uid, id);
    } else {
      setSessions((prev) => {
        const next = prev.filter((s) => s.id !== id);
        localStorage.setItem(LOCAL_SESSIONS_KEY, JSON.stringify(next));
        return next;
      });
    }
  };

  const handleConnectBluetooth = async () => {
    await hardwareRef.current.disconnect();
    const label = await hardwareRef.current.connectBluetooth(
      (parsed) => setTelemetry((prev) => ({ ...prev, ...parsed, timestamp: Date.now() })),
      (d, h, s) => appendLog(d, h, s, 'BLE'),
      () => {
        setConnectionMode('simulator');
        setDeviceLabel('Bench Simulator');
      },
    );
    setConnectionMode('bluetooth');
    setDeviceLabel(label);
  };

  const handleConnectSerial = async (baudRate: number) => {
    await hardwareRef.current.disconnect();
    const label = await hardwareRef.current.connectSerial(
      baudRate,
      (parsed) => setTelemetry((prev) => ({ ...prev, ...parsed, timestamp: Date.now() })),
      (d, h, s) => appendLog(d, h, s, 'USB'),
      () => {
        setConnectionMode('simulator');
        setDeviceLabel('Bench Simulator');
      },
    );
    setConnectionMode('usb_serial');
    setDeviceLabel(label);
  };

  const handleDisconnect = async () => {
    await hardwareRef.current.disconnect();
    setConnectionMode('simulator');
    setDeviceLabel('Bench Simulator');
    appendLog('SYS', '-- --', 'Hardware link closed; switched to Bench Simulator', 'SIM');
  };

  const handleSendManualHex = async (hexString: string) => {
    const clean = hexString
      .trim()
      .split(/\s+/)
      .map((part) => parseInt(part, 16))
      .filter((n) => !Number.isNaN(n) && n >= 0 && n <= 255);
    if (clean.length === 0) return;
    const bytes = new Uint8Array(clean);
    const transport =
      connectionMode === 'bluetooth' ? 'BLE' : connectionMode === 'usb_serial' ? 'USB' : 'SIM';
    await hardwareRef.current.sendBytes(bytes, transport, 'Manual Diagnostic Frame', (d, h, s) =>
      appendLog(d, h, s, transport),
    );
  };

  const handleSimulateFirmwareFlash = async (fileName: string, sizeBytes: number) => {
    const transport = connectionMode === 'usb_serial' ? 'USB' : 'SIM';
    const headerFrame = new Uint8Array([0xaa, 0x55, (sizeBytes >> 8) & 0xff, sizeBytes & 0xff]);
    await hardwareRef.current.sendBytes(
      headerFrame,
      transport,
      `Flashed ${fileName} (${bytesToHex(headerFrame)})`,
      (d, h, s) => appendLog(d, h, s, transport),
    );
  };

  const handleAuthAction = async () => {
    if (user) {
      await signOutUser();
    } else {
      await signInWithGoogle();
    }
  };

  const handleRunClosedLoopNow = () => {
    const { patch, events } = computeClosedLoopStep(learnedState, params, learningGoal);
    if (events.length === 0) {
      appendLog('SYS', '-- --', `Closed-loop check: current tune already aligned with ${learningGoal}`);
      return;
    }
    setPreviousParamsSnapshot(params);
    setParams((prev) => ({ ...prev, ...patch }));
    setLearnedState((prev) => ({
      ...prev,
      history: [...events, ...prev.history].slice(0, 60),
    }));
    const transport =
      connectionMode === 'bluetooth' ? 'BLE' : connectionMode === 'usb_serial' ? 'USB' : 'SIM';
    events.forEach((ev) => {
      const frame = encodeWriteParamFrame(ev.param, ev.newValue);
      void hardwareRef.current.sendBytes(
        frame,
        transport,
        `Calibrated ${ev.param}: ${ev.previousValue} -> ${ev.newValue}`,
        (d, h, s) => appendLog(d, h, s, transport),
      );
    });
  };

  const handleApplyAiRecommendation = async (
    rec: DeepLearnRecommendation,
    saveAsProfile: boolean,
  ) => {
    setPreviousParamsSnapshot(params);
    const nextParams: KvdParameters = {
      ...params,
      ...rec.parameterPatch,
      throttleCurve:
        Array.isArray(rec.recommendedCurve) && rec.recommendedCurve.length >= 2
          ? rec.recommendedCurve
          : params.throttleCurve,
    };
    setParams(nextParams);
    setActiveProfileName(rec.recommendedProfileName || activeProfileName);

    const stamp = new Date().toTimeString().slice(0, 8);
    const aiEvents = rec.adjustments.map((adj, idx) => ({
      id: `ai-${Date.now()}-${idx}`,
      timestamp: stamp,
      param: adj.param,
      previousValue: adj.previousValue,
      newValue: adj.recommendedValue,
      reason: adj.reason,
      source: 'AI Synthesis' as const,
    }));
    setLearnedState((prev) => ({
      ...prev,
      history: [...aiEvents, ...prev.history].slice(0, 60),
    }));

    if (saveAsProfile) {
      const tagMap: Record<LearningGoal, ProfileModeTag> = {
        'Range & Efficiency': 'Eco',
        'Balanced Street': 'Street',
        'Max Launch Torque': 'Sport',
        'Thermal Endurance': 'Custom',
      };
      const profId = `prof_${Date.now()}`;
      const record: RideProfileRecord = {
        id: profId,
        ownerId: user?.uid ?? 'local',
        name: (rec.recommendedProfileName || 'Learned Tune').slice(0, 48),
        modeTag: tagMap[learningGoal],
        description: rec.summary.slice(0, 180),
        params: nextParams,
      };
      if (user) {
        await saveRideProfile(user.uid, record, false);
      } else {
        setCloudProfiles((prev) => {
          const next = [record, ...prev];
          localStorage.setItem(LOCAL_PROFILES_KEY, JSON.stringify(next));
          return next;
        });
      }
    }
  };

  const handleUndoLastPatch = () => {
    if (!previousParamsSnapshot) return;
    setParams(previousParamsSnapshot);
    setPreviousParamsSnapshot(null);
    appendLog('SYS', '-- --', 'Reverted controller parameters to pre-adaptation snapshot');
  };

  const handleAddOperator = async (
    op: Omit<ControllerOperatorRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => {
    const id = `op_${Date.now()}`;
    const record: ControllerOperatorRecord = {
      id,
      ownerId: user?.uid ?? 'local',
      ...op,
    };
    if (user) {
      await saveOperator(user.uid, record, false);
    } else {
      setOperators((prev) => {
        const next = [record, ...prev];
        localStorage.setItem(LOCAL_OPERATORS_KEY, JSON.stringify(next));
        return next;
      });
    }
    setActiveOperatorId(id);
  };

  const handleToggleOperatorFlash = async (op: ControllerOperatorRecord) => {
    const updated: ControllerOperatorRecord = {
      ...op,
      canFlashParams: !op.canFlashParams,
    };
    if (user) {
      await saveOperator(user.uid, updated, true);
    } else {
      setOperators((prev) => {
        const next = prev.map((item) => (item.id === op.id ? updated : item));
        localStorage.setItem(LOCAL_OPERATORS_KEY, JSON.stringify(next));
        return next;
      });
    }
  };

  const handleDeleteOperator = async (id: string) => {
    if (activeOperatorId === id) setActiveOperatorId(null);
    if (user) {
      await deleteOperator(user.uid, id);
    } else {
      setOperators((prev) => {
        const next = prev.filter((o) => o.id !== id);
        localStorage.setItem(LOCAL_OPERATORS_KEY, JSON.stringify(next));
        return next;
      });
    }
  };

  const handleRunAutoId = async () => {
    const transport =
      connectionMode === 'bluetooth' ? 'BLE' : connectionMode === 'usb_serial' ? 'USB' : 'SIM';
    await hardwareRef.current.sendBytes(
      encodeAutoIdentificationFrame(170),
      transport,
      'Kelly KVD Hall Auto-Identification Start (Angle 170)',
      (d, h, s) => appendLog(d, h, s, transport),
    );
    await new Promise((r) => setTimeout(r, 1500));
    await hardwareRef.current.sendBytes(
      encodeAutoIdentificationFrame(85),
      transport,
      'Kelly KVD Hall Sequence Locked (Angle 85)',
      (d, h, s) => appendLog(d, h, s, transport),
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#07090E] dark:text-slate-100 kvd-carbon-grid">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800/90 dark:bg-[#07090E]/95">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          {/* Zone 1: Single-element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-white"
          >
            Jaguar KVD
          </button>

          {/* Zone 2: Clean single-line navigation links */}
          <nav className="flex items-center gap-5 overflow-x-auto text-sm font-medium text-slate-600 dark:text-slate-400">
            {(
              [
                { id: 'dashboard', label: 'Dashboard' },
                { id: 'tuning', label: 'Tuning' },
                { id: 'learn', label: 'Self-Learn' },
                { id: 'logs', label: 'Ride Logs' },
                { id: 'hardware', label: 'Bluetooth & USB' },
              ] as Array<{ id: NavTab; label: string }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors ${
                  activeTab === item.id
                    ? 'kvd-accent-border font-semibold text-slate-900 dark:text-white'
                    : 'border-transparent hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <button
            type="button"
            onClick={() => void handleAuthAction()}
            className="whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white"
          >
            {user ? `Sync: ${user.displayName?.split(' ')[0] || 'Cloud'}` : 'Cloud Sign In'}
          </button>
        </div>
      </header>

      {/* Main Viewport */}
      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">
        {activeTab === 'dashboard' && (
          <DashboardView
            telemetry={telemetry}
            params={params}
            prefs={prefs}
            connectionMode={connectionMode}
            deviceLabel={deviceLabel}
            isRecording={isRecording}
            recordedDurationSec={recordedDurationSec}
            throttleInput={throttleInput}
            brakeInput={brakeInput}
            brakeLightOverride={brakeLightOverride}
            loadGradePct={loadGradePct}
            onUpdatePrefs={handleUpdatePrefs}
            onToggleHeadlight={handleToggleHeadlight}
            onToggleBrakeLightOverride={handleToggleBrakeLightOverride}
            onChangeGear={handleChangeGear}
            onThrottleChange={setThrottleInput}
            onBrakeChange={setBrakeInput}
            onGradeChange={setLoadGradePct}
            onToggleRecording={() => void handleToggleRecording()}
          />
        )}

        {activeTab === 'tuning' && (
          <div className="space-y-5">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setTuningSubTab('matrix')}
                className={`whitespace-nowrap rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
                  tuningSubTab === 'matrix'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Parameter Matrix & Profiles
              </button>
              <button
                type="button"
                onClick={() => setTuningSubTab('curves')}
                className={`whitespace-nowrap rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
                  tuningSubTab === 'curves'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Acceleration Curves & Sensorless
              </button>
              <button
                type="button"
                onClick={() => setTuningSubTab('users')}
                className={`whitespace-nowrap rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
                  tuningSubTab === 'users'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                KVD User Program & Add User
              </button>
            </div>

            {tuningSubTab === 'matrix' && (
              <TuningView
                params={params}
                activeProfileName={activeProfileName}
                liveApply={liveApply}
                cloudProfiles={cloudProfiles}
                isSignedIn={Boolean(user)}
                onToggleLiveApply={() => setLiveApply((v) => !v)}
                onUpdateParam={handleUpdateParam}
                onLoadProfile={(name, nextParams) => {
                  setActiveProfileName(name);
                  setParams(nextParams);
                }}
                onSaveProfile={handleSaveProfile}
                onDeleteProfile={handleDeleteProfile}
                onFlashAllParams={handleFlashAllParams}
              />
            )}
            {tuningSubTab === 'curves' && (
              <CurveAndSensorlessView
                params={params}
                telemetry={telemetry}
                accentColor={prefs.accentColor}
                onUpdateParam={handleUpdateParam}
              />
            )}
            {tuningSubTab === 'users' && (
              <KvdUserProgramView
                operators={operators}
                activeOperatorId={activeOperatorId}
                params={params}
                isSignedIn={Boolean(user)}
                onSelectOperator={setActiveOperatorId}
                onAddOperator={handleAddOperator}
                onToggleOperatorFlash={handleToggleOperatorFlash}
                onDeleteOperator={handleDeleteOperator}
                onRunAutoId={handleRunAutoId}
              />
            )}
          </div>
        )}

        {activeTab === 'learn' && (
          <SelfLearningView
            params={params}
            learned={learnedState}
            autoLearnEnabled={autoLearnEnabled}
            learningGoal={learningGoal}
            sessions={sessions}
            canUndo={Boolean(previousParamsSnapshot)}
            accentColor={prefs.accentColor}
            onToggleAutoLearn={() => setAutoLearnEnabled((v) => !v)}
            onChangeGoal={setLearningGoal}
            onRunClosedLoopNow={handleRunClosedLoopNow}
            onApplyRecommendation={handleApplyAiRecommendation}
            onUndoLastPatch={handleUndoLastPatch}
            onResetLearnedModel={() => {
              lastAutoTuneSampleRef.current = 0;
              setLearnedState(createInitialLearnedState(params));
            }}
          />
        )}

        {activeTab === 'logs' && (
          <AnalyticsView
            sessions={sessions}
            unitSystem={prefs.unitSystem}
            accentColor={prefs.accentColor}
            isSignedIn={Boolean(user)}
            userEmail={user?.email ?? null}
            onSignIn={() => void handleAuthAction()}
            onDeleteSession={handleDeleteSession}
          />
        )}

        {activeTab === 'hardware' && (
          <ConnectivityView
            connectionMode={connectionMode}
            deviceLabel={deviceLabel}
            logs={protocolLogs}
            onConnectBluetooth={handleConnectBluetooth}
            onConnectSerial={handleConnectSerial}
            onDisconnect={handleDisconnect}
            onSendManualHex={handleSendManualHex}
            onClearLogs={() => setProtocolLogs([])}
            onSimulateFirmwareFlash={handleSimulateFirmwareFlash}
          />
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
