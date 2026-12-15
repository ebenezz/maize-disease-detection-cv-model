import type { OfflinePendingLog } from "./types";

const DB_NAME = "maize_leaf_doctor_offline_v1";
const STORE_NAME = "pending_logs";

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable in this environment"));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "client_id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB"));
  });
}

export async function enqueueOfflineLog(entry: OfflinePendingLog): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed to queue offline log"));
  });
  db.close();
}

export async function listOfflineLogs(): Promise<OfflinePendingLog[]> {
  if (typeof indexedDB === "undefined") return [];
  const db = await openOfflineDb();
  const items = await new Promise<OfflinePendingLog[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as OfflinePendingLog[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error("Failed to read offline logs"));
  });
  db.close();
  return items;
}

export async function removeOfflineLogs(clientIds: string[]): Promise<void> {
  if (!clientIds.length) return;
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    for (const id of clientIds) {
      store.delete(id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed to clear synced logs"));
  });
  db.close();
}
