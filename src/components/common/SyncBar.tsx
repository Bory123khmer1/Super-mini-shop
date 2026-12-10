import React, {useState} from 'react';
import {AlertTriangle, Check, RefreshCw, Wifi, WifiOff} from 'lucide-react';
import {useApp} from '../../stores/AppContext';
import {useTranslation} from '../../i18n';

export const SyncBar: React.FC = () => {
  const {
    isOnline,
    syncOutbox,
    lastSyncedAt,
    isSyncing,
    triggerSyncNow,
    resolveSyncConflict,
  } = useApp();
  const {t, formatDate} = useTranslation();
  const [showConflictModal, setShowConflictModal] = useState(false);

  const pendingOps = syncOutbox.filter((o) => o.status === 'pending' || o.status === 'failed');
  const conflictOps = syncOutbox.filter((o) => o.status === 'conflict');
  const needsAttention = !isOnline || isSyncing || pendingOps.length > 0 || conflictOps.length > 0;

  return (
    <>
      {/* On mobile, stay completely hidden unless offline, syncing, or pending/conflict items exist */}
      <div
        className={`no-print ${
          needsAttention ? 'block' : 'hidden md:block'
        } border-b border-[#e0e4fb] bg-[#f4f6ff]/90 px-4 py-1.5 text-xs text-[#4b5378]`}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              {isOnline ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-[#544ee8]" />
                  <span className="text-[#544ee8]">{t('app.online')}</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-amber-600" />
                  <span className="text-amber-700">{t('app.offline')}</span>
                </>
              )}
            </span>

            <span aria-hidden="true" className="text-[#c7cdf0]">·</span>

            <span className="tabular-nums text-[#6c7496]">
              {isSyncing
                ? t('app.syncing')
                : conflictOps.length > 0
                  ? `${conflictOps.length} ${t('app.syncConflict')}`
                  : pendingOps.length > 0
                    ? `${pendingOps.length} ${t('app.pendingSync')}`
                    : `${t('app.synced')}${lastSyncedAt ? ` (${formatDate(lastSyncedAt)})` : ''}`}
            </span>

            {conflictOps.length > 0 && (
              <button
                type="button"
                onClick={() => setShowConflictModal(true)}
                className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap shrink-0"
              >
                <AlertTriangle className="h-3 w-3" />
                Resolve ({conflictOps.length})
              </button>
            )}
          </div>

          {(pendingOps.length > 0 || !isOnline || isSyncing) && (
            <button
              type="button"
              onClick={() => triggerSyncNow()}
              disabled={!isOnline || isSyncing}
              className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`} />
              {t('app.syncNow')}
            </button>
          )}
        </div>
      </div>

      {showConflictModal && conflictOps.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e2547]/45 backdrop-blur-xs p-4">
          <div className="soft-card w-full max-w-xl p-6">
            <div className="flex items-center justify-between border-b border-[#eef0ff] pb-3">
              <h3 className="text-base font-bold text-[#1e2547]">Sync Conflict Resolution</h3>
              <button
                type="button"
                onClick={() => setShowConflictModal(false)}
                className="soft-btn-secondary rounded-full px-3 py-1 text-xs font-semibold"
              >
                Close
              </button>
            </div>
            <p className="mt-3 text-xs text-[#7880a0]">
              Stale record versions were detected. Confirm whether to keep your local price/text edits or accept the server version. Inventory quantities always remain server-authoritative.
            </p>
            <div className="mt-4 space-y-4 max-h-80 overflow-y-auto">
              {conflictOps.map((op) => {
                const localPayload = op.payload as {name?: {en?: string}; regularPrice?: number};
                const serverSnap = op.conflictServerSnapshot as {name?: {en?: string}; regularPrice?: number} | undefined;
                return (
                  <div key={op.id} className="rounded-2xl bg-[#f4f6ff] p-4">
                    <p className="text-sm font-bold text-[#1e2547]">
                      {localPayload.name?.en || op.entityId}
                    </p>
                    <p className="mt-1 text-xs text-rose-600">{op.errorMessage}</p>
                    <div className="mt-3 grid grid-cols-2 gap-3 text-xs bg-white p-3 rounded-xl">
                      <div>
                        <span className="font-semibold text-[#1e2547]">Local Draft</span>
                        <div className="mt-1 tabular-nums text-[#7880a0]">
                          Price: ${Number(localPayload.regularPrice || 0).toFixed(2)}
                        </div>
                      </div>
                      <div>
                        <span className="font-semibold text-[#1e2547]">Server Version</span>
                        <div className="mt-1 tabular-nums text-[#7880a0]">
                          Price: ${Number(serverSnap?.regularPrice || 0).toFixed(2)}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => resolveSyncConflict(op.id, 'accept_server')}
                        className="soft-btn-secondary rounded-full px-3.5 py-1.5 text-xs font-semibold"
                      >
                        Accept Server
                      </button>
                      <button
                        type="button"
                        onClick={() => resolveSyncConflict(op.id, 'keep_local')}
                        className="soft-btn-primary inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-xs font-semibold"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Confirm Local Edit
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
