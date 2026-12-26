import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Subdomain root base (https://nws-weather-app.apps.smolkin.org/) so /<locale>/ routes share /assets/* cleanly.
  base: '/',
});
