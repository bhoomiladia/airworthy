import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Forge Custom UI serves files from a relative path, so base must be './'.
export default defineConfig({ base: './', plugins: [react()], build: { outDir: 'dist' } });
