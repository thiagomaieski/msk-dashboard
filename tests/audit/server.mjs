// Sistema completo com Firebase em memória, para auditoria manual/Playwright.
// Rodar a partir de react-app: node tests/audit/server.mjs  → http://127.0.0.1:5299/?reset
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { buildSeed } from './seed.mjs';

const mockPath = fileURLToPath(new URL('./firebase-mock.js', import.meta.url));
const server = await createServer({
  configFile: false, envFile: false,
  cacheDir: 'node_modules/.vite-audit',
  plugins: [{
    name: 'audit-firebase', enforce: 'pre',
    resolveId(id, importer) {
      if (id === 'virtual:audit-seed') return '\0audit-seed';
      if (importer && importer.includes('firebase-mock')) return null;
      const norm = id.replaceAll('\\', '/');
      if (/(^|\/)firebase(\.js)?$/.test(norm) || norm === 'firebase/firestore' || norm === 'firebase/auth') return mockPath;
      if (norm.startsWith('firebase/')) throw new Error('Firebase real proibido na auditoria: ' + id);
    },
    load(id) {
      if (id === '\0audit-seed') return `export default ${JSON.stringify(buildSeed())};`;
    },
    transform(code, id) {
      // Expõe a store para o driver da auditoria (só nesta fixture).
      if (id.replaceAll('\\', '/').endsWith('/src/main.jsx')) return `import { useDash as __auditStore } from './store/useStore';\nwindow.__store = __auditStore;\n` + code;
    },
  }, react()],
  define: { 'import.meta.env.VITE_ADMIN_EMAIL': '""' },
  server: { host: '127.0.0.1', port: 5299, strictPort: true },
});
await server.listen();
console.log('Auditoria: http://127.0.0.1:5299/?reset');
