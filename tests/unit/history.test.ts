import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { getBrowserValue, setBrowserValue } from '../../src/core/browserStorage';
import { addToHistory, getHistory } from '../../src/core/history';
import type { MetadataForm } from '../../src/types/document';

const indexedDbFactory = globalThis.indexedDB;
const emptyMetadata: MetadataForm = {
  fileNumber: '', salutation: '', signoffOrg: '', signoffDate: '', cc: '',
  meetingNumber: '', drafter: '', dept: '', phone: '', deptReviewer: '',
  officeReviewer: '', approver: '',
};

function deleteDatabase(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDbFactory.deleteDatabase('shihua_doc_formatter');
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Database deletion was blocked'));
  });
}

describe('document history', () => {
  beforeEach(async () => {
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: indexedDbFactory });
    await deleteDatabase();
  });

  it('keeps concurrent additions and enforces the history limit', async () => {
    await Promise.all(Array.from({ length: 25 }, (_, index) =>
      addToHistory({
        inputText: `正文 ${index}`,
        docType: '报告',
        templateId: 'default',
        metadata: emptyMetadata,
      })
    ));

    const history = await getHistory();
    expect(history).toHaveLength(20);
    expect(new Set(history.map(item => item.inputText)).size).toBe(20);
  });

  it('reports corrupted history without replacing the stored data', async () => {
    await setBrowserValue('shihua_doc_history', '{');

    await expect(getHistory()).rejects.toThrow('本地历史记录格式损坏');
    expect(await getBrowserValue('shihua_doc_history')).toBe('{');
  });
});
