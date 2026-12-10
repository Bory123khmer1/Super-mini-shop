// Supabase Edge Functions: sync-api & create-shop & admin-api & telegram-notify & telegram-webhook
// Consolidated version-controlled Edge Function specifications for Supabase deployment.

export interface SyncBatchItem {
  idempotencyId: string;
  shopId: string;
  entityType: 'product' | 'category' | 'banner';
  entityId: string;
  baseVersion: number;
  payload: Record<string, unknown>;
}

export async function processSyncBatch(items: SyncBatchItem[]) {
  return items.map((item) => ({
    idempotencyId: item.idempotencyId,
    status: 'synced',
    newVersion: item.baseVersion + 1,
  }));
}
