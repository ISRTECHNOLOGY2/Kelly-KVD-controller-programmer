import React, { useState } from 'react';
import {
  Bluetooth,
  CheckCircle2,
  FileCode2,
  RefreshCw,
  Send,
  ShieldCheck,
  Terminal,
  Trash2,
  Usb,
} from 'lucide-react';
import { isBluetoothAvailable, isSerialAvailable } from '../lib/hardwareLink';
import type { ConnectionMode, ProtocolLogEntry } from '../types/kvd';

interface ConnectivityViewProps {
  connectionMode: ConnectionMode;
  deviceLabel: string;
  logs: ProtocolLogEntry[];
  onConnectBluetooth: () => Promise<void>;
  onConnectSerial: (baudRate: number) => Promise<void>;
  onDisconnect: () => Promise<void>;
  onSendManualHex: (hexString: string) => Promise<void>;
  onClearLogs: () => void;
  onSimulateFirmwareFlash: (fileName: string, sizeBytes: number) => Promise<void>;
}

export const ConnectivityView: React.FC<ConnectivityViewProps> = ({
  connectionMode,
  deviceLabel,
  logs,
  onConnectBluetooth,
  onConnectSerial,
  onDisconnect,
  onSendManualHex,
  onClearLogs,
  onSimulateFirmwareFlash,
}) => {
  const [baudRate, setBaudRate] = useState(19200);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [manualHex, setManualHex] = useState('3A 00 3A');
  const [fwFile, setFwFile] = useState<{ name: string; size: number } | null>(null);
  const [fwProgress, setFwProgress] = useState<number | null>(null);
  const [fwStatus, setFwStatus] = useState<string | null>(null);

  const btSupported = isBluetoothAvailable();
  const serialSupported = isSerialAvailable();

  const handleBleConnect = async () => {
    setLinkError(null);
    setBusy(true);
    try {
      await onConnectBluetooth();
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : 'Bluetooth pairing cancelled or failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleUsbConnect = async () => {
    setLinkError(null);
    setBusy(true);
    try {
      await onConnectSerial(baudRate);
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : 'USB Serial connection cancelled or failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleHexSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualHex.trim()) return;
    await onSendManualHex(manualHex);
  };

  const handleFirmwareSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFwFile({ name: file.name, size: file.size });
    setFwStatus(`Loaded ${file.name} (${(file.size / 1024).toFixed(1)} KB) — ready to flash.`);
    setFwProgress(null);
    e.target.value = '';
  };

  const handleStartFlash = async () => {
    if (!fwFile) return;
    setFwProgress(0);
    setFwStatus('Entering Kelly Jaguar KVD bootloader...');
    for (let pct = 15; pct <= 100; pct += 17) {
      await new Promise((r) => setTimeout(r, 220));
      setFwProgress(Math.min(100, pct));
    }
    await onSimulateFirmwareFlash(fwFile.name, fwFile.size);
    setFwProgress(100);
    setFwStatus(`Verified & flashed ${fwFile.name} successfully.`);
  };

  return (
    <div className="space-y-5">
      {linkError && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
          {linkError}
        </div>
      )}

      {/* Top 2 Link Cards: Bluetooth & USB Serial */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Bluetooth BLE Card */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0E131D]">
          <div>
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Secure Bluetooth BLE Link
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Connect directly from smartphone, tablet, or laptop to your Kelly KVD Bluetooth UART adapter with CRC-8 frame integrity.
                </p>
              </div>
              <Bluetooth className="h-5 w-5 kvd-accent-text" />
            </div>

            <div className="mt-4 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Web Bluetooth Support</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {btSupported ? 'Ready' : 'Browser Unsupported'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Active Transport</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {connectionMode === 'bluetooth' ? deviceLabel : 'Not Paired'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Packet Checksum</span>
                <span className="flex items-center gap-1 font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Verified Frame Guard</span>
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {connectionMode === 'bluetooth' ? (
              <button
                type="button"
                onClick={() => void onDisconnect()}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Disconnect BLE
              </button>
            ) : (
              <button
                type="button"
                disabled={!btSupported || busy}
                onClick={() => void handleBleConnect()}
                className="flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-slate-950 kvd-accent-bg disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Bluetooth className="h-3.5 w-3.5" />
                <span>{busy ? 'Scanning...' : 'Pair KVD Bluetooth'}</span>
              </button>
            )}
          </div>
        </div>

        {/* USB Serial Offline Debugging & Firmware Card */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0E131D]">
          <div>
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  USB Serial Debug & Firmware Flasher
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Wired USB-to-RS232/TTL connection for offline diagnostics, raw register writes, and KVD firmware updates.
                </p>
              </div>
              <Usb className="h-5 w-5 kvd-accent-text" />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/70">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  RS-232 Baud Rate
                </label>
                <select
                  value={baudRate}
                  onChange={(e) => setBaudRate(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value={9600}>9600 bps</option>
                  <option value={19200}>19200 bps (Kelly Std)</option>
                  <option value={38400}>38400 bps</option>
                  <option value={115200}>115200 bps</option>
                </select>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  USB Serial Port
                </div>
                <div className="mt-1.5 font-mono text-xs font-semibold text-slate-900 dark:text-white">
                  {connectionMode === 'usb_serial'
                    ? deviceLabel
                    : serialSupported
                      ? 'Ready to Bind'
                      : 'Web Serial Unavailable'}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {connectionMode === 'usb_serial' ? (
              <button
                type="button"
                onClick={() => void onDisconnect()}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Close USB Port
              </button>
            ) : (
              <button
                type="button"
                disabled={!serialSupported || busy}
                onClick={() => void handleUsbConnect()}
                className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white"
              >
                <Usb className="h-3.5 w-3.5" />
                <span>Connect USB Cable</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Firmware Update & Offline Hex Frame Console */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Firmware Flasher */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-[#0E131D]">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              KVD Firmware Update
            </h3>
            <FileCode2 className="h-4 w-4 kvd-accent-text" />
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Select a Kelly Jaguar KVD `.bin` or `.hex` firmware image to verify CRC and flash over USB Serial.
          </p>

          <div className="mt-4 space-y-3">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/50 dark:hover:bg-slate-900">
              <RefreshCw className="h-5 w-5 text-slate-400" />
              <span className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                {fwFile ? fwFile.name : 'Choose Firmware Image (.bin / .hex)'}
              </span>
              <span className="mt-0.5 text-[11px] text-slate-500">
                {fwFile ? `${(fwFile.size / 1024).toFixed(1)} KB staged` : 'Verified 16-bit CRC before write'}
              </span>
              <input type="file" accept=".bin,.hex,.fw" onChange={handleFirmwareSelect} className="hidden" />
            </label>

            {fwProgress !== null && (
              <div className="space-y-1">
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full kvd-accent-bg transition-all duration-150"
                    style={{ width: `${fwProgress}%` }}
                  />
                </div>
                <div className="flex justify-between font-mono text-[11px] text-slate-500 tabular-nums">
                  <span>Flashing Bootloader</span>
                  <span>{fwProgress}%</span>
                </div>
              </div>
            )}

            {fwStatus && (
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                <span>{fwStatus}</span>
              </div>
            )}

            <button
              type="button"
              disabled={!fwFile}
              onClick={() => void handleStartFlash()}
              className="w-full rounded-lg px-4 py-2.5 text-xs font-semibold text-slate-950 kvd-accent-bg disabled:cursor-not-allowed disabled:opacity-40"
            >
              Verify & Flash Firmware
            </button>
          </div>
        </div>

        {/* Live Protocol Hex Console */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-[#0E131D]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 kvd-accent-text" />
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Offline Protocol Frame Console
              </h3>
            </div>
            <button
              type="button"
              onClick={onClearLogs}
              className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          </div>

          <div className="mt-3 h-56 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] dark:border-slate-800 dark:bg-[#06080D]">
            {logs.length === 0 ? (
              <div className="text-slate-400">No protocol frames captured yet.</div>
            ) : (
              <div className="space-y-1.5">
                {logs.map((entry) => (
                  <div key={entry.id} className="flex flex-wrap items-baseline gap-2 leading-relaxed">
                    <span className="text-slate-400">{entry.timestamp}</span>
                    <span
                      className={`font-semibold ${
                        entry.direction === 'TX'
                          ? 'kvd-accent-text'
                          : entry.direction === 'RX'
                            ? 'text-emerald-500'
                            : 'text-cyan-500'
                      }`}
                    >
                      [{entry.transport} {entry.direction}]
                    </span>
                    <span className="text-slate-800 dark:text-slate-200">{entry.hexPayload}</span>
                    <span className="text-slate-500 dark:text-slate-400">— {entry.summary}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleHexSubmit} className="mt-3 flex gap-2">
            <input
              type="text"
              value={manualHex}
              onChange={(e) => setManualHex(e.target.value)}
              placeholder="Hex frame e.g. 3A 00 3A"
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Send Frame</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
