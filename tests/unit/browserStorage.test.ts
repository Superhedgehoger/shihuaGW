import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QSH_TEMPLATE } from '../../src/constants/defaultTemplates';
import { loadTemplateStore, updateTemplateStore } from '../../src/core/templateStorage';
import { getBrowserValue, setBrowserValue, updateBrowserValue, removeBrowserValue } from '../../src/core/browserStorage';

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
    expect(localStorageMock.getItem('shihua_pending:offline')).toBe(JSON.stringify({ value: 'saved locally', baseValue: null }));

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
  it('serializes transactions from independent module instances', async () => {
    await setBrowserValue('tabs', '0');
    vi.resetModules();
    const otherTab = await import('../../src/core/browserStorage');
    await Promise.all(Array.from({ length: 30 }, (_, index) =>
      (index % 2 ? updateBrowserValue : otherTab.updateBrowserValue)('tabs', current => String(Number(current) + 1))
    ));
    expect(await getBrowserValue('tabs')).toBe('30');
  });

  it('preserves both records when a fallback write conflicts with a newer database value', async () => {
    await setBrowserValue('conflict', 'existing');
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: undefined });
    await updateBrowserValue('conflict', () => 'pending');
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: indexedDbFactory });
    await expect(getBrowserValue('conflict')).rejects.toThrow('存在冲突');
    expect(localStorageMock.getItem('shihua_pending:conflict')).toContain('pending');
    localStorageMock.removeItem('shihua_pending:conflict');
    expect(await getBrowserValue('conflict')).toBe('existing');
  });

  it('keeps a delete tombstone until IndexedDB recovers', async () => {
    await setBrowserValue('deleted', 'old data');
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: undefined });
    await removeBrowserValue('deleted');
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: indexedDbFactory });
    expect(await getBrowserValue('deleted')).toBeNull();
    expect(localStorageMock.getItem('shihua_pending:deleted')).toBeNull();
  });

  it('reports a quota failure when both storage backends reject a write', async () => {
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: undefined });
    const write = vi.spyOn(localStorageMock, 'setItem').mockImplementation(() => {
      throw new DOMException('No space', 'QuotaExceededError');
    });
    try {
      await expect(setBrowserValue('full', 'data')).rejects.toThrow('No space');
    } finally {
      write.mockRestore();
    }
  });

  it('merges concurrent template mutations without replacing the other tab', async () => {
    await Promise.all(['one', 'two'].map(id => updateTemplateStore(current => ({
      ...current,
      user: { ...current.user, [id]: { ...QSH_TEMPLATE, id, name: id, isBuiltin: false } },
    }))));
    const loaded = await loadTemplateStore(() => 'unused');
    expect(Object.keys(loaded.user).sort()).toEqual(['one', 'two']);
  });

  it('preserves malformed template data when loading or modifying it', async () => {
    await setBrowserValue('shihua_template_store', '{');
    await expect(loadTemplateStore(() => 'unused')).rejects.toThrow('本地模板数据格式损坏');
    await expect(updateTemplateStore(current => current)).rejects.toThrow('本地模板数据格式损坏');
    expect(await getBrowserValue('shihua_template_store')).toBe('{');
  });

  it('repeats an interrupted legacy migration without duplicating templates', async () => {
    const source = JSON.stringify([{ name: '旧版示例', standard: 'qsh', styles: {} }]);
    localStorageMock.setItem('customTemplates', source);
    let sequence = 0;
    await loadTemplateStore(() => 'migrated-' + ++sequence);
    localStorageMock.removeItem('shihua_legacy_templates_migrated_v1');
    const loaded = await loadTemplateStore(() => 'migrated-' + ++sequence);
    expect(Object.values(loaded.user).map(template => template.name)).toEqual(['旧版示例']);
    expect(localStorageMock.getItem('customTemplates')).toBe(source);
  });

});
