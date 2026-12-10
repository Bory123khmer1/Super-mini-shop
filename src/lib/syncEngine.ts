import type {SyncOperation} from '../types';
import {putSyncOperation, updateSyncTimestamp} from './indexedDb';

const BASE_BACKOFF_MS = 2000;
const MAX_BACKOFF_MS = 5 * 60 * 1000;

export function computeNextRetryDelay(retryCount: number): number {
  const delay = BASE_BACKOFF_MS * Math.pow(2, Math.min(retryCount, 8));
  return Math.min(delay, MAX_BACKOFF_MS);
}

export type SyncCommitResult =
  | {ok: true}
  | {ok: false; conflict: true; serverSnapshot?: Record<string, unknown>; errorMessage: string}
  | {ok: false; conflict?: false; errorMessage: string};

export interface SyncProcessorContext {
  isOnline: boolean;
  commitOperationToServer: (op: SyncOperation) => Promise<SyncCommitResult>;
}

/**
 * Processes pending/retryable IndexedDB outbox operations with idempotency keys,
 * exponential backoff on transient failures, and server-returned 409 conflict detection.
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

    if (processedIdempotencyKeys.has(op.idempotencyId)) {
      const doneOp: SyncOperation = {...op, status: 'synced'};
      await putSyncOperation(doneOp);
      nextOps.push(doneOp);
      continue;
    }

    try {
      const result = await ctx.commitOperationToServer(op);
      if (!result.ok && result.conflict) {
        const conflictOp: SyncOperation = {
          ...op,
          status: 'conflict',
          conflictServerSnapshot: result.serverSnapshot,
          errorMessage: result.errorMessage,
        };
        await putSyncOperation(conflictOp);
        nextOps.push(conflictOp);
        continue;
      }

      if (!result.ok) {
        const nextRetryCount = op.retryCount + 1;
        const failedOp: SyncOperation = {
          ...op,
          status: 'failed',
          retryCount: nextRetryCount,
          nextRetryAt: now + computeNextRetryDelay(nextRetryCount),
          errorMessage: result.errorMessage,
        };
        await putSyncOperation(failedOp);
        nextOps.push(failedOp);
        continue;
      }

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
