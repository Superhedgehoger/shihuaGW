import { expect, test, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { QSH_TEMPLATE } from '../../src/constants/defaultTemplates';

async function readStoredValue(page: Page, key: string): Promise<string | null> {
  return page.evaluate(key => new Promise<string | null>((resolve, reject) => {
    const request = indexedDB.open('shihua_doc_formatter');
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction('key_value');
      const read = transaction.objectStore('key_value').get(key);
      read.onsuccess = () => resolve(read.result ?? null);
      read.onerror = () => reject(read.error);
      transaction.oncomplete = () => database.close();
    };
    request.onerror = () => reject(request.error);
  }), key);
}

async function writeStoredValue(page: Page, key: string, value: string): Promise<void> {
  await page.evaluate(({ key, value }) => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('shihua_doc_formatter');
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction('key_value', 'readwrite');
      transaction.objectStore('key_value').put(value, key);
      transaction.oncomplete = () => { database.close(); resolve(); };
      transaction.onerror = () => reject(transaction.error);
    };
    request.onerror = () => reject(request.error);
  }), { key, value });
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('shihua_doc_formatter_visited', 'true'));
  const standalone = process.env.SHIHUA_E2E_HTML;
  await page.goto(standalone ? pathToFileURL(standalone).href : '/');
  await expect(page.getByRole('button', { name: /解析文本内容/ })).toBeVisible();
});

test('keeps edits made while the template database is still loading', async ({ page }) => {
  await writeStoredValue(page, 'shihua_template_store', JSON.stringify({
    user: { saved: { ...QSH_TEMPLATE, id: 'saved', name: '已有模板', isBuiltin: false } },
    activeTemplateId: QSH_TEMPLATE.id,
  }));
  await page.addInitScript(() => {
    const open = indexedDB.open.bind(indexedDB);
    let released = false;
    const held: IDBOpenDBRequest[] = [];
    window.addEventListener('release-template-storage', () => {
      released = true;
      for (const request of held) request.dispatchEvent(new Event('success'));
      held.length = 0;
    });
    indexedDB.open = (...args: Parameters<IDBFactory['open']>) => {
      const request = open(...args);
      request.addEventListener('success', event => {
        if (!released) {
          event.stopImmediatePropagation();
          held.push(request);
        }
      }, true);
      return request;
    };
  });
  await page.reload();
  await page.getByRole('link', { name: /模板管理/ }).click();
  page.once('dialog', dialog => dialog.accept('加载期间新建'));
  await page.getByRole('button', { name: /新建模板/ }).click();
  await expect(page.getByText('加载期间新建', { exact: true })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('release-template-storage')));
  await expect(page.getByText('已有模板', { exact: true })).toBeVisible();
  await expect.poll(async () => {
    const raw = await readStoredValue(page, 'shihua_template_store');
    return Object.values(JSON.parse(raw ?? '{}').user ?? {}).map((value: any) => value.name).sort();
  }).toEqual(['已有模板', '加载期间新建'].sort());
});

test('keeps newer edits when an earlier template save completes late', async ({ page }) => {
  await writeStoredValue(page, 'shihua_template_store', JSON.stringify({
    user: { saved: { ...QSH_TEMPLATE, id: 'saved', name: '初始模板', isBuiltin: false } },
    activeTemplateId: QSH_TEMPLATE.id,
  }));
  await page.reload();
  await page.getByRole('link', { name: /模板管理/ }).click();
  await expect(page.getByText('初始模板', { exact: true })).toBeVisible();
  await page.evaluate(() => {
    const original = IDBDatabase.prototype.transaction;
    let held: IDBTransaction | null = null;
    let armed = true;
    IDBDatabase.prototype.transaction = function (storeNames, mode, options) {
      const transaction = original.call(this, storeNames, mode, options);
      if (mode === 'readwrite') {
        transaction.addEventListener('complete', event => {
          if (armed) {
            armed = false;
            held = transaction;
            event.stopImmediatePropagation();
            document.documentElement.dataset.templateSaveHeld = 'true';
          }
        }, true);
      }
      return transaction;
    };
    window.addEventListener('release-template-save', () => {
      IDBDatabase.prototype.transaction = original;
      held?.dispatchEvent(new Event('complete'));
    }, { once: true });
  });
  page.once('dialog', dialog => dialog.accept('先创建模板'));
  await page.getByRole('button', { name: /新建模板/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-template-save-held', 'true');
  page.once('dialog', dialog => dialog.accept('后创建模板'));
  await page.getByRole('button', { name: /新建模板/ }).click();
  await expect(page.getByText('后创建模板', { exact: true })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('release-template-save')));
  await expect.poll(async () => {
    const raw = await readStoredValue(page, 'shihua_template_store');
    const user = JSON.parse(raw ?? '{}').user as Record<string, { name: string }> | undefined;
    return Object.values(user ?? {}).map(template => template.name).sort();
  }).toEqual(['初始模板', '先创建模板', '后创建模板'].sort());
  await page.reload();
  await expect(page.getByText('先创建模板', { exact: true })).toBeVisible();
  await expect(page.getByText('后创建模板', { exact: true })).toBeVisible();
});

test('shows damaged template data and preserves it through an attempted edit', async ({ page }) => {
  await writeStoredValue(page, 'shihua_template_store', '{');
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('本地模板数据格式损坏');
  await page.getByRole('link', { name: /模板管理/ }).click();
  page.once('dialog', dialog => dialog.accept('尚未保存的模板'));
  await page.getByRole('button', { name: /新建模板/ }).click();
  await expect(page.getByRole('alert')).toContainText('模板保存失败');
  expect(await readStoredValue(page, 'shihua_template_store')).toBe('{');
});

test('shows persistence failures while keeping the processed document available', async ({ page }) => {
  await page.evaluate(() => {
    Object.defineProperty(window, 'indexedDB', { configurable: true, value: undefined });
    Storage.prototype.setItem = () => { throw new DOMException('Quota exceeded', 'QuotaExceededError'); };
  });
  await page.locator('select').nth(1).selectOption('其他');
  await page.getByRole('textbox', { name: /在此粘贴公文文字/ }).fill('存储异常时的合成正文。');
  await page.getByRole('button', { name: /解析文本内容/ }).click();
  await expect(page.getByRole('alert')).toContainText('历史记录保存失败');
  await expect(page.getByTitle('点击修改内容').filter({ hasText: '存储异常时的合成正文。' })).toBeVisible();
  await page.getByRole('button', { name: /历史/ }).click();
  await expect(page.getByRole('alert').filter({ hasText: '历史记录读取失败' })).toBeVisible();
});
