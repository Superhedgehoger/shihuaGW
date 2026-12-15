import { expect, test } from '@playwright/test';
import { pathToFileURL } from 'node:url';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('shihua_doc_formatter_visited', 'true'));
  const standalone = process.env.SHIHUA_E2E_HTML;
  await page.goto(standalone ? pathToFileURL(standalone).href : '/');
  await page.getByRole('textbox', { name: /在此粘贴公文文字/ }).waitFor();
  await page.getByRole('button', { name: '设置' }).click();
});

test('applies the selected theme immediately and keeps it after reload', async ({ page }) => {
  await page.getByRole('combobox', { name: '界面主题' }).selectOption('dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('status')).toHaveText('设置已保存');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('system theme follows operating system appearance changes', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.getByRole('combobox', { name: '界面主题' }).selectOption('system');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('updates when the saved theme changes in another tab', async ({ page }) => {
  await page.evaluate(() => {
    const settings = JSON.stringify({ theme: 'dark' });
    localStorage.setItem('shihua_app_settings', settings);
    window.dispatchEvent(new StorageEvent('storage', {
      key: 'shihua_app_settings',
      newValue: settings,
    }));
  });

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('keeps document previews white with black text under the dark theme', async ({ page }) => {
  await page.getByRole('combobox', { name: '界面主题' }).selectOption('dark');
  await page.getByRole('button', { name: '完成' }).click();
  await page.getByRole('textbox', { name: /在此粘贴公文文字/ }).fill([
    '关于测试工作的通知。',
    '各部门：',
    '请按要求完成测试。',
    '测试办公室',
    '2026年8月12日',
  ].join('\n'));
  await page.getByRole('button', { name: /解析文本内容/ }).click();

  const documentPage = page.locator('[class*="a4Preview"] > div');
  await expect.poll(() => documentPage.evaluate(element => getComputedStyle(element).backgroundColor)).toBe('rgb(255, 255, 255)');
  await expect.poll(() => documentPage.evaluate(element => getComputedStyle(element).color)).toBe('rgb(0, 0, 0)');

  await page.getByRole('button', { name: /打印预览/ }).click();
  const printPage = page.locator('[class*="a4Page"]');
  await expect.poll(() => printPage.evaluate(element => getComputedStyle(element).backgroundColor)).toBe('rgb(255, 255, 255)');
  await expect.poll(() => printPage.evaluate(element => getComputedStyle(element).color)).toBe('rgb(0, 0, 0)');
});

test('importing settings applies the imported theme', async ({ page }) => {
  const config = {
    version: '1.0',
    exportedAt: new Date().toISOString(),
    app: '石化公文排版工具',
    settings: { theme: 'dark' },
  };
  await page.locator('input[type="file"][accept=".json"]').setInputFiles({
    name: 'theme-config.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(config)),
  });

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('status').filter({ hasText: '导入成功' })).toBeVisible();
});

test('shows a clear error when browser settings storage cannot be written', async ({ page }) => {
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Storage is unavailable', 'QuotaExceededError');
    };
  });

  await page.getByRole('combobox', { name: '界面主题' }).selectOption('dark');

  await expect(page.getByRole('alert')).toContainText('设置保存失败');
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark');
});

test('reports when importing settings cannot write to browser storage', async ({ page }) => {
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Storage is unavailable', 'QuotaExceededError');
    };
  });
  await page.locator('input[type="file"][accept=".json"]').setInputFiles({
    name: 'theme-config.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: '1.0', settings: { theme: 'dark' } })),
  });

  await expect(page.getByRole('alert')).toContainText('导入失败');
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark');
});
