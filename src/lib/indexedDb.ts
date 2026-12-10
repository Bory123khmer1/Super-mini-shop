import {openDB, type DBSchema, type IDBPDatabase} from 'idb';
import type {
  CartItem,
  Category,
  Order,
  Product,
  Shop,
  SyncOperation,
} from '../types';

interface SuperMiniShopDB extends DBSchema {
  shops_cache: {
    key: string;
    value: Shop;
  };
  products_cache: {
    key: string;
    value: Product;
    indexes: {'by-shop': string};
  };
  categories_cache: {
    key: string;
    value: Category;
    indexes: {'by-shop': string};
  };
  product_drafts: {
    key: string;
    value: Product & {scopeKey: string};
    indexes: {'by-scope': string};
  };
  cart_items: {
    key: string; // `${shopId}:${productId}:${variantId || 'default'}`
    value: CartItem;
    indexes: {'by-shop': string};
  };
  recent_orders_cache: {
    key: string;
    value: Order & {scopeKey: string};
    indexes: {'by-scope': string};
  };
  sync_outbox: {
    key: string;
    value: SyncOperation;
    indexes: {'by-scope': string; 'by-status': string};
  };
  sync_metadata: {
    key: string;
    value: {
      key: string;
      lastSyncedAt: string;
      scopeKey: string;
    };
  };
}

const DB_NAME = 'super_mini_shop_idb';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<SuperMiniShopDB>> | null = null;

export function getIDB(): Promise<IDBPDatabase<SuperMiniShopDB>> {
  if (!dbPromise) {
    dbPromise = openDB<SuperMiniShopDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('shops_cache')) {
          db.createObjectStore('shops_cache', {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains('products_cache')) {
          const store = db.createObjectStore('products_cache', {keyPath: 'id'});
          store.createIndex('by-shop', 'shopId');
        }
        if (!db.objectStoreNames.contains('categories_cache')) {
          const store = db.createObjectStore('categories_cache', {keyPath: 'id'});
          store.createIndex('by-shop', 'shopId');
        }
        if (!db.objectStoreNames.contains('product_drafts')) {
          const store = db.createObjectStore('product_drafts', {keyPath: 'id'});
          store.createIndex('by-scope', 'scopeKey');
        }
        if (!db.objectStoreNames.contains('cart_items')) {
          const store = db.createObjectStore('cart_items', {keyPath: 'id'});
          store.createIndex('by-shop', 'shopId');
        }
        if (!db.objectStoreNames.contains('recent_orders_cache')) {
          const store = db.createObjectStore('recent_orders_cache', {keyPath: 'id'});
          store.createIndex('by-scope', 'scopeKey');
        }
        if (!db.objectStoreNames.contains('sync_outbox')) {
          const store = db.createObjectStore('sync_outbox', {keyPath: 'id'});
          store.createIndex('by-scope', 'scopeKey');
          store.createIndex('by-status', 'status');
        }
        if (!db.objectStoreNames.contains('sync_metadata')) {
          db.createObjectStore('sync_metadata', {keyPath: 'key'});
        }
      },
    });
  }
  return dbPromise;
}

export async function cachePublicCatalog(
  shops: Shop[],
  products: Product[],
  categories: Category[],
): Promise<void> {
  const db = await getIDB();
  const tx = db.transaction(['shops_cache', 'products_cache', 'categories_cache'], 'readwrite');
  for (const s of shops) await tx.objectStore('shops_cache').put(s);
  for (const p of products) await tx.objectStore('products_cache').put(p);
  for (const c of categories) await tx.objectStore('categories_cache').put(c);
  await tx.done;
}

export async function loadCachedCatalog(): Promise<{
  shops: Shop[];
  products: Product[];
  categories: Category[];
}> {
  const db = await getIDB();
  const [shops, products, categories] = await Promise.all([
    db.getAll('shops_cache'),
    db.getAll('products_cache'),
    db.getAll('categories_cache'),
  ]);
  return {shops, products, categories};
}

// Single-shop persistent cart helpers
export async function loadCartItems(): Promise<CartItem[]> {
  const db = await getIDB();
  return db.getAll('cart_items');
}

export async function saveCartItems(items: CartItem[]): Promise<void> {
  const db = await getIDB();
  const tx = db.transaction('cart_items', 'readwrite');
  await tx.objectStore('cart_items').clear();
  for (const item of items) {
    await tx.objectStore('cart_items').put(item);
  }
  await tx.done;
}

export async function clearCartItems(): Promise<void> {
  const db = await getIDB();
  await db.clear('cart_items');
}

// Scoped owner drafts & orders
export async function saveProductDraft(scopeKey: string, draft: Product): Promise<void> {
  const db = await getIDB();
  await db.put('product_drafts', {...draft, isOfflineDraft: true, scopeKey});
}

export async function loadProductDrafts(scopeKey: string): Promise<Product[]> {
  const db = await getIDB();
  return db.getAllFromIndex('product_drafts', 'by-scope', scopeKey);
}

export async function removeProductDraft(id: string): Promise<void> {
  const db = await getIDB();
  await db.delete('product_drafts', id);
}

export async function cacheScopedOrders(scopeKey: string, orders: Order[]): Promise<void> {
  const db = await getIDB();
  const tx = db.transaction('recent_orders_cache', 'readwrite');
  for (const o of orders) {
    await tx.objectStore('recent_orders_cache').put({...o, scopeKey});
  }
  await tx.done;
}

export async function loadScopedOrders(scopeKey: string): Promise<Order[]> {
  const db = await getIDB();
  return db.getAllFromIndex('recent_orders_cache', 'by-scope', scopeKey);
}

// Sync outbox operations
export async function putSyncOperation(op: SyncOperation): Promise<void> {
  const db = await getIDB();
  await db.put('sync_outbox', op);
}

export async function loadSyncOperations(scopeKey: string): Promise<SyncOperation[]> {
  const db = await getIDB();
  return db.getAllFromIndex('sync_outbox', 'by-scope', scopeKey);
}

export async function deleteSyncOperation(id: string): Promise<void> {
  const db = await getIDB();
  await db.delete('sync_outbox', id);
}

export async function updateSyncTimestamp(scopeKey: string): Promise<string> {
  const db = await getIDB();
  const now = new Date().toISOString();
  await db.put('sync_metadata', {key: `last_sync:${scopeKey}`, lastSyncedAt: now, scopeKey});
  return now;
}

export async function getLastSyncTimestamp(scopeKey: string): Promise<string | null> {
  const db = await getIDB();
  const row = await db.get('sync_metadata', `last_sync:${scopeKey}`);
  return row?.lastSyncedAt || null;
}

/**
 * Security isolation: Purge all private owner drafts, cached orders, and pending outbox items
 * belonging to the previous user/shop on logout or account switch.
 */
export async function clearPrivateScopedData(scopeKey: string): Promise<void> {
  const db = await getIDB();
  const tx = db.transaction(
    ['product_drafts', 'recent_orders_cache', 'sync_outbox', 'sync_metadata'],
    'readwrite',
  );
  const draftKeys = await tx.objectStore('product_drafts').index('by-scope').getAllKeys(scopeKey);
  for (const k of draftKeys) await tx.objectStore('product_drafts').delete(k);

  const orderKeys = await tx.objectStore('recent_orders_cache').index('by-scope').getAllKeys(scopeKey);
  for (const k of orderKeys) await tx.objectStore('recent_orders_cache').delete(k);

  const outboxKeys = await tx.objectStore('sync_outbox').index('by-scope').getAllKeys(scopeKey);
  for (const k of outboxKeys) await tx.objectStore('sync_outbox').delete(k);

  await tx.objectStore('sync_metadata').delete(`last_sync:${scopeKey}`);
  await tx.done;
}
