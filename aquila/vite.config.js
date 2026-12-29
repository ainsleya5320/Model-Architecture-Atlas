import { readFileSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** For hosts that serve only text, pictures and sound: models and packed data go out as base64 text (see src/bytes.js), and the recordings, which are WebM end to end, as .webm. */
const writtenOut = () => ({
  name: 'written-out', enforce: 'pre',
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'credits.txt', source: readFileSync(new URL('./CREDITS.md', import.meta.url), 'utf8') }); },
  load(id) {
    const [file, query] = id.split('?');
    if (query !== 'url' || !/\.(glb|bin)$/.test(file)) return null;
    let data = readFileSync(file); const name = basename(file, extname(file));
    if (data.readUInt32BE(0) === 0x1a45dfa3) return `export default import.meta.ROLLUP_FILE_URL_${this.emitFile({ type: 'asset', name: `${name}.webm`, source: data })};`;
    if (data[0] === 0x1f && data[1] === 0x8b) data = gunzipSync(data);
    return `export default import.meta.ROLLUP_FILE_URL_${this.emitFile({ type: 'asset', name: `${name}.txt`, source: data.toString('base64') })};`;
  },
});

// `npm run build` -> dist/ (normal static site)
// `npm run build:single` -> dist-single/index.html, one self-contained file you can double-click.
// `npm run build:artifact` -> dist-artifact/, to be published as a claude.ai artifact.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' ? [viteSingleFile({ removeViteModuleLoader: true })] : mode === 'artifact' ? [writtenOut()] : [],
  build: {
    outDir: { single: 'dist-single', artifact: 'dist-artifact' }[mode] || 'dist',
    assetsInlineLimit: mode === 'single' ? 100_000_000 : mode === 'artifact' ? 0 : 4096,
    chunkSizeWarningLimit: 50_000,
    target: 'es2022',
    // (an artifact is updated file by file, so there a file keeps its name from one build to the next)
    ...(mode === 'artifact' && { rollupOptions: { output: { entryFileNames: 'assets/[name].js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } } }),
  },
  server: { host: '127.0.0.1', port: 5173 },
  // (left to itself it reads every .html here for imports, the hundred-megabyte builds included, and hangs)
  optimizeDeps: { entries: ['index.html', 'tools/*.html'] },
}));
