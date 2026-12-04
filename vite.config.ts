import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// NOTE: assetsInclude 让 Vite 将 .docx 识别为静态资源，
// 开发时直接返回本地路径，构建时复制到 dist/assets 并注入哈希文件名
export default defineConfig(({ mode }) => ({
  plugins: [react(), mode === 'standalone' && viteSingleFile()],
  build: mode === 'standalone' ? {
    outDir: 'dist-standalone',
    copyPublicDir: false,
    modulePreload: false,
    license: { fileName: 'third-party-licenses.md' },
  } : undefined,
  assetsInclude: ['**/*.docx'],
}));
