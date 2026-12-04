import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  ControllerOperatorRecord,
  DashboardPreferences,
  KvdParameters,
  RideProfileRecord,
  TelemetrySessionRecord,
} from '../types/kvd';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await firebaseSignOut(auth);
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function sanitizeParams(p: KvdParameters): KvdParameters {
  const curve = (p.throttleCurve || [])
    .slice(0, 11)
    .map((pt) => ({
      throttlePct: Math.round(clamp(pt.throttlePct, 0, 100)),
      outputPct: Math.round(clamp(pt.outputPct, 0, 100)),
    }));
  if (curve.length < 2) {
    curve.push({ throttlePct: 0, outputPct: 0 }, { throttlePct: 100, outputPct: 100 });
  }
  return {
    ...p,
    polePairs: Math.round(clamp(p.polePairs, 1, 64)),
    nominalVoltage: Math.round(clamp(p.nominalVoltage, 48, 72)),
    maxMotorCurrentPct: clamp(p.maxMotorCurrentPct, 10, 100),
    maxBatteryCurrentPct: clamp(p.maxBatteryCurrentPct, 10, 100),
    maxRpm: Math.round(clamp(p.maxRpm, 500, 25000)),
    speedLimitKmh: clamp(p.speedLimitKmh, 10, 220),
    throttleCurve: curve,
  };
}

function formatTs(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export function subscribeRideProfiles(
  uid: string,
  onData: (profiles: RideProfileRecord[]) => void,
  onError: (err: Error) => void,
): () => void {
  const path = `users/${uid}/profiles`;
  const q = query(collection(db, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: RideProfileRecord[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId ?? uid),
            name: String(data.name ?? 'Untitled'),
            modeTag: data.modeTag ?? 'Custom',
            description: String(data.description ?? ''),
            params: data.params as KvdParameters,
            createdAt: formatTs(data.createdAt),
            updatedAt: formatTs(data.updatedAt),
          };
        })
        .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    },
  );
}

export async function saveRideProfile(
  uid: string,
  profile: Omit<RideProfileRecord, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isExisting: boolean,
): Promise<void> {
  const profileId = sanitizeId(profile.id);
  const path = `users/${uid}/profiles/${profileId}`;
  const ref = doc(db, `users/${uid}/profiles`, profileId);
  const safeName = profile.name.trim().slice(0, 48) || 'Custom Tune';
  const safeDesc = profile.description.trim().slice(0, 180);
  const safeParams = sanitizeParams(profile.params);

  try {
    if (isExisting) {
      await setDoc(
        ref,
        {
          name: safeName,
          modeTag: profile.modeTag,
          description: safeDesc,
          params: safeParams,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } else {
      await setDoc(ref, {
        ownerId: uid,
        name: safeName,
        modeTag: profile.modeTag,
        description: safeDesc,
        params: safeParams,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteRideProfile(uid: string, profileId: string): Promise<void> {
  const safeId = sanitizeId(profileId);
  const path = `users/${uid}/profiles/${safeId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/profiles`, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeTelemetrySessions(
  uid: string,
  onData: (sessions: TelemetrySessionRecord[]) => void,
  onError: (err: Error) => void,
): () => void {
  const path = `users/${uid}/sessions`;
  const q = query(collection(db, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: TelemetrySessionRecord[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId ?? uid),
            title: String(data.title ?? 'Telemetry Run'),
            profileName: String(data.profileName ?? 'Default'),
            durationSec: Number(data.durationSec ?? 0),
            distanceKm: Number(data.distanceKm ?? 0),
            peakVoltage: Number(data.peakVoltage ?? 0),
            minVoltage: Number(data.minVoltage ?? 0),
            peakCurrentA: Number(data.peakCurrentA ?? 0),
            peakPowerW: Number(data.peakPowerW ?? 0),
            peakSpeedKmh: Number(data.peakSpeedKmh ?? 0),
            peakMotorTempC: Number(data.peakMotorTempC ?? 0),
            peakCtrlTempC: Number(data.peakCtrlTempC ?? 0),
            avgEfficiencyPct: Number(data.avgEfficiencyPct ?? 0),
            totalEnergyWh: Number(data.totalEnergyWh ?? 0),
            samples: Array.isArray(data.samples) ? data.samples : [],
            createdAt: formatTs(data.createdAt),
          };
        })
        .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    },
  );
}

export async function saveTelemetrySession(
  uid: string,
  session: Omit<TelemetrySessionRecord, 'ownerId' | 'createdAt'>,
): Promise<void> {
  const sessionId = sanitizeId(session.id);
  const path = `users/${uid}/sessions/${sessionId}`;
  const ref = doc(db, `users/${uid}/sessions`, sessionId);
  const boundedSamples = session.samples.slice(0, 120).map((s) => ({
    t: Math.round(clamp(s.t, 0, 86400)),
    v: Number(clamp(s.v, 0, 200).toFixed(1)),
    a: Number(clamp(s.a, -500, 1000).toFixed(1)),
    w: Math.round(clamp(s.w, -50000, 120000)),
    spd: Number(clamp(s.spd, 0, 300).toFixed(1)),
    mt: Number(clamp(s.mt, -40, 250).toFixed(1)),
    ct: Number(clamp(s.ct, -40, 200).toFixed(1)),
    eff: Number(clamp(s.eff, 0, 100).toFixed(1)),
  }));

  try {
    await setDoc(ref, {
      ownerId: uid,
      title: session.title.trim().slice(0, 64) || 'Telemetry Run',
      profileName: session.profileName.trim().slice(0, 48) || 'Custom',
      durationSec: Number(clamp(session.durationSec, 0, 86400).toFixed(1)),
      distanceKm: Number(clamp(session.distanceKm, 0, 5000).toFixed(3)),
      peakVoltage: Number(clamp(session.peakVoltage, 0, 200).toFixed(2)),
      minVoltage: Number(clamp(session.minVoltage, 0, 200).toFixed(2)),
      peakCurrentA: Number(clamp(session.peakCurrentA, 0, 1000).toFixed(1)),
      peakPowerW: Math.round(clamp(session.peakPowerW, 0, 120000)),
      peakSpeedKmh: Number(clamp(session.peakSpeedKmh, 0, 300).toFixed(1)),
      peakMotorTempC: Number(clamp(session.peakMotorTempC, -40, 250).toFixed(1)),
      peakCtrlTempC: Number(clamp(session.peakCtrlTempC, -40, 200).toFixed(1)),
      avgEfficiencyPct: Number(clamp(session.avgEfficiencyPct, 0, 100).toFixed(1)),
      totalEnergyWh: Number(clamp(session.totalEnergyWh, 0, 100000).toFixed(2)),
      samples: boundedSamples,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteTelemetrySession(uid: string, sessionId: string): Promise<void> {
  const safeId = sanitizeId(sessionId);
  const path = `users/${uid}/sessions/${safeId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/sessions`, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadDashboardPreferences(uid: string): Promise<DashboardPreferences | null> {
  const path = `users/${uid}/preferences/dashboard`;
  try {
    const snap = await getDoc(doc(db, `users/${uid}/preferences`, 'dashboard'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      gaugeStyle: d.gaugeStyle,
      accentColor: d.accentColor,
      darkMode: Boolean(d.darkMode),
      unitSystem: d.unitSystem,
      visibleWidgets: Array.isArray(d.visibleWidgets) ? d.visibleWidgets : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveDashboardPreferences(
  uid: string,
  prefs: DashboardPreferences,
): Promise<void> {
  const path = `users/${uid}/preferences/dashboard`;
  const ref = doc(db, `users/${uid}/preferences`, 'dashboard');
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(prefs.accentColor) ? prefs.accentColor : '#f59e0b';
  const safeWidgets = prefs.visibleWidgets.slice(0, 12);
  if (safeWidgets.length === 0) safeWidgets.push('speed');

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await setDoc(
        ref,
        {
          gaugeStyle: prefs.gaugeStyle,
          accentColor: safeAccent,
          darkMode: prefs.darkMode,
          unitSystem: prefs.unitSystem,
          visibleWidgets: safeWidgets,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } else {
      await setDoc(ref, {
        ownerId: uid,
        gaugeStyle: prefs.gaugeStyle,
        accentColor: safeAccent,
        darkMode: prefs.darkMode,
        unitSystem: prefs.unitSystem,
        visibleWidgets: safeWidgets,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeOperators(
  uid: string,
  onData: (operators: ControllerOperatorRecord[]) => void,
  onError: (err: Error) => void,
): () => void {
  const path = `users/${uid}/operators`;
  const q = query(collection(db, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: ControllerOperatorRecord[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId ?? uid),
            displayName: String(data.displayName ?? 'Operator'),
            role: data.role ?? 'Rider',
            vehicleLabel: String(data.vehicleLabel ?? ''),
            kvdModel: String(data.kvdModel ?? 'KVD72300'),
            canFlashParams: Boolean(data.canFlashParams),
            createdAt: formatTs(data.createdAt),
            updatedAt: formatTs(data.updatedAt),
          };
        })
        .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    },
  );
}

export async function saveOperator(
  uid: string,
  operator: Omit<ControllerOperatorRecord, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isExisting: boolean,
): Promise<void> {
  const operatorId = sanitizeId(operator.id);
  const path = `users/${uid}/operators/${operatorId}`;
  const ref = doc(db, `users/${uid}/operators`, operatorId);
  const safeName = operator.displayName.trim().slice(0, 48) || 'Operator';
  const safeVehicle = operator.vehicleLabel.trim().slice(0, 64);
  const safeModel = operator.kvdModel.trim().slice(0, 32) || 'KVD72300';

  try {
    if (isExisting) {
      await setDoc(
        ref,
        {
          displayName: safeName,
          role: operator.role,
          vehicleLabel: safeVehicle,
          kvdModel: safeModel,
          canFlashParams: Boolean(operator.canFlashParams),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } else {
      await setDoc(ref, {
        ownerId: uid,
        displayName: safeName,
        role: operator.role,
        vehicleLabel: safeVehicle,
        kvdModel: safeModel,
        canFlashParams: Boolean(operator.canFlashParams),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteOperator(uid: string, operatorId: string): Promise<void> {
  const safeId = sanitizeId(operatorId);
  const path = `users/${uid}/operators/${safeId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/operators`, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

