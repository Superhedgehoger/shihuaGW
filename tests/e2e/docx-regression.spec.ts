import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import PizZip from 'pizzip';
import { pathToFileURL } from 'node:url';
import { createDocxInputFixture } from '../fixtures/docx-input';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('shihua_doc_formatter_visited', 'true'));
  const standalone = process.env.SHIHUA_E2E_HTML;
  await page.goto(standalone ? pathToFileURL(standalone).href : '/');
});

test('imports DOCX text and fonts, then exports a structurally formatted DOCX', async ({ page }, testInfo) => {
  const input = await createDocxInputFixture();
  await page.locator('select').nth(1).selectOption('通知');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'synthetic-notice.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: input,
  });

  const editor = page.getByRole('textbox', { name: /在此粘贴公文文字/ });
  await expect(editor).toHaveValue(/关于DOCX回归的通知。/);
  await expect(editor).toHaveValue(/三、演练安排/);
  await page.getByRole('button', { name: /解析文本内容/ }).click();

  await expect(page.getByText(/发现 4 处字体排版不规范/)).toBeVisible();
  await expect(page.getByText('一、演练安排', { exact: true })).toBeVisible();
  await expect(page.getByText('抄送：虚拟档案组', { exact: true })).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /导出/ }).click();
  const download = await downloadPromise;
  const outputPath = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(outputPath);
  const output = new PizZip(await readFile(outputPath));
  const documentXml = output.file('word/document.xml')?.asText() ?? '';

  expect(documentXml).toContain('关于DOCX回归的通知');
  expect(documentXml).toContain('一、演练安排');
  expect(documentXml).toContain('请使用🧪合成资料完成复核。');
  expect(documentXml).toContain('示例测试办公室');
  expect(documentXml).toContain('抄送：虚拟档案组');
  expect(documentXml).toContain('eastAsia="黑体"');
  expect(documentXml).toMatch(/<w:pgMar(?=[^>]*w:left="1588")(?=[^>]*w:right="1475")[^>]*\/>/);
});
