import React, { useState } from 'react';
import {
  AlertCircle,
  Cable,
  CheckCircle2,
  Cpu,
  Lock,
  Play,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { KELLY_KVD_FAULT_CODES } from '../lib/kvdProtocol';
import type {
  ControllerOperatorRecord,
  KvdParameters,
  OperatorRole,
} from '../types/kvd';

interface KvdUserProgramViewProps {
  operators: ControllerOperatorRecord[];
  activeOperatorId: string | null;
  params: KvdParameters;
  isSignedIn: boolean;
  onSelectOperator: (id: string | null) => void;
  onAddOperator: (op: Omit<ControllerOperatorRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onToggleOperatorFlash: (op: ControllerOperatorRecord) => Promise<void>;
  onDeleteOperator: (id: string) => Promise<void>;
  onRunAutoId: () => Promise<void>;
}

const KVD_MODELS = ['KVD48200', 'KVD48300', 'KVD60300', 'KVD72300', 'KVD72400', 'KVD72600'];

export const KvdUserProgramView: React.FC<KvdUserProgramViewProps> = ({
  operators,
  activeOperatorId,
  params,
  isSignedIn,
  onSelectOperator,
  onAddOperator,
  onToggleOperatorFlash,
  onDeleteOperator,
  onRunAutoId,
}) => {
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<OperatorRole>('Lead Tuner');
  const [vehicleLabel, setVehicleLabel] = useState('');
  const [kvdModel, setKvdModel] = useState('KVD72300');
  const [canFlashParams, setCanFlashParams] = useState(true);
  const [saving, setSaving] = useState(false);

  const [wheelCleared, setWheelCleared] = useState(false);
  const [autoIdStatus, setAutoIdStatus] = useState<'idle' | 'running' | 'locked'>('idle');
  const [faultFilter, setFaultFilter] = useState('');

  const activeOperator = operators.find((o) => o.id === activeOperatorId) ?? null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSaving(true);
    try {
      await onAddOperator({
        displayName: displayName.trim(),
        role,
        vehicleLabel: vehicleLabel.trim() || `${params.nominalVoltage}V Build`,
        kvdModel,
        canFlashParams,
      });
      setDisplayName('');
      setVehicleLabel('');
    } finally {
      setSaving(false);
    }
  };

  const handleAutoId = async () => {
    if (!wheelCleared) return;
    setAutoIdStatus('running');
    await onRunAutoId();
    setAutoIdStatus('locked');
  };

  const filteredFaults = KELLY_KVD_FAULT_CODES.filter((f) => {
    if (!faultFilter.trim()) return true;
    const q = faultFilter.toLowerCase();
    return (
      f.blinkCode.includes(q) ||
      f.hexCode.toLowerCase().includes(q) ||
      f.title.toLowerCase().includes(q) ||
      f.cause.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      {/* Top Split: Add User & Operator Roster / Motor Hall Auto-Identification */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left 7 Cols: Add User & Authorized Programmers */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-[#0E131D]">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Kelly KVD Programmer Users & Access
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Add technicians or riders to track controller edits, assign KVD hardware models, and control write permissions{' '}
                {isSignedIn ? '(Cloud Synced)' : '(Local)'}.
              </p>
            </div>
            <UserCheck className="h-5 w-5 kvd-accent-text" />
          </div>

          {/* Add User Form */}
          <form
            onSubmit={handleSubmit}
            className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60"
          >
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <UserPlus className="h-4 w-4 kvd-accent-text" />
              <span>Add User for KVD Programming</span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                maxLength={48}
                placeholder="User name (e.g. Alex / Shop Tech)"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <select
                value={role}
                onChange={(e) => {
                  const nextRole = e.target.value as OperatorRole;
                  setRole(nextRole);
                  setCanFlashParams(nextRole !== 'Rider');
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="Lead Tuner">Lead Tuner (Full Write & Flash)</option>
                <option value="Shop Tech">Shop Tech (Tune & Calibrate)</option>
                <option value="Rider">Rider (Read-Only / Mode Switch)</option>
              </select>
              <input
                type="text"
                maxLength={64}
                placeholder="Vehicle / Build (e.g. 72V Street Rod)"
                value={vehicleLabel}
                onChange={(e) => setVehicleLabel(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <select
                value={kvdModel}
                onChange={(e) => setKvdModel(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {KVD_MODELS.map((m) => (
                  <option key={m} value={m}>
                    Kelly {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={canFlashParams}
                  onChange={(e) => setCanFlashParams(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                <span>Allow Writing Parameters & Firmware Flashing</span>
              </label>

              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-slate-950 kvd-accent-bg disabled:opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>{saving ? 'Adding...' : 'Add User'}</span>
              </button>
            </div>
          </form>

          {/* Active Operator Banner */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/40">
            <span className="text-slate-600 dark:text-slate-400">
              Active Session Operator:{' '}
              <strong className="text-slate-900 dark:text-white">
                {activeOperator ? `${activeOperator.displayName} (${activeOperator.role})` : 'Owner Default (Full Access)'}
              </strong>
            </span>
            {activeOperator && (
              <button
                type="button"
                onClick={() => onSelectOperator(null)}
                className="font-medium text-slate-500 underline hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                Switch to Owner
              </button>
            )}
          </div>

          {/* Operator Roster */}
          <div className="mt-4 space-y-2">
            {operators.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                No additional programmer users added yet. Use the form above to add a tuner, shop tech, or rider.
              </div>
            ) : (
              operators.map((op) => {
                const isSelected = op.id === activeOperatorId;
                return (
                  <div
                    key={op.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 transition-colors ${
                      isSelected
                        ? 'border-amber-500/60 bg-amber-500/5'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectOperator(isSelected ? null : op.id)}
                      className="flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {op.displayName}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          · {op.role} · {op.kvdModel}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {op.vehicleLabel} · {op.canFlashParams ? 'Write & Flash Enabled' : 'Read-Only Mode'}
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void onToggleOperatorFlash(op)}
                        title={op.canFlashParams ? 'Lock write access' : 'Grant write access'}
                        className={`flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                          op.canFlashParams
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400'
                        }`}
                      >
                        {op.canFlashParams ? <Shield className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                        <span>{op.canFlashParams ? 'Write OK' : 'Read Only'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteOperator(op.id)}
                        aria-label={`Remove ${op.displayName}`}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right 5 Cols: Kelly Official KVD Auto-ID & SM-4P Wiring */}
        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0E131D]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  KVD Motor Hall Auto-Identification
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Replaces Kelly User Program Identification Angle (170 → 85) test to sync Hall phase sequence.
                </p>
              </div>
              <Cpu className="h-5 w-5 shrink-0 kvd-accent-text" />
            </div>

            <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
              Official Kelly KVD hardware uses Hall-effect sensors for trapezoidal commutation. Note: if running a Hall-free motor, use the Acceleration Curves & Sensorless tab or a Back-EMF Hall bridge.
            </div>

            <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={wheelCleared}
                onChange={(e) => setWheelCleared(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300"
              />
              <span>
                Drive wheel is safely lifted off the ground, free of load, and clear of chains/obstacles.
              </span>
            </label>

            <div className="mt-4 flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={!wheelCleared || autoIdStatus === 'running'}
                onClick={() => void handleAutoId()}
                className="flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-slate-950 kvd-accent-bg disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>
                  {autoIdStatus === 'running'
                    ? 'Identifying Hall Sequence (170)...'
                    : 'Run Hall Auto-ID'}
                </span>
              </button>

              {autoIdStatus === 'locked' && (
                <span className="flex items-center gap-1 font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Locked (Angle 85)</span>
                </span>
              )}
            </div>
          </div>

          {/* SM-4P 4-Pin Communication Port Reference */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0E131D]">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Kelly KVD SM-4P Port Pinout
              </h3>
              <Cable className="h-4 w-4 kvd-accent-text" />
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              4-pin programming connector for USB-to-RS232 cable or Bluetooth UART module (19200 bps 8N1).
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="text-slate-400">PIN 1 · TXD</div>
                <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">Controller TX</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="text-slate-400">PIN 2 · RXD</div>
                <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">Controller RX</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="text-slate-400">PIN 3 · VCC</div>
                <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">+5V Logic Supply</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="text-slate-400">PIN 4 · GND</div>
                <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">Signal Ground</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Kelly KVD LED Blink & Fault Code Decoder */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0E131D]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 kvd-accent-text" />
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Kelly KVD LED Blink & Fault Code Decoder
            </h3>
          </div>
          <input
            type="text"
            placeholder="Filter blink code (e.g. 1-4) or fault..."
            value={faultFilter}
            onChange={(e) => setFaultFilter(e.target.value)}
            className="w-64 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2 pr-4 font-semibold">LED Blink</th>
                <th className="py-2 pr-4 font-semibold">Hex</th>
                <th className="py-2 pr-4 font-semibold">Fault</th>
                <th className="py-2 pr-4 font-semibold">Cause</th>
                <th className="py-2 font-semibold">Recommended Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredFaults.map((item) => (
                <tr key={item.blinkCode} className="align-top">
                  <td className="py-2.5 pr-4 font-mono font-bold kvd-accent-text whitespace-nowrap">
                    {item.blinkCode}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-slate-500 whitespace-nowrap">
                    {item.hexCode}
                  </td>
                  <td className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                    {item.title}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-300">{item.cause}</td>
                  <td className="py-2.5 text-slate-600 dark:text-slate-300">{item.remedy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
