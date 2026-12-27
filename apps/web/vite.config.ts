import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const server = 'http://127.0.0.1:3000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true, // im Heimnetz erreichbar, zum Testen am Handy
    proxy: { '/api': server, '/socket.io': { target: server, ws: true } },
  },
});
