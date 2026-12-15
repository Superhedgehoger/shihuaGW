import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getBrowserValue, setBrowserValue, updateBrowserValue } from '../../src/core/browserStorage';

class MemoryStorage implements Storage {
  private values = new Map<string, string>();

  get length(): number {
    return this.values.size;
  }

  clear(): void {
    this.values.clear();
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  setItem(key: string, value: string): void {
    this.values.set(key, String(value));
  }
}

const localStorageMock = new MemoryStorage();
const indexedDbFactory = globalThis.indexedDB;

function deleteDatabase(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDbFactory.deleteDatabase('shihua_doc_formatter');
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Database deletion was blocked'));
  });
}

describe('browser storage', () => {
  beforeEach(async () => {
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: indexedDbFactory });
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: localStorageMock });
    localStorageMock.clear();
    await deleteDatabase();
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: indexedDbFactory });
  });

  it('applies concurrent updates atomically', async () => {
    await setBrowserValue('counter', '0');

    await Promise.all(Array.from({ length: 40 }, () =>
      updateBrowserValue('counter', current => String(Number(current) + 1))
    ));

    expect(await getBrowserValue('counter')).toBe('40');
  });

  it('promotes a pending localStorage write when IndexedDB returns', async () => {
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: undefined });
    await setBrowserValue('offline', 'saved locally');
    expect(localStorageMock.getItem('shihua_pending:offline')).toBe(JSON.stringify({ value: 'saved locally' }));

    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: indexedDbFactory });
    expect(await getBrowserValue('offline')).toBe('saved locally');
    expect(localStorageMock.getItem('shihua_pending:offline')).toBeNull();
  });

  it('keeps a newer IndexedDB value when migrating an old localStorage copy', async () => {
    await setBrowserValue('legacy', 'new value');
    localStorageMock.setItem('legacy', 'old value');

    expect(await getBrowserValue('legacy')).toBe('new value');
    expect(localStorageMock.getItem('legacy')).toBeNull();
  });

  it('uses the calculated fallback value when an IndexedDB write fails', async () => {
    await setBrowserValue('quota', '1');
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDbFactory.open('shihua_doc_formatter');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const storePrototype = Object.getPrototypeOf(
      database.transaction('key_value', 'readwrite').objectStore('key_value')
    ) as IDBObjectStore;
    const originalPut = storePrototype.put;
    storePrototype.put = () => { throw new DOMException('Storage quota exceeded', 'QuotaExceededError'); };

    let updateCalls = 0;
    try {
      expect(await updateBrowserValue('quota', current => {
        updateCalls++;
        return String(Number(current) + 1);
      })).toBe('2');
    } finally {
      storePrototype.put = originalPut;
      database.close();
    }

    expect(updateCalls).toBe(1);
    expect(await getBrowserValue('quota')).toBe('2');
  });

  it('preserves malformed pending data and reports the error', async () => {
    localStorageMock.setItem('shihua_pending:broken', '{');

    await expect(getBrowserValue('broken')).rejects.toThrow('本地待保存数据格式损坏');
    expect(localStorageMock.getItem('shihua_pending:broken')).toBe('{');
  });
});
