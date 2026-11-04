import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
export default defineConfig({ root: resolve('frontend'), plugins: [react()], server: { host: '127.0.0.1', port: 10081, strictPort: true, proxy: { '/api': 'http://127.0.0.1:20080' } }, build: { outDir: '../dist', emptyOutDir: true } });
