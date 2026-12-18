import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import PizZip from 'pizzip';

const cliPath = resolve('dist-cli/shihua-core.mjs');
const temporaryDirectory = await mkdtemp(join(tmpdir(), 'shihua-cli-'));
const inputPath = join(temporaryDirectory, 'notice.txt');
const metadataPath = join(temporaryDirectory, 'metadata.json');
const jsonPath = join(temporaryDirectory, 'result.json');
const docxPath = join(temporaryDirectory, 'result.docx');

function runCli(args) {
  return spawnSync(process.execPath, [cliPath, ...args], { encoding: 'utf8' });
}

try {
  await writeFile(inputPath, '示例通知标题\n一、工作要求\n正文回归内容。\n');
  await writeFile(metadataPath, JSON.stringify({ salutation: '各单位：', signoffOrg: '示例单位' }));

  const result = runCli([
    '--input', inputPath,
    '--doc-type', '通知',
    '--standard', 'gb',
    '--metadata', metadataPath,
    '--output-json', jsonPath,
    '--output-docx', docxPath,
  ]);
  assert.equal(result.status, 0, result.stderr);

  const documentResult = JSON.parse(await readFile(jsonPath, 'utf8'));
  assert.equal(documentResult.structure.docType, '通知');
  assert.ok(documentResult.structure.body.some(block => block.text.includes('正文回归内容')));

  const docx = new PizZip(await readFile(docxPath));
  const documentXml = docx.file('word/document.xml')?.asText();
  assert.ok(documentXml?.includes('正文回归内容'), 'DOCX should contain the input body text');
  assert.ok(docx.file('[Content_Types].xml'), 'DOCX should contain its package content types');

  const docxInput = runCli(['--input', docxPath, '--doc-type', '通知']);
  assert.equal(docxInput.status, 0, docxInput.stderr);
  const docxResult = JSON.parse(docxInput.stdout);
  assert.ok(docxResult.structure.body.some(block => block.text.includes('正文回归内容')));
  assert.equal(docxInput.stderr, '');

  const help = runCli(['--help']);
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /Usage: node shihua-core.mjs/);

  const invalidOption = runCli(['--unknown', 'value']);
  assert.equal(invalidOption.status, 1);
  assert.match(invalidOption.stderr, /Unknown option: --unknown/);

  const invalidChoice = runCli(['--input', inputPath, '--standard', 'unsupported']);
  assert.equal(invalidChoice.status, 1);
  assert.match(invalidChoice.stderr, /--standard must be one of/);

  const missingInput = runCli([]);
  assert.equal(missingInput.status, 1);
  assert.match(missingInput.stderr, /--input is required/);

  const missingValue = runCli(['--input', inputPath, '--output-docx']);
  assert.equal(missingValue.status, 1);
  assert.match(missingValue.stderr, /--output-docx requires a value/);

  const nonexistentInput = runCli(['--input', join(temporaryDirectory, 'missing.txt')]);
  assert.equal(nonexistentInput.status, 1);
  assert.match(nonexistentInput.stderr, /ENOENT/);

  await writeFile(metadataPath, JSON.stringify({ salutation: 42 }));
  const invalidMetadata = runCli(['--input', inputPath, '--metadata', metadataPath]);
  assert.equal(invalidMetadata.status, 1);
  assert.match(invalidMetadata.stderr, /Metadata field salutation must be a string/);

  const failedOutput = runCli(['--input', inputPath, '--output-docx', join(temporaryDirectory, 'missing', 'out.docx')]);
  assert.equal(failedOutput.status, 1);
  assert.match(failedOutput.stderr, /ENOENT/);

  process.stdout.write('CLI contract checks passed\n');
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
