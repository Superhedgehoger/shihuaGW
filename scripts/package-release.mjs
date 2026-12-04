import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import PizZip from 'pizzip';

const root = new URL('../', import.meta.url);
const { version } = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
const tag = `v${version}`;

if (process.env.RELEASE_TAG && process.env.RELEASE_TAG !== tag) {
  throw new Error(`发布标签 ${process.env.RELEASE_TAG} 与 package.json 版本 ${tag} 不一致`);
}

const dist = new URL('dist-standalone/', root);
const files = (await readdir(dist)).sort();
if (files.join(', ') !== 'index.html, third-party-licenses.md') {
  throw new Error(`单文件构建仅允许 HTML 和许可证文件，实际产物：${files.join(', ')}`);
}

const license = await readFile(new URL('LICENSE', root), 'utf8');
const dependencies = await readFile(new URL('third-party-licenses.md', dist), 'utf8');
const notices = `${license.trim()}\n\n${dependencies.trim()}`.replaceAll('-->', '--&gt;');
const html = await readFile(new URL('index.html', dist), 'utf8') + `\n<!--\n${notices}\n-->\n`;
const zip = new PizZip();
zip.file('shihuaGW.html', html);
zip.file('LICENSE', license);

for (const name of ['README.txt', 'start.bat', 'start-macos.command']) {
  const contents = await readFile(new URL(`scripts/release/${name}`, root), 'utf8');
  const content = name === 'start.bat' ? contents.replace(/\r?\n/g, '\r\n') : contents;
  zip.file(name, content, { unixPermissions: name === 'start-macos.command' ? 0o100755 : 0o100644 });
}

const output = new URL('release-dist/', root);
await mkdir(output, { recursive: true });
await writeFile(new URL(`shihuaGW-Web-${tag}-standalone.html`, output), html);
await writeFile(
  new URL(`shihuaGW-Web-${tag}-portable.zip`, output),
  zip.generate({ type: 'nodebuffer', compression: 'DEFLATE', platform: 'UNIX' }),
);
