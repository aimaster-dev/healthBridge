import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    env: {
      VITE_SUPABASE_URL: 'https://offline.invalid',
      VITE_SUPABASE_ANON_KEY: 'test-only',
    },
    setupFiles: ['./spec/setup.ts'],
    clearMocks: true,
    restoreMocks: true,
  },
});
