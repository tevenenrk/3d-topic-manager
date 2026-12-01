import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

// WebXR wymaga HTTPS (poza localhost). basicSsl generuje self-signed certyfikat,
// dzięki czemu gogle Quest w tej samej sieci Wi-Fi mogą otworzyć https://<IP-komputera>:5173
export default defineConfig(({ command }) => ({
  base: './',
  plugins: command === 'serve' && !process.env.NO_SSL ? [basicSsl()] : [],
  server: { host: true, port: 5173 },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
}));
