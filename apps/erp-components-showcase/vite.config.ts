// 供 IDE / 本地 Vite 辅助识别；执行 build 时由 @77hub/weave 自动生成确定性构建配置。
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    minify: true,
    cssMinify: true,
    sourcemap: false,
    cssCodeSplit: true,
    rollupOptions: {
      external: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        '@77hub/app-sdk',
        '@qiqi/util',
        '@qiqi/math',
        '@qiqi/dayjs',
      ],
      output: {
        format: 'es',
        entryFileNames: 'pages/[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
      },
    },
  },
});
