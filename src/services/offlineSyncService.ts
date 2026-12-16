import { EntregaEPPMGRecord } from '../types/epp';
import { EmergencySheetRow } from '../types/emergency';
import { SSTRecord } from '../types';
import { googleDriveService } from './googleDriveService';
import { storageService } from './storageService';

const OFFLINE_QUEUE_KEY = 'mg_sst_offline_sync_queue_v1';

export type OfflineSyncItem =
  | {
      id: string;
      key: string;
      type: 'epp_delivery';
      payload: EntregaEPPMGRecord;
      createdAt: string;
    }
  | {
      id: string;
      key: string;
      type: 'emergency_row';
      payload: { sheetName: string; row: EmergencySheetRow };
      createdAt: string;
    }
  | {
      id: string;
      key: string;
      type: 'sst_record';
      payload: SSTRecord;
      createdAt: string;
    };

let isFlushing = false;

function readQueue(): OfflineSyncItem[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(items: OfflineSyncItem[]): void {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors cleanly
  }
  window.dispatchEvent(new CustomEvent('mg-sst-offline-queue-change'));
}

export const offlineSyncService = {
  getQueue(): OfflineSyncItem[] {
    return readQueue();
  },

  getPendingCount(): number {
    return readQueue().length;
  },

  enqueueEppDelivery(record: EntregaEPPMGRecord): void {
    const key = `epp:${record.id || record.Id_Epp}`;
    const queue = readQueue().filter((item) => item.key !== key);
    queue.push({
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      key,
      type: 'epp_delivery',
      payload: record,
      createdAt: new Date().toISOString(),
    });
    writeQueue(queue);
  },

  enqueueEmergencyRow(sheetName: string, row: EmergencySheetRow): void {
    const key = `emergency:${sheetName}:${row.rowId || row.rowNumber || Date.now()}`;
    const queue = readQueue().filter((item) => item.key !== key);
    queue.push({
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      key,
      type: 'emergency_row',
      payload: { sheetName, row },
      createdAt: new Date().toISOString(),
    });
    writeQueue(queue);
  },

  enqueueSSTRecord(record: SSTRecord): void {
    const key = `sst:${record.id || record.numeroRegistro}`;
    const queue = readQueue().filter((item) => item.key !== key);
    queue.push({
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      key,
      type: 'sst_record',
      payload: record,
      createdAt: new Date().toISOString(),
    });
    writeQueue(queue);
  },

  async flushQueue(): Promise<{
    processed: number;
    succeeded: number;
    remaining: number;
    lastError?: string;
  }> {
    if (isFlushing) {
      const len = readQueue().length;
      return { processed: 0, succeeded: 0, remaining: len };
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const len = readQueue().length;
      return { processed: 0, succeeded: 0, remaining: len };
    }

    const queue = readQueue();
    if (queue.length === 0) {
      return { processed: 0, succeeded: 0, remaining: 0 };
    }

    isFlushing = true;
    let processed = 0;
    let succeeded = 0;
    let lastError = '';
    const remainingItems: OfflineSyncItem[] = [];

    try {
      for (let i = 0; i < queue.length; i++) {
        const item = queue[i];
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          remainingItems.push(...queue.slice(i));
          break;
        }

        processed += 1;
        try {
          if (item.type === 'epp_delivery') {
            if (!googleDriveService.isConnectedAutomatically()) {
              continue;
            }
            const res = await googleDriveService.appendEntregaEPPRecord(item.payload);
            if (res.success) {
              succeeded += 1;
            } else {
              lastError = res.message;
              remainingItems.push(item);
            }
          } else if (item.type === 'emergency_row') {
            if (!googleDriveService.isEmergencyDriveConfigured()) {
              continue;
            }
            const res = await googleDriveService.saveEmergencyRowToDrive(
              item.payload.sheetName,
              item.payload.row
            );
            if (res.success) {
              succeeded += 1;
              if (res.row && res.row !== item.payload.row.rowNumber) {
                storageService.upsertEmergencySheetRow(item.payload.sheetName, {
                  ...item.payload.row,
                  rowNumber: res.row,
                  rowId: res.rowId || item.payload.row.rowId,
                });
              }
            } else {
              lastError = res.message;
              remainingItems.push(item);
            }
          } else if (item.type === 'sst_record') {
            if (!googleDriveService.isConnectedAutomatically()) {
              continue;
            }
            const res = await googleDriveService.saveSSTRecordToDrive(item.payload);
            if (res.success) {
              succeeded += 1;
            } else {
              lastError = res.message;
              remainingItems.push(item);
            }
          }
        } catch (err: any) {
          lastError = err?.message || 'Error de conexión';
          remainingItems.push(item);
        }
      }

      writeQueue(remainingItems);
      return {
        processed,
        succeeded,
        remaining: remainingItems.length,
        lastError: lastError || undefined,
      };
    } finally {
      isFlushing = false;
    }
  },
};
