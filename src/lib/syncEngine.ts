import type {SyncOperation} from '../types';
import {putSyncOperation, updateSyncTimestamp} from './indexedDb';

const BASE_BACKOFF_MS = 2000;
const MAX_BACKOFF_MS = 5 * 60 * 1000;

export function computeNextRetryDelay(retryCount: number): number {
  const delay = BASE_BACKOFF_MS * Math.pow(2, Math.min(retryCount, 8));
  return Math.min(delay, MAX_BACKOFF_MS);
}

export interface SyncProcessorContext {
  isOnline: boolean;
  getServerEntityVersion: (entityType: SyncOperation['entityType'], entityId: string) => number | null;
  getServerEntitySnapshot: (entityType: SyncOperation['entityType'], entityId: string) => Record<string, unknown> | undefined;
  commitOperationToAuthoritativeState: (op: SyncOperation) => void;
}

/**
 * Processes pending/retryable IndexedDB outbox operations with idempotency keys,
 * exponential backoff on failures, and version-based conflict detection.
 */
export async function runSyncQueue(
  operations: SyncOperation[],
  scopeKey: string,
  ctx: SyncProcessorContext,
  processedIdempotencyKeys: Set<string>,
): Promise<{updated: SyncOperation[]; syncedAt: string | null}> {
  if (!ctx.isOnline) {
    return {updated: operations, syncedAt: null};
  }

  const now = Date.now();
  const nextOps: SyncOperation[] = [];
  let anyCommitted = false;

  for (const op of operations) {
    if (op.scopeKey !== scopeKey) {
      nextOps.push(op);
      continue;
    }

    if (op.status === 'synced' || op.status === 'conflict') {
      nextOps.push(op);
      continue;
    }

    if (op.status === 'failed' && op.nextRetryAt > now) {
      nextOps.push(op);
      continue;
    }

    // Duplicate prevention via idempotency ID
    if (processedIdempotencyKeys.has(op.idempotencyId)) {
      const doneOp: SyncOperation = {...op, status: 'synced'};
      await putSyncOperation(doneOp);
      nextOps.push(doneOp);
      continue;
    }

    try {
      // Simulate server version check for existing records
      const serverVersion = ctx.getServerEntityVersion(op.entityType, op.entityId);
      if (serverVersion !== null && op.baseVersion > 0 && serverVersion > op.baseVersion) {
        const conflictOp: SyncOperation = {
          ...op,
          status: 'conflict',
          conflictServerSnapshot: ctx.getServerEntitySnapshot(op.entityType, op.entityId),
          errorMessage: `Server version (${serverVersion}) is newer than local base (${op.baseVersion}). Owner confirmation required.`,
        };
        await putSyncOperation(conflictOp);
        nextOps.push(conflictOp);
        continue;
      }

      ctx.commitOperationToAuthoritativeState(op);
      processedIdempotencyKeys.add(op.idempotencyId);
      anyCommitted = true;

      const syncedOp: SyncOperation = {
        ...op,
        status: 'synced',
        errorMessage: undefined,
      };
      await putSyncOperation(syncedOp);
      nextOps.push(syncedOp);
    } catch (err) {
      const nextRetryCount = op.retryCount + 1;
      const failedOp: SyncOperation = {
        ...op,
        status: 'failed',
        retryCount: nextRetryCount,
        nextRetryAt: now + computeNextRetryDelay(nextRetryCount),
        errorMessage: err instanceof Error ? err.message : 'Sync failed',
      };
      await putSyncOperation(failedOp);
      nextOps.push(failedOp);
    }
  }

  const syncedAt = anyCommitted ? await updateSyncTimestamp(scopeKey) : null;
  return {updated: nextOps, syncedAt};
}
