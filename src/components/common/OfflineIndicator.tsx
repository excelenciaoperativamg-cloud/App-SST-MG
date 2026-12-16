import React, { useEffect, useState } from 'react';
import { WifiOff, RefreshCw, CloudUpload } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { offlineSyncService } from '../../services/offlineSyncService';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [pendingCount, setPendingCount] = useState<number>(() =>
    offlineSyncService.getPendingCount()
  );
  const [isFlushing, setIsFlushing] = useState(false);

  useEffect(() => {
    const refresh = () => {
      setPendingCount(offlineSyncService.getPendingCount());
    };
    refresh();
    window.addEventListener('mg-sst-offline-queue-change', refresh);
    return () => window.removeEventListener('mg-sst-offline-queue-change', refresh);
  }, []);

  if (isOnline && pendingCount === 0) {
    return null;
  }

  const handleManualFlush = async () => {
    if (!isOnline || isFlushing) return;
    setIsFlushing(true);
    try {
      await offlineSyncService.flushQueue();
    } finally {
      setIsFlushing(false);
    }
  };

  return (
    <div className="fixed bottom-4 left-4 z-50 flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-xl no-print">
      {!isOnline ? (
        <>
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>
            Sin internet — Modo caché activo
            {pendingCount > 0 ? ` (${pendingCount} pendiente${pendingCount > 1 ? 's' : ''})` : ''}
          </span>
        </>
      ) : (
        <>
          <CloudUpload className="h-4 w-4 shrink-0" />
          <span>
            {pendingCount} registro{pendingCount > 1 ? 's' : ''} guardado{pendingCount > 1 ? 's' : ''} sin red pendiente{pendingCount > 1 ? 's' : ''} por sincronizar
          </span>
          <button
            type="button"
            onClick={handleManualFlush}
            disabled={isFlushing}
            className="inline-flex items-center gap-1 rounded-lg bg-white/20 hover:bg-white/30 px-2.5 py-1 text-[11px] font-bold text-white transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3 w-3 ${isFlushing ? 'animate-spin' : ''}`} />
            <span>{isFlushing ? 'Sincronizando...' : 'Sincronizar ahora'}</span>
          </button>
        </>
      )}
    </div>
  );
};
