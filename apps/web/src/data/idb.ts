/** IndexedDB 極薄包裝（FR-15/16/22 的本機儲存；ADR：只存本機、無同步）。
 *
 * 三個 object store（keyPath 皆為 'id'）：
 *   views  收藏視角（SavedView）
 *   routes 自訂掃描路線（ScanRoute，內建路線不進 DB）
 *   notes  結構筆記（StructureNote）
 *
 * 測試環境（jsdom）沒有 IndexedDB 時自動退化為無操作——store 邏輯測試
 * 不依賴真實 DB，持久化行為由瀏覽器煙霧測試覆蓋。
 */
const DB_NAME = 'zendoscape';
const DB_VERSION = 1;
export const IDB_STORES = ['views', 'routes', 'notes'] as const;
export type IdbStoreName = (typeof IDB_STORES)[number];

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const store of IDB_STORES) {
          if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null); // 私密模式等：退化為不持久化
    });
  }
  return dbPromise;
}

function requestAsPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB 操作失敗'));
  });
}

export async function idbGetAll<T>(store: IdbStoreName): Promise<T[]> {
  const db = await openDb();
  if (!db) return [];
  try {
    const tx = db.transaction(store, 'readonly');
    return await requestAsPromise(tx.objectStore(store).getAll() as IDBRequest<T[]>);
  } catch {
    return [];
  }
}

export async function idbPut<T extends { id: string }>(store: IdbStoreName, value: T): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(store, 'readwrite');
    await requestAsPromise(tx.objectStore(store).put(value));
  } catch {
    // 持久化失敗不阻斷介面（記憶體內狀態仍是對的）
  }
}

export async function idbDelete(store: IdbStoreName, id: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(store, 'readwrite');
    await requestAsPromise(tx.objectStore(store).delete(id));
  } catch {
    // 同上
  }
}
