import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 4200,
    proxy: {
      '/api': {
        target: 'http://localhost:6200',
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 4201,
    proxy: {
      '/api': {
        target: 'http://localhost:6200',
        changeOrigin: true,
      },
    },
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          antd: ['antd', '@ant-design/icons'],
          state: ['@reduxjs/toolkit', 'react-redux'],
        },
      },
    },
  },
});
