const DATABASE_NAME = 'shihua_doc_formatter';
const STORE_NAME = 'key_value';
const DATABASE_VERSION = 1;
const pendingOperations = new Map<string, Promise<void>>();

class UpdateCallbackError extends Error {
  constructor(readonly originalError: unknown) {
    super('The browser storage update callback failed');
  }
}

class IndexedDbUpdateError extends Error {
  constructor(
    readonly originalError: unknown,
    readonly updatedValue: string | null | undefined
  ) {
    super('The IndexedDB update could not be persisted');
  }
}

function getLocalStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function withStorageLock<T>(key: string, operation: () => T | Promise<T>): Promise<T> {
  const previous = pendingOperations.get(key) ?? Promise.resolve();
  const result = previous.then(async () => {
    const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
    if (locks) return locks.request(`shihua-storage:${key}`, operation);
    return operation();
  });
  const settled = result.then(() => undefined, () => undefined);
  pendingOperations.set(key, settled);
  void settled.then(() => {
    if (pendingOperations.get(key) === settled) pendingOperations.delete(key);
  });
  return result;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable'));
      return;
    }

    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function readIndexedDb(key: string): Promise<string | null> {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(key);
      request.onsuccess = () => resolve(typeof request.result === 'string' ? request.result : null);
      request.onerror = () => reject(request.error ?? new Error('Failed to read IndexedDB'));
    });
  } finally {
    database.close();
  }
}

async function updateIndexedDb(
  key: string,
  update: (current: string | null) => string | null
): Promise<string | null> {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      let updateRan = false;
      let updatedValue: string | null | undefined;
      let updateError: unknown;
      let persistenceError: unknown;
      const request = store.get(key);

      request.onsuccess = () => {
        try {
          const current = typeof request.result === 'string' ? request.result : null;
          updatedValue = update(current);
          updateRan = true;
        } catch (error) {
          updateError = error;
          transaction.abort();
          return;
        }

        try {
          if (updatedValue === null) store.delete(key);
          else if (typeof updatedValue === 'string') store.put(updatedValue, key);
          else throw new TypeError('Browser storage updates must return a string or null');
        } catch (error) {
          persistenceError = error;
          transaction.abort();
        }
      };

      request.onerror = () => reject(new IndexedDbUpdateError(
        request.error ?? new Error('Failed to read IndexedDB value'),
        undefined
      ));
      transaction.oncomplete = () => {
        if (!updateRan) {
          reject(new IndexedDbUpdateError(
            new Error('IndexedDB update completed without applying the update'),
            undefined
          ));
          return;
        }
        resolve(updatedValue ?? null);
      };
      transaction.onerror = () => reject(updateError !== undefined
        ? new UpdateCallbackError(updateError)
        : new IndexedDbUpdateError(
            persistenceError ?? transaction.error ?? new Error('Failed to update IndexedDB value'),
            updateRan ? updatedValue : undefined
          ));
      transaction.onabort = () => reject(updateError !== undefined
        ? new UpdateCallbackError(updateError)
        : new IndexedDbUpdateError(
            persistenceError ?? transaction.error ?? new Error('IndexedDB update aborted'),
            updateRan ? updatedValue : undefined
          ));
    });
  } finally {
    database.close();
  }
}

interface PendingValue {
  value: string | null;
  baseValue?: string | null;
}

function readPendingValue(local: Storage | undefined, key: string): PendingValue | null {
  if (!local) return null;
  let raw: string | null;
  try {
    raw = local.getItem(`shihua_pending:${key}`);
  } catch {
    return null;
  }
  if (raw === null) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('本地待保存数据格式损坏，已保留原始数据');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) ||
    !('value' in parsed) || (parsed.value !== null && typeof parsed.value !== 'string')) {
    throw new Error('本地待保存数据格式无效，已保留原始数据');
  }
  if ('baseValue' in parsed && parsed.baseValue !== null && typeof parsed.baseValue !== 'string') {
    throw new Error('本地待保存数据格式无效，已保留原始数据');
  }
  return parsed as PendingValue;
}

function reconcilePendingValue(pending: PendingValue, current: string | null): string | null {
  if ('baseValue' in pending && current !== pending.baseValue && current !== pending.value) {
    throw new Error('本地暂存数据与数据库中的更新存在冲突，已保留两份原始数据');
  }
  return pending.value;
}

function readLegacyValue(local: Storage | undefined, key: string): string | null {
  try {
    return local?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function clearLocalValues(local: Storage | undefined, key: string): void {
  try {
    local?.removeItem(`shihua_pending:${key}`);
    // The original customTemplates migration source is kept separately.
    local?.removeItem(key);
  } catch {
    // IndexedDB already contains the durable value. A later read can retry cleanup.
  }
}

/** Read from IndexedDB and automatically migrate a legacy localStorage value. */
export async function getBrowserValue(key: string): Promise<string | null> {
  return withStorageLock(key, async () => {
    const local = getLocalStorage();
    const pending = readPendingValue(local, key);
    const legacy = readLegacyValue(local, key);

    if (pending) {
      try {
        const value = await updateIndexedDb(key, current => reconcilePendingValue(pending, current));
        clearLocalValues(local, key);
        return value;
      } catch (error) {
        if (error instanceof UpdateCallbackError) throw error.originalError;
        return pending.value;
      }
    }

    if (legacy !== null) {
      try {
        const value = await updateIndexedDb(key, current => current ?? legacy);
        clearLocalValues(local, key);
        return value;
      } catch {
        return legacy;
      }
    }

    return readIndexedDb(key);
  });
}

/** Store large offline data in IndexedDB, falling back to localStorage. */
export async function setBrowserValue(key: string, value: string): Promise<void> {
  await updateBrowserValue(key, () => value);
}

/** Atomically update one value, including concurrent writes from other tabs. */
export async function updateBrowserValue(
  key: string,
  update: (current: string | null) => string
): Promise<string> {
  return withStorageLock(key, async () => {
    const local = getLocalStorage();
    const pending = readPendingValue(local, key);
    const legacy = readLegacyValue(local, key);
    const currentFallback = pending ? pending.value : legacy;
    let baseValue: string | null = pending && 'baseValue' in pending ? pending.baseValue ?? null : legacy;

    try {
      const updated = await updateIndexedDb(key, current => {
        baseValue = current;
        const source = pending ? reconcilePendingValue(pending, current) : current ?? legacy;
        return update(source);
      });
      clearLocalValues(local, key);
      if (typeof updated !== 'string') {
        throw new Error('本地存储更新结果无效');
      }
      return updated;
    } catch (error) {
      if (error instanceof UpdateCallbackError) throw error.originalError;

      if (!local) throw error;

      let updatedValue: string;
      if (error instanceof IndexedDbUpdateError && error.updatedValue !== undefined) {
        if (error.updatedValue === null) {
          throw new Error('本地存储更新结果无效');
        }
        updatedValue = error.updatedValue;
      } else {
        updatedValue = update(currentFallback);
      }
      local.setItem(`shihua_pending:${key}`, JSON.stringify({ value: updatedValue, baseValue }));
      return updatedValue;
    }
  });
}

export async function removeBrowserValue(key: string): Promise<void> {
  await withStorageLock(key, async () => {
    const local = getLocalStorage();
    try {
      await updateIndexedDb(key, () => null);
      clearLocalValues(local, key);
    } catch (error) {
      if (!local) throw error;
      // A tombstone prevents old IndexedDB data returning when it recovers.
      local.setItem(`shihua_pending:${key}`, JSON.stringify({ value: null }));
      try {
        local.removeItem(key);
      } catch {
        // The tombstone has priority over legacy data during the next read.
      }
    }
  });
}
