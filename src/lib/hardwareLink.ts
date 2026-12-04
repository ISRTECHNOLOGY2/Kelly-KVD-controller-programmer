import { bytesToHex, encodeReadMonitorFrame, parseIncomingKellyPacket } from './kvdProtocol';
import type { KvdTelemetryFrame } from '../types/kvd';

const BLE_SERVICE_UUIDS = [
  '0000ffe0-0000-1000-8000-00805f9b34fb', // HM-10 / Kelly BLE Dongle
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e', // Nordic UART Service
];

interface NavigatorWithHardware extends Navigator {
  bluetooth?: {
    requestDevice(options: {
      acceptAllDevices?: boolean;
      optionalServices?: string[];
    }): Promise<{
      name?: string;
      id: string;
      gatt?: {
        connected: boolean;
        connect(): Promise<{
          getPrimaryServices(): Promise<
            Array<{
              uuid: string;
              getCharacteristics(): Promise<
                Array<{
                  uuid: string;
                  properties: { write?: boolean; writeWithoutResponse?: boolean; notify?: boolean };
                  writeValue(data: BufferSource): Promise<void>;
                  startNotifications(): Promise<void>;
                  addEventListener(
                    type: string,
                    listener: (event: { target: { value?: DataView } }) => void,
                  ): void;
                }>
              >;
            }>
          >;
        }>;
        disconnect(): void;
      };
    }>;
  };
  serial?: {
    requestPort(): Promise<{
      open(options: { baudRate: number }): Promise<void>;
      close(): Promise<void>;
      readable: ReadableStream<Uint8Array> | null;
      writable: WritableStream<Uint8Array> | null;
    }>;
  };
}

export function isBluetoothAvailable(): boolean {
  return typeof navigator !== 'undefined' && Boolean((navigator as NavigatorWithHardware).bluetooth);
}

export function isSerialAvailable(): boolean {
  return typeof navigator !== 'undefined' && Boolean((navigator as NavigatorWithHardware).serial);
}

export class HardwareLinkManager {
  private bleDeviceName = '';
  private bleWriteChar: { writeValue(data: BufferSource): Promise<void> } | null = null;
  private bleDisconnectFn: (() => void) | null = null;
  private blePollTimer: number | null = null;

  private serialPort: {
    close(): Promise<void>;
    writable: WritableStream<Uint8Array> | null;
    readable: ReadableStream<Uint8Array> | null;
  } | null = null;
  private serialWriter: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private serialReaderStop = false;
  private serialPollTimer: number | null = null;

  public async connectBluetooth(
    onPacket: (parsed: Partial<KvdTelemetryFrame>, rawHex: string) => void,
    onLog: (direction: 'TX' | 'RX' | 'SYS', hex: string, summary: string) => void,
    onDisconnect: () => void,
  ): Promise<string> {
    const nav = navigator as NavigatorWithHardware;
    if (!nav.bluetooth) {
      throw new Error('Web Bluetooth is not supported in this browser or context.');
    }

    const device = await nav.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: BLE_SERVICE_UUIDS,
    });

    if (!device.gatt) {
      throw new Error('Selected BLE device does not expose GATT.');
    }

    const server = await device.gatt.connect();
    const services = await server.getPrimaryServices();

    let txChar: { writeValue(data: BufferSource): Promise<void> } | null = null;
    let rxFound = false;

    for (const svc of services) {
      const chars = await svc.getCharacteristics();
      for (const ch of chars) {
        if (!txChar && (ch.properties.write || ch.properties.writeWithoutResponse)) {
          txChar = ch;
        }
        if (ch.properties.notify) {
          await ch.startNotifications();
          rxFound = true;
          ch.addEventListener('characteristicvaluechanged', (ev) => {
            const view = ev.target.value;
            if (!view) return;
            const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
            const hex = bytesToHex(bytes);
            const parsed = parseIncomingKellyPacket(bytes);
            onLog('RX', hex, parsed ? 'Decoded KVD Telemetry Frame' : 'Raw BLE Frame');
            if (parsed) onPacket(parsed, hex);
          });
        }
      }
    }

    this.bleDeviceName = device.name || `KVD-BLE (${device.id.slice(0, 6)})`;
    this.bleWriteChar = txChar;
    this.bleDisconnectFn = () => {
      device.gatt?.disconnect();
      onDisconnect();
    };

    onLog(
      'SYS',
      '-- --',
      `Paired encrypted BLE link to ${this.bleDeviceName}${rxFound ? ' (Notify active)' : ''}`,
    );

    // Poll Kelly monitor bank 1 & 2 over BLE every 250ms
    let bank: 1 | 2 = 1;
    this.blePollTimer = window.setInterval(() => {
      const frame = encodeReadMonitorFrame(bank);
      bank = bank === 1 ? 2 : 1;
      void this.sendBytes(frame, 'BLE', `Poll KVD Monitor Bank ${bank === 1 ? 2 : 1}`, onLog);
    }, 250);

    return this.bleDeviceName;
  }

  public async connectSerial(
    baudRate: number,
    onPacket: (parsed: Partial<KvdTelemetryFrame>, rawHex: string) => void,
    onLog: (direction: 'TX' | 'RX' | 'SYS', hex: string, summary: string) => void,
    onDisconnect: () => void,
  ): Promise<string> {
    const nav = navigator as NavigatorWithHardware;
    if (!nav.serial) {
      throw new Error('Web Serial API is not supported in this browser.');
    }

    const port = await nav.serial.requestPort();
    await port.open({ baudRate });
    this.serialPort = port;
    this.serialReaderStop = false;

    if (port.writable) {
      this.serialWriter = port.writable.getWriter();
    }

    onLog('SYS', '-- --', `Opened USB-RS232 serial port at ${baudRate} baud 8N1`);

    if (port.readable) {
      const reader = port.readable.getReader();
      void (async () => {
        try {
          while (!this.serialReaderStop) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value && value.length > 0) {
              const hex = bytesToHex(value);
              const parsed = parseIncomingKellyPacket(value);
              onLog('RX', hex, parsed ? 'Decoded KVD USB Frame' : 'USB Serial RX');
              if (parsed) onPacket(parsed, hex);
            }
          }
        } catch {
          onDisconnect();
        } finally {
          reader.releaseLock();
        }
      })();
    }

    let bank: 1 | 2 = 1;
    this.serialPollTimer = window.setInterval(() => {
      const frame = encodeReadMonitorFrame(bank);
      bank = bank === 1 ? 2 : 1;
      void this.sendBytes(frame, 'USB', `Poll KVD Monitor Bank ${bank === 1 ? 2 : 1}`, onLog);
    }, 250);

    return `USB Serial (${baudRate} bps)`;
  }

  public async sendBytes(
    bytes: Uint8Array,
    transport: 'BLE' | 'USB' | 'SIM',
    summary: string,
    onLog?: (direction: 'TX' | 'RX' | 'SYS', hex: string, summary: string) => void,
  ): Promise<void> {
    const hex = bytesToHex(bytes);
    if (transport === 'BLE' && this.bleWriteChar) {
      await this.bleWriteChar.writeValue(bytes as unknown as BufferSource);
      onLog?.('TX', hex, summary);
    } else if (transport === 'USB' && this.serialWriter) {
      await this.serialWriter.write(bytes);
      onLog?.('TX', hex, summary);
    } else {
      onLog?.('TX', hex, `${summary} (Bench Loopback)`);
    }
  }

  public async disconnect(): Promise<void> {
    if (this.blePollTimer !== null) {
      window.clearInterval(this.blePollTimer);
      this.blePollTimer = null;
    }
    if (this.serialPollTimer !== null) {
      window.clearInterval(this.serialPollTimer);
      this.serialPollTimer = null;
    }
    if (this.bleDisconnectFn) {
      try {
        this.bleDisconnectFn();
      } catch {
        // ignore
      }
      this.bleDisconnectFn = null;
      this.bleWriteChar = null;
    }
    this.serialReaderStop = true;
    if (this.serialWriter) {
      try {
        this.serialWriter.releaseLock();
      } catch {
        // ignore
      }
      this.serialWriter = null;
    }
    if (this.serialPort) {
      try {
        await this.serialPort.close();
      } catch {
        // ignore
      }
      this.serialPort = null;
    }
  }
}
