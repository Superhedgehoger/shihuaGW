import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import PizZip from 'pizzip';

const [archivePath, extractedDirectory, standalonePath] = process.argv.slice(2);
if (!archivePath || !extractedDirectory || !standalonePath) {
  throw new Error('用法：node scripts/verify-portable-release.mjs <zip> <解压目录> <单文件 HTML>');
}

const expectedFiles = [
  'LICENSE',
  'README.txt',
  'shihuaGW.html',
  'start-macos.command',
  'start.bat',
].sort();
const extractedPath = path.resolve(extractedDirectory);
if (!/[㐀-鿿]/u.test(extractedPath) || !/\s/u.test(extractedPath)) {
  throw new Error(`解压路径必须同时含有空格和中文：${extractedPath}`);
}

const archive = new PizZip(await readFile(archivePath));
const archiveFiles = Object.values(archive.files)
  .filter(file => !file.dir)
  .map(file => file.name)
  .sort();
if (archiveFiles.join('|') !== expectedFiles.join('|')) {
  throw new Error(`ZIP 文件清单不符合预期：${archiveFiles.join(', ')}`);
}

const macLauncher = archive.file('start-macos.command');
const macMode = typeof macLauncher?.unixPermissions === 'number'
  ? macLauncher.unixPermissions & 0o777
  : 0;
if ((macMode & 0o111) === 0) {
  throw new Error(`macOS 启动脚本缺少可执行权限：${macMode.toString(8)}`);
}

const batch = await readFile(path.join(extractedPath, 'start.bat'));
const batchText = batch.toString('utf8');
if (!batchText.includes('\r\n') || /(?<!\r)\n/u.test(batchText)) {
  throw new Error('Windows 启动脚本必须使用 CRLF 换行');
}

const standalone = await readFile(standalonePath, 'utf8');
const packagedHtml = await readFile(path.join(extractedPath, 'shihuaGW.html'), 'utf8');
if (packagedHtml !== standalone) {
  throw new Error('ZIP 内的 HTML 与单文件版内容不一致');
}
if (!/^\s*<!doctype html>/iu.test(packagedHtml)) {
  throw new Error('ZIP 内未找到完整 HTML 文档');
}

for (const name of expectedFiles) {
  const filePath = path.join(extractedPath, name);
  if (!(await stat(filePath)).isFile()) {
    throw new Error(`解压产物缺少文件：${name}`);
  }
}
const extractedFiles = (await readdir(extractedPath)).sort();
if (extractedFiles.join('|') !== expectedFiles.join('|')) {
  throw new Error(`解压目录包含意外文件：${extractedFiles.join(', ')}`);
}

if (process.platform === 'darwin') {
  const launcher = await stat(path.join(extractedPath, 'start-macos.command'));
  if ((launcher.mode & 0o111) === 0) {
    throw new Error('macOS 原生解压后未保留启动脚本的可执行权限');
  }
}

console.log(`已验证 ${path.basename(archivePath)}，文件清单、启动脚本格式和 HTML 内容正确。`);
